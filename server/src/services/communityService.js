import { query } from '../config/db.js';
import { postModel } from '../models/postModel.js';
import * as members from './memberService.js';
import { listGroups } from './groupService.js';
import { listEvents } from './eventService.js';
import { toPost } from './postService.js';
import { notificationModel, publicNotification } from './notificationService.js';
import { sendSupportReply } from './delivery/index.js';
import { likePattern, toOffset } from '../utils/pagination.js';
import { AppError } from '../utils/AppError.js';

// Search and explore ------------------------------------------------------------------

export async function search(viewer, { q, type }) {
  const pattern = likePattern(q);
  const limit = type === 'all' ? 6 : 20;
  const want = (t) => type === 'all' || type === t;
  const [membersFound, posts, groups, events] = await Promise.all([
    want('members') ? members.search(viewer, pattern, limit) : [],
    want('posts') ? postModel.search(viewer.id, pattern, limit) : [],
    want('groups') ? listGroups(viewer, { q: pattern, offset: 0, limit }).then((r) => r.groups) : [],
    want('events') ? listEvents(viewer, { scope: 'upcoming', q: pattern, offset: 0, limit }).then((r) => r.events) : [],
  ]);
  return { query: q, members: membersFound, posts: posts.map((r) => toPost(r, viewer)), groups, events };
}

export async function explore(viewer) {
  const [trending, suggested, groups, events] = await Promise.all([
    postModel.trending(viewer.id, { days: 14, limit: 6 }),
    members.suggestions(viewer, 8),
    listGroups(viewer, { offset: 0, limit: 6 }),
    listEvents(viewer, { scope: 'upcoming', offset: 0, limit: 6 }),
  ]);
  return { trendingPosts: trending.map((r) => toPost(r, viewer)), members: suggested, groups: groups.groups, events: events.events };
}

// Notifications ------------------------------------------------------------------------

export async function listNotifications(user, paging) {
  const { offset, limit } = toOffset(paging);
  const rows = await notificationModel.list(user.id, { offset, limit: limit + 1 });
  return { notifications: rows.slice(0, limit).map(publicNotification), page: paging.page, hasMore: rows.length > limit };
}

export async function counters(user) {
  const c = await notificationModel.counts(user.id);
  return { notifications: c.notifications, messages: c.messages, friendRequests: c.friend_requests };
}

export async function markNotificationRead(user, id) {
  if (!(await notificationModel.markRead(user.id, id))) throw new AppError(404, 'Notification not found.', { code: 'NOT_FOUND' });
}

export const markAllNotificationsRead = (user) => notificationModel.markAllRead(user.id);

// Rules and announcements ----------------------------------------------------------------

const toRule = (r) => ({ id: Number(r.id), section: r.section, title: r.title, body: r.body, position: r.position });

export async function communityRules() {
  const { rows } = await query('SELECT * FROM community_rules ORDER BY section, position, id');
  return { conditions: rows.filter((r) => r.section === 'condition').map(toRule), rules: rows.filter((r) => r.section === 'rule').map(toRule) };
}

export const toAnnouncement = (r) => ({
  id: Number(r.id),
  title: r.title,
  body: r.body,
  published: r.published,
  author: r.author_full_name ? { fullName: r.author_full_name } : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export async function announcements(limit = 5) {
  const { rows } = await query(
    `SELECT a.*, u.full_name AS author_full_name FROM announcements a LEFT JOIN users u ON u.id = a.created_by
     WHERE a.published ORDER BY a.created_at DESC LIMIT $1`,
    [limit],
  );
  return { announcements: rows.map(toAnnouncement) };
}

// Help & support -------------------------------------------------------------------------

export const toTicket = (r, { staff = false } = {}) => ({
  id: Number(r.id),
  category: r.category,
  subject: r.subject,
  message: r.message,
  status: r.status,
  reply: r.reply,
  repliedAt: r.replied_at,
  createdAt: r.created_at,
  ...(staff ? { name: r.name, contact: r.contact, userId: r.user_id, username: r.username ?? null, replyDelivery: r.reply_delivery ?? undefined } : {}),
});

/** Anyone can contact support; signed-in members also see the answers in Help & support. */
export async function createTicket(user, data) {
  const { rows } = await query(
    `INSERT INTO support_tickets (user_id, name, contact, category, subject, message) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [user?.id ?? null, data.name, data.contact, data.category, data.subject, data.message],
  );
  return { ticket: toTicket(rows[0]) };
}

export async function myTickets(user) {
  const { rows } = await query('SELECT * FROM support_tickets WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [user.id]);
  return { tickets: rows.map((r) => toTicket(r)) };
}

export { sendSupportReply };
