import { avatarUrl } from '../utils/serialize.js';
import { query } from '../config/db.js';

/*
 * In-app notifications. Types and the setting that can turn each off:
 *   friend_request, friend_accepted          notify_friend_requests
 *   post_reaction                            notify_reactions
 *   post_comment                             notify_comments
 *   group_join_request, group_join_approved  notify_groups
 *   event_attendee, event_cancelled          notify_events
 *   report_resolved, support_reply, warning  always sent
 */
const PREFERENCE = {
  friend_request: 'notify_friend_requests',
  friend_accepted: 'notify_friend_requests',
  post_reaction: 'notify_reactions',
  post_comment: 'notify_comments',
  group_join_request: 'notify_groups',
  group_join_approved: 'notify_groups',
  event_attendee: 'notify_events',
  event_cancelled: 'notify_events',
};

/** Create a notification unless it is the member's own action or they turned that kind off. */
export async function notify({ userId, type, actorId = null, entityType = null, entityId = null, data = {} }, db = { query }) {
  if (!userId || userId === actorId) return;
  const pref = PREFERENCE[type];
  await db.query(
    `INSERT INTO notifications (user_id, type, actor_id, entity_type, entity_id, data)
     SELECT $1, $2, $3, $4, $5, $6
     WHERE ${pref ? `COALESCE((SELECT ${pref} FROM user_settings WHERE user_id = $1), true)` : 'true'}`,
    [userId, type, actorId, entityType, entityId === null ? null : String(entityId), data],
  );
}

export const notificationModel = {
  async list(userId, { offset, limit }) {
    const { rows } = await query(
      `SELECT n.id, n.type, n.entity_type, n.entity_id, n.data, n.read_at, n.created_at,
              a.id AS actor_id, a.full_name AS actor_full_name, a.username AS actor_username, (SELECT avatar_url FROM profiles WHERE user_id = a.id) AS actor_avatar
       FROM notifications n LEFT JOIN users a ON a.id = n.actor_id
       WHERE n.user_id = $1 ORDER BY n.created_at DESC, n.id DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    );
    return rows;
  },
  async counts(userId) {
    const { rows } = await query(
      `SELECT
         (SELECT count(*)::int FROM notifications WHERE user_id = $1 AND read_at IS NULL) AS notifications,
         (SELECT count(*)::int FROM messages m JOIN conversations c ON c.id = m.conversation_id
            WHERE (c.user_low = $1 OR c.user_high = $1) AND m.sender_id <> $1 AND m.read_at IS NULL) AS messages,
         (SELECT count(*)::int FROM friendships WHERE addressee_id = $1 AND status = 'pending') AS friend_requests`,
      [userId],
    );
    return rows[0];
  },
  async markRead(userId, id) {
    const { rowCount } = await query('UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2', [id, userId]);
    return rowCount === 1;
  },
  async markAllRead(userId) {
    await query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId]);
  },
};

export const publicNotification = (r) => ({
  id: Number(r.id),
  type: r.type,
  actor: r.actor_id ? { id: r.actor_id, fullName: r.actor_full_name, username: r.actor_username, avatarUrl: avatarUrl(r.actor_avatar) } : null,
  entityType: r.entity_type,
  entityId: r.entity_id,
  data: r.data,
  read: Boolean(r.read_at),
  createdAt: r.created_at,
});
