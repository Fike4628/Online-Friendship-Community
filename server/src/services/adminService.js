import { query, withTransaction } from '../config/db.js';
import { recordAudit } from '../models/auditModel.js';
import { notify } from './notificationService.js';
import { communityRules, sendSupportReply, toAnnouncement, toTicket } from './communityService.js';
import { mediaUrl } from './mediaService.js';
import { likePattern, pageResult, toOffset } from '../utils/pagination.js';
import { avatarUrl, publicPayment } from '../utils/serialize.js';
import { removeAvatar } from './mediaService.js';
import { AppError } from '../utils/AppError.js';

/*
 * Administration. Routes decide who may call what (routes/adminRoutes.js):
 *   moderators and admins: overview, members (view, warn), posts, groups, events, reports, support requests
 *   admins only: suspend/activate, roles, payments, audit log, rules, announcements
 * Every change is written to the audit log with the acting staff member.
 */

const isAdmin = (staff) => staff.role === 'admin';
const total = (rows) => (rows[0] ? Number(rows[0].total_count) : 0);
const notFound = (what) => new AppError(404, `This ${what} could not be found.`, { code: 'NOT_FOUND' });

function filters() {
  const params = [];
  const where = [];
  return {
    params,
    where,
    add(sql, value) {
      params.push(value);
      where.push(sql.replaceAll('?', `$${params.length}`));
    },
    sql: () => (where.length ? `WHERE ${where.join(' AND ')}` : ''),
    page({ offset, limit }) {
      params.push(limit, offset);
      return `LIMIT $${params.length - 1} OFFSET $${params.length}`;
    },
  };
}

// Overview -----------------------------------------------------------------------------------

export async function overview(staff) {
  const { rows } = await query(`SELECT
    (SELECT count(*)::int FROM users) AS total_members,
    (SELECT count(*)::int FROM users WHERE status = 'active') AS active_members,
    (SELECT count(*)::int FROM users WHERE status = 'suspended') AS suspended_members,
    (SELECT count(*)::int FROM users WHERE created_at > now() - interval '30 days') AS new_members_30d,
    (SELECT count(*)::int FROM membership_payments WHERE status = 'pending') AS pending_payments,
    (SELECT count(*)::int FROM membership_payments WHERE status = 'confirmed') AS confirmed_payments,
    (SELECT COALESCE(sum(amount), 0) FROM membership_payments WHERE status = 'confirmed') AS revenue,
    (SELECT count(*)::int FROM posts WHERE deleted_at IS NULL) AS total_posts,
    (SELECT count(*)::int FROM posts WHERE deleted_at IS NULL AND created_at > now() - interval '7 days') AS posts_7d,
    (SELECT count(*)::int FROM groups WHERE deleted_at IS NULL) AS groups,
    (SELECT count(*)::int FROM events WHERE deleted_at IS NULL AND cancelled_at IS NULL AND starts_at > now()) AS upcoming_events,
    (SELECT count(*)::int FROM reports WHERE status = 'open') AS open_reports,
    (SELECT count(*)::int FROM support_tickets WHERE status = 'open') AS open_tickets,
    (SELECT count(*)::int FROM users WHERE email_verified) AS email_verified,
    (SELECT count(*)::int FROM users WHERE phone_verified) AS phone_verified`);
  const s = rows[0];
  const { rows: growth } = await query(
    `SELECT to_char(m, 'YYYY-MM') AS month, (SELECT count(*)::int FROM users u WHERE date_trunc('month', u.created_at) = m) AS members
     FROM generate_series(date_trunc('month', now()) - interval '7 months', date_trunc('month', now()), interval '1 month') AS m ORDER BY m`,
  );
  const result = {
    members: { total: s.total_members, active: s.active_members, suspended: s.suspended_members, new30d: s.new_members_30d, emailVerified: s.email_verified, phoneVerified: s.phone_verified },
    content: { posts: s.total_posts, posts7d: s.posts_7d, groups: s.groups, upcomingEvents: s.upcoming_events },
    moderation: { openReports: s.open_reports, openTickets: s.open_tickets },
    growth,
  };
  if (isAdmin(staff)) result.payments = { pending: s.pending_payments, confirmed: s.confirmed_payments, revenue: Number(s.revenue), currency: 'ETB' };
  return result;
}

// Members ------------------------------------------------------------------------------------

const USER_ROW = (u) => ({
  id: u.id,
  fullName: u.full_name,
  username: u.username,
  avatarUrl: avatarUrl(u.avatar_url),
  email: u.email,
  phone: u.phone,
  role: u.role,
  status: u.status,
  emailVerified: u.email_verified,
  phoneVerified: u.phone_verified,
  onboarded: Boolean(u.onboarded_at),
  paymentStatus: u.payment_status ?? null,
  suspendedAt: u.suspended_at,
  suspensionReason: u.suspension_reason,
  lastLoginAt: u.last_login_at,
  createdAt: u.created_at,
});

export async function listUsers({ q, status, role, verified, ...paging }) {
  const f = filters();
  if (q) f.add("(u.full_name ILIKE ? ESCAPE '\\' OR u.username ILIKE ? ESCAPE '\\' OR u.email ILIKE ? ESCAPE '\\' OR u.phone ILIKE ? ESCAPE '\\')", likePattern(q));
  if (status) f.add('u.status = ?::account_status', status);
  if (role) f.add('u.role = ?::user_role', role);
  if (verified === 'email') f.where.push('u.email_verified');
  if (verified === 'phone') f.where.push('u.phone_verified');
  if (verified === 'none') f.where.push('NOT u.email_verified AND NOT u.phone_verified');
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT u.*, count(*) OVER() AS total_count, (SELECT avatar_url FROM profiles WHERE user_id = u.id) AS avatar_url,
            (SELECT status FROM membership_payments mp WHERE mp.user_id = u.id ORDER BY created_at DESC LIMIT 1) AS payment_status
     FROM users u ${f.sql()} ORDER BY u.created_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(rows.map(USER_ROW), total(rows), paging);
}

export async function getUser(staff, userId) {
  const { rows } = await query(
    `SELECT u.*, p.avatar_url, p.bio, p.location, p.occupation, p.interests, p.visibility,
            (SELECT count(*)::int FROM posts WHERE author_id = u.id AND deleted_at IS NULL) AS post_count,
            (SELECT count(*)::int FROM friendships WHERE status = 'accepted' AND (requester_id = u.id OR addressee_id = u.id)) AS friend_count,
            (SELECT count(*)::int FROM reports WHERE target_user_id = u.id) AS reports_against,
            (SELECT count(*)::int FROM audit_logs WHERE action = 'user.warned' AND resource_id = u.id::text) AS warnings
     FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
    [userId],
  );
  const u = rows[0];
  if (!u) throw notFound('member');
  const payments = isAdmin(staff)
    ? (await query('SELECT * FROM membership_payments WHERE user_id = $1 ORDER BY created_at DESC', [userId])).rows.map(publicPayment)
    : undefined;
  const { rows: activity } = await query(
    `SELECT a.id, a.action, a.resource_type, a.resource_id, a.details, a.created_at, s.username AS actor_username
     FROM audit_logs a LEFT JOIN users s ON s.id = a.actor_id
     WHERE a.actor_id = $1 OR (a.resource_type = 'user' AND a.resource_id = $1::text) ORDER BY a.created_at DESC LIMIT 20`,
    [userId],
  );
  return {
    user: {
      ...USER_ROW(u),
      profile: { bio: u.bio, location: u.location, occupation: u.occupation, interests: u.interests ?? [], visibility: u.visibility },
      counts: { posts: u.post_count, friends: u.friend_count, reportsAgainst: u.reports_against, warnings: u.warnings },
      payments,
      activity: activity.map(toAudit),
    },
  };
}

async function staffTarget(staff, userId, db) {
  if (userId === staff.id) throw new AppError(422, "You can't do this to your own account.", { code: 'SELF_ACTION' });
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [userId]);
  if (!rows[0]) throw notFound('member');
  return rows[0];
}

export async function suspendUser(staff, userId, reason, ip, db = null) {
  const run = async (tx) => {
    const u = await staffTarget(staff, userId, tx);
    if (u.role === 'admin') throw new AppError(403, 'Administrators cannot be suspended. Change their role first.', { code: 'FORBIDDEN' });
    if (u.status === 'suspended') throw new AppError(409, 'This account is already suspended.', { code: 'ALREADY_SUSPENDED' });
    // token_version + 1 signs the member out everywhere.
    await tx.query(
      `UPDATE users SET status = 'suspended', suspended_at = now(), suspension_reason = $2, token_version = token_version + 1 WHERE id = $1`,
      [userId, reason],
    );
    await recordAudit({ actorId: staff.id, action: 'user.suspended', resourceType: 'user', resourceId: userId, details: { reason, previousStatus: u.status }, ip }, tx);
  };
  if (db) await run(db);
  else await withTransaction(run);
}

/** Lift a suspension. The account returns to the step its verification and payment records allow. */
export async function activateUser(staff, userId, ip) {
  await withTransaction(async (tx) => {
    const u = await staffTarget(staff, userId, tx);
    if (u.status !== 'suspended') throw new AppError(409, 'This account is not suspended.', { code: 'NOT_SUSPENDED' });
    const { rows } = await tx.query("SELECT 1 FROM membership_payments WHERE user_id = $1 AND status = 'confirmed'", [userId]);
    const status = rows.length ? 'active' : u.contact_verified_at ? 'awaiting_payment' : 'unverified';
    await tx.query('UPDATE users SET status = $2, suspended_at = NULL, suspension_reason = NULL WHERE id = $1', [userId, status]);
    await recordAudit({ actorId: staff.id, action: 'user.activated', resourceType: 'user', resourceId: userId, details: { status }, ip }, tx);
  });
}

export async function setRole(staff, userId, role, ip) {
  await withTransaction(async (tx) => {
    const u = await staffTarget(staff, userId, tx);
    if (u.role === role) return;
    if (u.role === 'admin') {
      const { rows } = await tx.query("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND status <> 'suspended' AND id <> $1", [userId]);
      if (rows[0].n === 0) throw new AppError(409, 'There must be at least one administrator.', { code: 'LAST_ADMIN' });
    }
    if (u.status === 'suspended' && role !== 'member') throw new AppError(409, 'Activate the account before giving it a staff role.', { code: 'SUSPENDED' });
    await tx.query('UPDATE users SET role = $2::user_role WHERE id = $1', [userId, role]);
    await recordAudit({ actorId: staff.id, action: 'user.role_changed', resourceType: 'user', resourceId: userId, details: { from: u.role, to: role }, ip }, tx);
  });
}

export async function warnUser(staff, userId, message, ip, db = null) {
  const run = async (tx) => {
    await staffTarget(staff, userId, tx);
    await notify({ userId, type: 'warning', actorId: null, entityType: 'user', entityId: userId, data: { message } }, tx);
    await recordAudit({ actorId: staff.id, action: 'user.warned', resourceType: 'user', resourceId: userId, details: { message }, ip }, tx);
  };
  if (db) await run(db);
  else await withTransaction(run);
}

/** Remove a member's profile photo (e.g. inappropriate). The member is told why. Staff. */
export async function removeUserPhoto(staff, userId, reason, ip) {
  const key = await withTransaction(async (tx) => {
    await staffTarget(staff, userId, tx);
    const { rows } = await tx.query('SELECT avatar_url FROM profiles WHERE user_id = $1 FOR UPDATE', [userId]);
    if (!rows[0]?.avatar_url) throw new AppError(409, 'This member has no profile photo.', { code: 'NO_PHOTO' });
    await tx.query('UPDATE profiles SET avatar_url = NULL, updated_at = now() WHERE user_id = $1', [userId]);
    await notify({ userId, type: 'content_removed', entityType: 'user', entityId: userId, data: { kind: 'profile photo', reason } }, tx);
    await recordAudit({ actorId: staff.id, action: 'user.photo_removed', resourceType: 'user', resourceId: userId, details: { reason }, ip }, tx);
    return rows[0].avatar_url;
  });
  await removeAvatar(key);
}

// Posts, groups, events ------------------------------------------------------------------------

export async function listPosts({ q, status, ...paging }) {
  const f = filters();
  if (q) f.add("(p.body ILIKE ? ESCAPE '\\' OR u.username ILIKE ? ESCAPE '\\')", likePattern(q));
  f.where.push(status === 'removed' ? 'p.deleted_at IS NOT NULL' : 'p.deleted_at IS NULL');
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT p.id, p.body, p.visibility, p.group_id, p.created_at, p.deleted_at, u.id AS author_id, u.full_name, u.username,
            d.username AS deleted_by_username, count(*) OVER() AS total_count,
            (SELECT json_agg(m.storage_key ORDER BY m.position) FROM post_media m WHERE m.post_id = p.id) AS media,
            (SELECT count(*)::int FROM reports r WHERE r.target_type = 'post' AND r.target_id = p.id::text AND r.status = 'open') AS open_reports
     FROM posts p JOIN users u ON u.id = p.author_id LEFT JOIN users d ON d.id = p.deleted_by
     ${f.sql()} ORDER BY p.created_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(
    rows.map((r) => ({
      id: r.id,
      body: r.body,
      visibility: r.visibility,
      inGroup: Boolean(r.group_id),
      images: (r.media ?? []).map(mediaUrl),
      author: { id: r.author_id, fullName: r.full_name, username: r.username },
      openReports: r.open_reports,
      createdAt: r.created_at,
      removedAt: r.deleted_at,
      removedBy: r.deleted_by_username,
    })),
    total(rows),
    paging,
  );
}

const CONTENT = {
  post: { table: 'posts', owner: 'author_id', label: 'post' },
  comment: { table: 'comments', owner: 'author_id', label: 'comment' },
  group: { table: 'groups', owner: 'owner_id', label: 'group' },
  event: { table: 'events', owner: 'created_by', label: 'event' },
};

/** Soft-delete content (kept for review) and tell its owner why. */
export async function removeContent(staff, type, id, reason, ip, db = null) {
  const run = async (tx) => {
    const c = CONTENT[type];
    const { rows } = await tx.query(
      `UPDATE ${c.table} SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL RETURNING ${c.owner} AS owner_id`,
      [id, staff.id],
    );
    if (!rows[0]) throw notFound(c.label);
    await notify({ userId: rows[0].owner_id, type: 'content_removed', entityType: type, entityId: id, data: { kind: c.label, reason } }, tx);
    await recordAudit({ actorId: staff.id, action: `${type}.removed`, resourceType: type, resourceId: id, details: { reason }, ip }, tx);
  };
  if (db) await run(db);
  else await withTransaction(run);
}

export async function restorePost(staff, postId, ip) {
  const { rowCount } = await query('UPDATE posts SET deleted_at = NULL, deleted_by = NULL WHERE id = $1 AND deleted_at IS NOT NULL', [postId]);
  if (!rowCount) throw notFound('removed post');
  await recordAudit({ actorId: staff.id, action: 'post.restored', resourceType: 'post', resourceId: postId, ip });
}

export async function listGroups({ q, ...paging }) {
  const f = filters();
  f.where.push('g.deleted_at IS NULL');
  if (q) f.add("(g.name ILIKE ? ESCAPE '\\' OR g.description ILIKE ? ESCAPE '\\')", likePattern(q));
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT g.*, o.username AS owner_username, o.full_name AS owner_full_name, count(*) OVER() AS total_count,
            (SELECT count(*)::int FROM group_members m WHERE m.group_id = g.id AND m.status = 'active') AS member_count,
            (SELECT count(*)::int FROM posts p WHERE p.group_id = g.id AND p.deleted_at IS NULL) AS post_count
     FROM groups g JOIN users o ON o.id = g.owner_id ${f.sql()} ORDER BY g.created_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(
    rows.map((g) => ({
      id: g.id, name: g.name, description: g.description, category: g.category, privacy: g.privacy,
      owner: { id: g.owner_id, username: g.owner_username, fullName: g.owner_full_name },
      memberCount: g.member_count, postCount: g.post_count, createdAt: g.created_at,
    })),
    total(rows),
    paging,
  );
}

export async function listEvents({ q, ...paging }) {
  const f = filters();
  f.where.push('e.deleted_at IS NULL');
  if (q) f.add("(e.title ILIKE ? ESCAPE '\\' OR e.description ILIKE ? ESCAPE '\\')", likePattern(q));
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT e.*, c.username AS creator_username, c.full_name AS creator_full_name, count(*) OVER() AS total_count,
            (SELECT count(*)::int FROM event_attendees a WHERE a.event_id = e.id) AS attendee_count
     FROM events e JOIN users c ON c.id = e.created_by ${f.sql()} ORDER BY e.starts_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(
    rows.map((e) => ({
      id: e.id, title: e.title, description: e.description, location: e.location, isOnline: Boolean(e.online_url),
      startsAt: e.starts_at, endsAt: e.ends_at, capacity: e.capacity, attendeeCount: e.attendee_count,
      status: e.cancelled_at ? 'cancelled' : new Date(e.ends_at ?? e.starts_at) < new Date() ? 'ended' : 'upcoming',
      organizer: { id: e.created_by, username: e.creator_username, fullName: e.creator_full_name }, createdAt: e.created_at,
    })),
    total(rows),
    paging,
  );
}

// Reports ------------------------------------------------------------------------------------

const toReport = (r) => ({
  id: Number(r.id),
  targetType: r.target_type,
  targetId: r.target_id,
  reason: r.reason,
  details: r.details,
  snapshot: r.snapshot,
  status: r.status,
  actionTaken: r.action_taken,
  resolutionNote: r.resolution_note,
  reporter: r.reporter_username ? { id: r.reporter_id, username: r.reporter_username, fullName: r.reporter_full_name } : null,
  targetUser: r.target_username ? { id: r.target_user_id, username: r.target_username, fullName: r.target_full_name, status: r.target_status } : null,
  resolvedBy: r.resolver_username ?? null,
  resolvedAt: r.resolved_at,
  createdAt: r.created_at,
});

const REPORT_SELECT = `
  SELECT r.*, rp.username AS reporter_username, rp.full_name AS reporter_full_name,
         t.username AS target_username, t.full_name AS target_full_name, t.status AS target_status,
         rs.username AS resolver_username, count(*) OVER() AS total_count
  FROM reports r LEFT JOIN users rp ON rp.id = r.reporter_id LEFT JOIN users t ON t.id = r.target_user_id
  LEFT JOIN users rs ON rs.id = r.resolved_by`;

export async function listReports({ status, type, ...paging }) {
  const f = filters();
  if (status) f.add('r.status = ?', status);
  if (type) f.add('r.target_type = ?', type);
  const page = toOffset(paging);
  const { rows } = await query(`${REPORT_SELECT} ${f.sql()} ORDER BY r.created_at DESC ${f.page(page)}`, f.params);
  return pageResult(rows.map(toReport), total(rows), paging);
}

/**
 * Resolve an open report (and other open reports about the same thing) with one action:
 * dismiss | remove_content | warn_user | suspend_user (admins only). The reporter is told the outcome.
 */
export async function resolveReport(staff, reportId, { action, note }, ip) {
  if (action === 'suspend_user' && !isAdmin(staff)) throw new AppError(403, 'Only administrators can suspend accounts.', { code: 'FORBIDDEN' });
  return withTransaction(async (tx) => {
    const { rows } = await tx.query('SELECT * FROM reports WHERE id = $1 FOR UPDATE', [reportId]);
    const r = rows[0];
    if (!r) throw notFound('report');
    if (r.status !== 'open') throw new AppError(409, 'This report has already been handled.', { code: 'REPORT_CLOSED' });
    const message = note || 'Your content was reported and reviewed by our team. Please follow the community rules.';

    if (action === 'remove_content') {
      if (r.target_type === 'user') throw new AppError(422, 'A member cannot be removed as content. Warn or suspend them instead.', { code: 'INVALID_ACTION' });
      if (r.target_type === 'message') {
        await tx.query('DELETE FROM messages WHERE id = $1', [r.target_id]);
        await recordAudit({ actorId: staff.id, action: 'message.removed', resourceType: 'message', resourceId: r.target_id, details: { reportId: Number(r.id) }, ip }, tx);
      } else {
        await removeContent(staff, r.target_type, r.target_id, message, ip, tx).catch((err) => {
          if (err.code !== 'NOT_FOUND') throw err; // already removed by its owner: nothing left to do
        });
      }
    }
    if (action === 'warn_user' || action === 'suspend_user') {
      if (!r.target_user_id) throw new AppError(409, 'The account behind this report no longer exists.', { code: 'NOT_FOUND' });
      if (action === 'warn_user') await warnUser(staff, r.target_user_id, message, ip, tx);
      else await suspendUser(staff, r.target_user_id, note || `Report #${r.id}: ${r.reason}`, ip, tx);
    }

    const status = action === 'dismiss' ? 'dismissed' : 'resolved';
    const { rows: closed } = await tx.query(
      `UPDATE reports SET status = $3, action_taken = $4, resolution_note = $5, resolved_by = $6, resolved_at = now()
       WHERE status = 'open' AND target_type = $1 AND target_id = $2 RETURNING id, reporter_id`,
      [r.target_type, r.target_id, status, action, note || null, staff.id],
    );
    for (const c of closed) {
      await notify({ userId: c.reporter_id, type: 'report_resolved', entityType: 'report', entityId: c.id, data: { outcome: status, targetType: r.target_type } }, tx);
    }
    await recordAudit({ actorId: staff.id, action: 'report.resolved', resourceType: 'report', resourceId: String(r.id), details: { action, status, reports: closed.length }, ip }, tx);
    const { rows: updated } = await tx.query(`${REPORT_SELECT} WHERE r.id = $1`, [reportId]);
    return { report: toReport(updated[0]) };
  });
}

// Payments and audit log --------------------------------------------------------------------------

export async function listPayments({ q, status, ...paging }) {
  const f = filters();
  if (q) f.add("(mp.reference ILIKE ? ESCAPE '\\' OR mp.provider_reference ILIKE ? ESCAPE '\\' OR mp.payer_name ILIKE ? ESCAPE '\\' OR u.username ILIKE ? ESCAPE '\\' OR u.full_name ILIKE ? ESCAPE '\\')", likePattern(q));
  if (status) f.add('mp.status = ?::payment_status', status);
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT mp.*, u.username, u.full_name, u.status AS user_status, u.email, u.phone, r.username AS reviewer_username, count(*) OVER() AS total_count
     FROM membership_payments mp JOIN users u ON u.id = mp.user_id LEFT JOIN users r ON r.id = mp.reviewed_by
     ${f.sql()} ORDER BY (mp.status = 'pending') DESC, mp.created_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(
    rows.map((p) => ({
      ...publicPayment(p), provider: p.provider, failureReason: p.failure_reason, reviewedBy: p.reviewer_username ?? null,
      member: { id: p.user_id, username: p.username, fullName: p.full_name, status: p.user_status, email: p.email, phone: p.phone },
    })),
    total(rows),
    paging,
  );
}

function toAudit(a) {
  return {
    id: Number(a.id),
    action: a.action,
    resourceType: a.resource_type,
    resourceId: a.resource_id,
    result: a.result,
    details: a.details,
    actor: a.actor_username ?? null,
    ip: a.ip_address ?? null,
    createdAt: a.created_at,
  };
}

/**
 * Approve or reject a manual (CBE / telebirr) membership payment after checking the bank or telebirr record.
 * Approval is the only way a manual payment activates a membership. Administrators only.
 */
async function reviewPayment(staff, reference, approve, reason, ip) {
  return withTransaction(async (tx) => {
    const { rows } = await tx.query('SELECT * FROM membership_payments WHERE reference = $1 FOR UPDATE', [reference]);
    const p = rows[0];
    if (!p) throw notFound('payment');
    if (p.provider !== 'manual') throw new AppError(409, 'Only bank and telebirr transfers are reviewed by hand.', { code: 'NOT_MANUAL' });
    if (p.status !== 'pending') throw new AppError(409, 'This payment has already been reviewed.', { code: 'ALREADY_REVIEWED' });
    const { rows: users } = await tx.query('SELECT id, status FROM users WHERE id = $1 FOR UPDATE', [p.user_id]);
    const u = users[0];
    await tx.query(
      `UPDATE membership_payments SET status = $2::payment_status, failure_reason = $3, reviewed_by = $4, reviewed_at = now(),
         confirmed_at = CASE WHEN $2::payment_status = 'confirmed' THEN now() ELSE NULL END WHERE id = $1`,
      [p.id, approve ? 'confirmed' : 'failed', approve ? null : reason, staff.id],
    );
    // A suspended account stays suspended; otherwise approval activates it, rejection lets the member pay again.
    if (u.status === 'payment_pending' || u.status === 'awaiting_payment') {
      await tx.query('UPDATE users SET status = $2::account_status WHERE id = $1', [u.id, approve ? 'active' : 'awaiting_payment']);
    }
    // Shown in the member's notifications (with the unread badge) once they are in the community.
    if (approve) {
      await notify({ userId: u.id, type: 'membership_approved', entityType: 'payment', entityId: reference, data: { amount: p.amount, currency: p.currency.trim(), method: p.method } }, tx);
    }
    await recordAudit(
      { actorId: staff.id, action: approve ? 'payment.approved' : 'payment.rejected', resourceType: 'membership_payment', resourceId: reference, result: approve ? 'confirmed' : 'failed', details: { userId: u.id, transactionId: p.provider_reference, amount: p.amount, ...(approve ? {} : { reason }) }, ip },
      tx,
    );
    const { rows: updated } = await tx.query('SELECT * FROM membership_payments WHERE id = $1', [p.id]);
    return { payment: publicPayment(updated[0]) };
  });
}

export const approvePayment = (staff, reference, ip) => reviewPayment(staff, reference, true, null, ip);
export const rejectPayment = (staff, reference, reason, ip) => reviewPayment(staff, reference, false, reason, ip);

export async function listAuditLogs({ q, actor, ...paging }) {
  const f = filters();
  if (q) f.add("(a.action ILIKE ? ESCAPE '\\' OR a.resource_type ILIKE ? ESCAPE '\\')", likePattern(q));
  if (actor) f.add('s.username = ?', actor);
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT a.*, s.username AS actor_username, count(*) OVER() AS total_count
     FROM audit_logs a LEFT JOIN users s ON s.id = a.actor_id ${f.sql()} ORDER BY a.created_at DESC, a.id DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(rows.map(toAudit), total(rows), paging);
}

// Rules and announcements -----------------------------------------------------------------------

export async function createRule(staff, data, ip) {
  const { rows } = await query(
    `INSERT INTO community_rules (section, title, body, position)
     VALUES ($1::varchar, $2, $3, COALESCE($4::int, (SELECT COALESCE(max(position), 0) + 1 FROM community_rules WHERE section = $1::varchar))) RETURNING id`,
    [data.section, data.title, data.body, data.position ?? null],
  );
  await recordAudit({ actorId: staff.id, action: 'rule.created', resourceType: 'rule', resourceId: String(rows[0].id), details: { title: data.title }, ip });
  return { rule: { id: Number(rows[0].id) }, ...(await communityRules()) };
}

export async function updateRule(staff, id, data, ip) {
  const { rowCount } = await query(
    'UPDATE community_rules SET title = COALESCE($2, title), body = COALESCE($3, body), position = COALESCE($4, position) WHERE id = $1',
    [id, data.title ?? null, data.body ?? null, data.position ?? null],
  );
  if (!rowCount) throw notFound('rule');
  await recordAudit({ actorId: staff.id, action: 'rule.updated', resourceType: 'rule', resourceId: String(id), details: data, ip });
  return communityRules();
}

export async function deleteRule(staff, id, ip) {
  const { rows } = await query('DELETE FROM community_rules WHERE id = $1 RETURNING title, body, section', [id]);
  if (!rows[0]) throw notFound('rule');
  await recordAudit({ actorId: staff.id, action: 'rule.deleted', resourceType: 'rule', resourceId: String(id), details: rows[0], ip });
  return communityRules();
}

export async function listAnnouncements(paging) {
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT a.*, u.full_name AS author_full_name, count(*) OVER() AS total_count
     FROM announcements a LEFT JOIN users u ON u.id = a.created_by ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
    [page.limit, page.offset],
  );
  return pageResult(rows.map(toAnnouncement), total(rows), paging);
}

export async function saveAnnouncement(staff, id, data, ip) {
  const { rows } = id
    ? await query(
      'UPDATE announcements SET title = COALESCE($2, title), body = COALESCE($3, body), published = COALESCE($4, published) WHERE id = $1 RETURNING *',
      [id, data.title ?? null, data.body ?? null, data.published ?? null],
    )
    : await query('INSERT INTO announcements (title, body, published, created_by) VALUES ($1, $2, $3, $4) RETURNING *', [data.title, data.body, data.published ?? true, staff.id]);
  if (!rows[0]) throw notFound('announcement');
  await recordAudit({ actorId: staff.id, action: id ? 'announcement.updated' : 'announcement.created', resourceType: 'announcement', resourceId: String(rows[0].id), details: { title: rows[0].title, published: rows[0].published }, ip });
  return { announcement: toAnnouncement({ ...rows[0], author_full_name: staff.full_name }) };
}

export async function deleteAnnouncement(staff, id, ip) {
  const { rows } = await query('DELETE FROM announcements WHERE id = $1 RETURNING title', [id]);
  if (!rows[0]) throw notFound('announcement');
  await recordAudit({ actorId: staff.id, action: 'announcement.deleted', resourceType: 'announcement', resourceId: String(id), details: rows[0], ip });
}

// Support requests -----------------------------------------------------------------------------

export async function listTickets({ status, q, ...paging }) {
  const f = filters();
  if (status) f.add('t.status = ?', status);
  if (q) f.add("(t.subject ILIKE ? ESCAPE '\\' OR t.message ILIKE ? ESCAPE '\\' OR t.contact ILIKE ? ESCAPE '\\' OR t.name ILIKE ? ESCAPE '\\')", likePattern(q));
  const page = toOffset(paging);
  const { rows } = await query(
    `SELECT t.*, u.username, count(*) OVER() AS total_count FROM support_tickets t LEFT JOIN users u ON u.id = t.user_id
     ${f.sql()} ORDER BY t.created_at DESC ${f.page(page)}`,
    f.params,
  );
  return pageResult(rows.map((r) => toTicket(r, { staff: true })), total(rows), paging);
}

/** Answer a request: saved for the member (Help & support) and emailed when possible. */
export async function replyTicket(staff, id, reply, ip) {
  const { rows } = await query('SELECT * FROM support_tickets WHERE id = $1', [id]);
  const t = rows[0];
  if (!t) throw notFound('support request');
  if (t.status === 'closed') throw new AppError(409, 'This request is closed.', { code: 'TICKET_CLOSED' });
  const delivery = await sendSupportReply({ contact: t.contact, name: t.name, subject: t.subject, reply, original: t.message });
  const { rows: updated } = await query(
    "UPDATE support_tickets SET reply = $2, replied_by = $3, replied_at = now(), status = 'answered' WHERE id = $1 RETURNING *",
    [id, reply, staff.id],
  );
  if (t.user_id) await notify({ userId: t.user_id, type: 'support_reply', entityType: 'ticket', entityId: id, data: { subject: t.subject } });
  await recordAudit({ actorId: staff.id, action: 'ticket.replied', resourceType: 'ticket', resourceId: String(id), details: { delivery }, ip });
  return { ticket: toTicket({ ...updated[0], reply_delivery: delivery }, { staff: true }) };
}

export async function closeTicket(staff, id, ip) {
  const { rows } = await query("UPDATE support_tickets SET status = 'closed' WHERE id = $1 RETURNING *", [id]);
  if (!rows[0]) throw notFound('support request');
  await recordAudit({ actorId: staff.id, action: 'ticket.closed', resourceType: 'ticket', resourceId: String(id), ip });
  return { ticket: toTicket(rows[0], { staff: true }) };
}
