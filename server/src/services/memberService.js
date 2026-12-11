import { withTransaction } from '../config/db.js';
import { memberCard, memberModel } from '../models/memberModel.js';
import { postModel } from '../models/postModel.js';
import { userModel } from '../models/userModel.js';
import { profileModel } from '../models/profileModel.js';
import { recordAudit } from '../models/auditModel.js';
import { postPage } from './postService.js';
import { AppError } from '../utils/AppError.js';
import { publicUser } from '../utils/serialize.js';

const notFound = () => new AppError(404, 'This member could not be found.', { code: 'MEMBER_NOT_FOUND' });

/** Whether the viewer may see the member's profile details and posts list. */
const profileOpen = (row, viewerId) =>
  row.id === viewerId || row.visibility === 'community' || (row.visibility === 'friends' && row.friendship === 'friends');

async function visibleMember(viewer, username) {
  const row = await memberModel.byUsername(viewer.id, username);
  // Members who are not active (unpaid, suspended) are not shown, except to themselves.
  if (!row || (row.id !== viewer.id && (row.status !== 'active' || !row.onboarded_at))) throw notFound();
  return row;
}

export async function getProfile(viewer, username) {
  const row = await visibleMember(viewer, username);
  const open = profileOpen(row, viewer.id);
  return {
    member: {
      ...memberCard(row, viewer.id),
      visibility: row.id === viewer.id ? row.visibility ?? 'friends' : undefined,
      profileVisible: open,
      location: open ? row.location ?? null : null,
      occupation: open ? row.occupation ?? null : null,
      interests: open ? row.interests ?? [] : [],
      friendCount: open ? row.friend_count : null,
      postCount: open ? row.post_count : null,
      joinedAt: row.created_at,
      canMessage: row.friendship === 'friends',
    },
  };
}

export async function getMemberPosts(viewer, username, { cursor, limit }) {
  const row = await visibleMember(viewer, username);
  if (!profileOpen(row, viewer.id)) return { posts: [], nextCursor: null };
  return postPage(await postModel.byAuthor(viewer.id, row.id, { cursor, limit: limit + 1 }), limit, viewer);
}

export async function getFriendsOf(viewer, username) {
  const row = await visibleMember(viewer, username);
  if (!profileOpen(row, viewer.id)) return { friends: [] };
  const rows = await memberModel.friends(viewer.id, row.id, { offset: 0, limit: 200 });
  return { friends: rows.map((r) => memberCard(r, viewer.id)) };
}

export async function updateProfile(user, changes, ip) {
  const updated = await withTransaction(async (tx) => {
    if (changes.fullName) await tx.query('UPDATE users SET full_name = $2 WHERE id = $1', [user.id, changes.fullName]);
    await profileModel.update(user.id, changes, tx);
    await recordAudit({ actorId: user.id, action: 'profile.updated', resourceType: 'user', resourceId: user.id, details: { fields: Object.keys(changes) }, ip }, tx);
    return userModel.findById(user.id, tx);
  });
  return { user: publicUser(updated) };
}

export async function search(viewer, pattern, limit) {
  return (await memberModel.search(viewer.id, pattern, limit)).map((r) => memberCard(r, viewer.id));
}

export async function suggestions(viewer, limit) {
  return (await memberModel.suggestions(viewer.id, limit)).map((r) => memberCard(r, viewer.id));
}
