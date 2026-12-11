import { avatarUrl } from '../utils/serialize.js';
import { query, withTransaction } from '../config/db.js';
import { postModel } from '../models/postModel.js';
import { memberCard, FRIENDSHIP_STATE } from '../models/memberModel.js';
import { recordAudit } from '../models/auditModel.js';
import { notify } from './notificationService.js';
import { createPost, postPage } from './postService.js';
import { AppError } from '../utils/AppError.js';

export const GROUP_CATEGORIES = ['Social media', 'Challenges', 'Online work', 'Learning', 'Business', 'Technology', 'Creative', 'Friendship', 'Other'];

/*
 * Roles: owner (one, created the group) > admin > member. Members are `active` or `pending`
 * (asked to join a private group). Public groups: anyone can see members and posts after joining;
 * private groups: details are listed, posts and members only for active members.
 */
const GROUP = `
  SELECT g.id, g.name, g.description, g.category, g.privacy, g.owner_id, g.created_at,
         o.full_name AS owner_full_name, o.username AS owner_username, (SELECT avatar_url FROM profiles WHERE user_id = o.id) AS owner_avatar,
         (SELECT count(*)::int FROM group_members x WHERE x.group_id = g.id AND x.status = 'active') AS member_count,
         me.role AS my_role, me.status AS my_status
  FROM groups g JOIN users o ON o.id = g.owner_id
  LEFT JOIN group_members me ON me.group_id = g.id AND me.user_id = $1
  WHERE g.deleted_at IS NULL`;

const toGroup = (r) => ({
  id: r.id,
  name: r.name,
  description: r.description,
  category: r.category,
  privacy: r.privacy,
  owner: { id: r.owner_id, fullName: r.owner_full_name, username: r.owner_username, avatarUrl: avatarUrl(r.owner_avatar) },
  memberCount: r.member_count,
  membership: r.my_status ? { role: r.my_role, status: r.my_status } : null,
  createdAt: r.created_at,
});

const notFound = () => new AppError(404, 'This group could not be found.', { code: 'GROUP_NOT_FOUND' });
const isActive = (g) => g.my_status === 'active';
const canManage = (g) => isActive(g) && ['owner', 'admin'].includes(g.my_role);

async function load(viewer, groupId, db = { query }) {
  const { rows } = await db.query(`${GROUP} AND g.id = $2`, [viewer.id, groupId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

function requireManager(g) {
  if (!canManage(g)) throw new AppError(403, 'Only group owners and admins can do this.', { code: 'NOT_GROUP_ADMIN' });
}

const duplicateName = (err) => {
  if (err.code === '23505') throw new AppError(409, 'A group with this name already exists.', { code: 'GROUP_NAME_TAKEN', errors: { name: 'This name is taken.' } });
  throw err;
};

export async function listGroups(viewer, { q, category, mine, offset, limit }) {
  const params = [viewer.id, limit + 1, offset];
  const where = [];
  if (q) where.push(`(g.name ILIKE $${params.push(q)} ESCAPE '\\' OR g.description ILIKE $${params.length} ESCAPE '\\')`);
  if (category) where.push(`g.category = $${params.push(category)}`);
  if (mine) where.push('me.status IS NOT NULL');
  const { rows } = await query(
    `${GROUP} ${where.map((w) => `AND ${w}`).join(' ')}
     ORDER BY ${mine ? 'g.name' : 'member_count DESC, g.created_at DESC'} LIMIT $2 OFFSET $3`,
    params,
  );
  return { groups: rows.slice(0, limit).map(toGroup), hasMore: rows.length > limit };
}

export async function getGroup(viewer, groupId) {
  return { group: toGroup(await load(viewer, groupId)) };
}

export async function createGroup(viewer, data, ip) {
  try {
    const id = await withTransaction(async (tx) => {
      const { rows } = await tx.query(
        'INSERT INTO groups (name, description, category, privacy, owner_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [data.name, data.description ?? '', data.category, data.privacy, viewer.id],
      );
      await tx.query("INSERT INTO group_members (group_id, user_id, role) VALUES ($1, $2, 'owner')", [rows[0].id, viewer.id]);
      await recordAudit({ actorId: viewer.id, action: 'group.created', resourceType: 'group', resourceId: rows[0].id, ip }, tx);
      return rows[0].id;
    });
    return getGroup(viewer, id);
  } catch (err) {
    return duplicateName(err);
  }
}

export async function updateGroup(viewer, groupId, changes) {
  requireManager(await load(viewer, groupId));
  try {
    await query(
      `UPDATE groups SET name = COALESCE($2, name), description = COALESCE($3, description),
         category = COALESCE($4, category), privacy = COALESCE($5, privacy) WHERE id = $1`,
      [groupId, changes.name ?? null, changes.description ?? null, changes.category ?? null, changes.privacy ?? null],
    );
  } catch (err) {
    duplicateName(err);
  }
  return getGroup(viewer, groupId);
}

export async function deleteGroup(viewer, groupId, ip) {
  const g = await load(viewer, groupId);
  if (g.my_role !== 'owner') throw new AppError(403, 'Only the group owner can delete the group.', { code: 'NOT_GROUP_OWNER' });
  await query('UPDATE groups SET deleted_at = now(), deleted_by = $2 WHERE id = $1', [groupId, viewer.id]);
  await recordAudit({ actorId: viewer.id, action: 'group.deleted', resourceType: 'group', resourceId: groupId, ip });
}

export async function joinGroup(viewer, groupId) {
  return withTransaction(async (tx) => {
    const g = await load(viewer, groupId, tx);
    if (g.my_status) throw new AppError(409, g.my_status === 'pending' ? 'Your request to join is waiting for approval.' : 'You are already a member.', { code: 'ALREADY_MEMBER' });
    const status = g.privacy === 'public' ? 'active' : 'pending';
    await tx.query('INSERT INTO group_members (group_id, user_id, status) VALUES ($1, $2, $3)', [groupId, viewer.id, status]);
    if (status === 'pending') {
      const { rows: managers } = await tx.query("SELECT user_id FROM group_members WHERE group_id = $1 AND role IN ('owner', 'admin') AND status = 'active'", [groupId]);
      for (const m of managers) {
        await notify({ userId: m.user_id, type: 'group_join_request', actorId: viewer.id, entityType: 'group', entityId: groupId, data: { groupName: g.name } }, tx);
      }
    }
    return { membership: { role: 'member', status } };
  });
}

/** Leave a group, or withdraw a pending request. The owner cannot leave. */
export async function leaveGroup(viewer, groupId) {
  const g = await load(viewer, groupId);
  if (!g.my_status) throw new AppError(409, 'You are not a member of this group.', { code: 'NOT_MEMBER' });
  if (g.my_role === 'owner') throw new AppError(409, 'The owner cannot leave. Delete the group instead.', { code: 'OWNER_CANNOT_LEAVE' });
  await query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, viewer.id]);
  return { membership: null };
}

export async function listMembers(viewer, groupId, status = 'active') {
  const g = await load(viewer, groupId);
  if (status === 'pending') requireManager(g);
  else if (g.privacy === 'private' && !isActive(g)) {
    throw new AppError(403, 'Join this private group to see its members.', { code: 'PRIVATE_GROUP' });
  }
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.username, p.avatar_url, p.bio, p.interests, p.visibility, ${FRIENDSHIP_STATE} AS friendship, gm.role, gm.created_at AS joined_at
     FROM group_members gm JOIN users u ON u.id = gm.user_id LEFT JOIN profiles p ON p.user_id = u.id
     WHERE gm.group_id = $2 AND gm.status = $3 AND u.status = 'active'
     ORDER BY CASE gm.role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END, u.full_name LIMIT 500`,
    [viewer.id, groupId, status],
  );
  return { members: rows.map((r) => ({ ...memberCard(r, viewer.id), role: r.role, joinedAt: r.joined_at })) };
}

async function memberRow(groupId, userId, db = { query }) {
  const { rows } = await db.query('SELECT role, status FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, userId]);
  return rows[0] ?? null;
}

export async function approveMember(viewer, groupId, userId) {
  const g = await load(viewer, groupId);
  requireManager(g);
  const { rowCount } = await query("UPDATE group_members SET status = 'active' WHERE group_id = $1 AND user_id = $2 AND status = 'pending'", [groupId, userId]);
  if (!rowCount) throw new AppError(404, 'This request is no longer pending.', { code: 'REQUEST_NOT_FOUND' });
  await notify({ userId, type: 'group_join_approved', actorId: viewer.id, entityType: 'group', entityId: groupId, data: { groupName: g.name } });
}

/** Decline a request or remove a member. Admins cannot remove the owner or other admins. */
export async function removeMember(viewer, groupId, userId) {
  const g = await load(viewer, groupId);
  requireManager(g);
  const target = await memberRow(groupId, userId);
  if (!target) throw new AppError(404, 'This person is not in the group.', { code: 'NOT_MEMBER' });
  if (target.role === 'owner' || (target.role === 'admin' && g.my_role !== 'owner')) {
    throw new AppError(403, 'You cannot remove this member.', { code: 'NOT_GROUP_OWNER' });
  }
  await query('DELETE FROM group_members WHERE group_id = $1 AND user_id = $2', [groupId, userId]);
}

export async function setMemberRole(viewer, groupId, userId, role) {
  const g = await load(viewer, groupId);
  if (g.my_role !== 'owner' || !isActive(g)) throw new AppError(403, 'Only the group owner can change roles.', { code: 'NOT_GROUP_OWNER' });
  const target = await memberRow(groupId, userId);
  if (!target || target.status !== 'active' || target.role === 'owner') {
    throw new AppError(404, 'This person is not an active member.', { code: 'NOT_MEMBER' });
  }
  await query('UPDATE group_members SET role = $3 WHERE group_id = $1 AND user_id = $2', [groupId, userId, role]);
}

export async function groupPosts(viewer, groupId, { cursor, limit }) {
  const g = await load(viewer, groupId);
  if (!isActive(g)) return { posts: [], nextCursor: null, locked: true };
  return { ...postPage(await postModel.byGroup(viewer.id, groupId, { cursor, limit: limit + 1 }), limit, viewer), locked: false };
}

export async function createGroupPost(viewer, groupId, data, files) {
  const g = await load(viewer, groupId);
  if (!isActive(g)) throw new AppError(403, 'Join the group to post in it.', { code: 'NOT_MEMBER' });
  return createPost(viewer, data, files, { groupId });
}

export async function searchGroups(viewer, pattern, limit) {
  return (await listGroups(viewer, { q: pattern, offset: 0, limit })).groups;
}
