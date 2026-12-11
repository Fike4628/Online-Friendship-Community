import { avatarUrl } from '../utils/serialize.js';
import { query, withTransaction } from '../config/db.js';
import { AppError } from '../utils/AppError.js';
import { encodeCursor } from '../utils/cursor.js';

/*
 * One-to-one messages between friends. A conversation is the ordered pair (user_low, user_high).
 * After an unfriending the history stays readable, but nobody can send new messages.
 */
const pair = (a, b) => (a < b ? [a, b] : [b, a]);
const notFound = () => new AppError(404, 'This conversation could not be found.', { code: 'CONVERSATION_NOT_FOUND' });

const CONVERSATION = `
  SELECT c.id, c.last_message_at, o.id AS other_id, o.full_name AS other_full_name, o.username AS other_username, (SELECT avatar_url FROM profiles WHERE user_id = o.id) AS other_avatar,
         are_friends(o.id, $1) AS can_send,
         lm.body AS last_body, lm.sender_id AS last_sender_id, lm.created_at AS last_created_at,
         (SELECT count(*)::int FROM messages m WHERE m.conversation_id = c.id AND m.sender_id <> $1 AND m.read_at IS NULL) AS unread
  FROM conversations c
  JOIN users o ON o.id = CASE WHEN c.user_low = $1 THEN c.user_high ELSE c.user_low END
  LEFT JOIN LATERAL (SELECT body, sender_id, created_at FROM messages WHERE conversation_id = c.id ORDER BY created_at DESC, id DESC LIMIT 1) lm ON true
  WHERE (c.user_low = $1 OR c.user_high = $1)`;

const toConversation = (r, viewerId) => ({
  id: r.id,
  member: { id: r.other_id, fullName: r.other_full_name, username: r.other_username, avatarUrl: avatarUrl(r.other_avatar) },
  canSend: r.can_send,
  lastMessage: r.last_body ? { body: r.last_body, mine: r.last_sender_id === viewerId, createdAt: r.last_created_at } : null,
  unread: r.unread,
  updatedAt: r.last_message_at,
});

const toMessage = (r, viewerId) => ({ id: r.id, body: r.body, mine: r.sender_id === viewerId, createdAt: r.created_at, readAt: r.read_at });

async function participant(viewer, conversationId, db = { query }) {
  const { rows } = await db.query(`${CONVERSATION} AND c.id = $2`, [viewer.id, conversationId]);
  if (!rows[0]) throw notFound();
  return rows[0];
}

export async function listConversations(viewer) {
  const { rows } = await query(`${CONVERSATION} AND lm.body IS NOT NULL ORDER BY c.last_message_at DESC LIMIT 100`, [viewer.id]);
  return { conversations: rows.map((r) => toConversation(r, viewer.id)) };
}

/** Find or start the conversation with a friend. */
export async function openConversation(viewer, userId) {
  if (userId === viewer.id) throw new AppError(422, "You can't message yourself.", { code: 'SELF_MESSAGE' });
  const [low, high] = pair(viewer.id, userId);
  const existing = await query('SELECT id FROM conversations WHERE user_low = $1 AND user_high = $2', [low, high]);
  if (!existing.rows[0]) {
    const { rows } = await query("SELECT are_friends($1, $2) AS f, (SELECT status FROM users WHERE id = $2) AS status", [viewer.id, userId]);
    if (!rows[0].status) throw new AppError(404, 'This member could not be found.', { code: 'MEMBER_NOT_FOUND' });
    if (!rows[0].f) throw new AppError(403, 'You can only message your friends.', { code: 'NOT_FRIENDS' });
    await query('INSERT INTO conversations (user_low, user_high) VALUES ($1, $2) ON CONFLICT DO NOTHING', [low, high]);
  }
  const { rows } = await query('SELECT id FROM conversations WHERE user_low = $1 AND user_high = $2', [low, high]);
  return { conversation: toConversation(await participant(viewer, rows[0].id), viewer.id) };
}

export async function getConversation(viewer, conversationId) {
  return { conversation: toConversation(await participant(viewer, conversationId), viewer.id) };
}

/** Newest first, keyset-paginated; the client shows them oldest-first. */
export async function listMessages(viewer, conversationId, { cursor, limit }) {
  await participant(viewer, conversationId);
  const { rows } = await query(
    `SELECT id, sender_id, body, created_at, read_at, created_at::text AS cursor_ts FROM messages
     WHERE conversation_id = $1 AND ($2::timestamptz IS NULL OR (created_at, id) < ($2::timestamptz, $3::uuid))
     ORDER BY created_at DESC, id DESC LIMIT $4`,
    [conversationId, cursor?.ts ?? null, cursor?.id ?? null, limit + 1],
  );
  const page = rows.slice(0, limit);
  return { messages: page.map((r) => toMessage(r, viewer.id)), nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null };
}

export async function sendMessage(viewer, conversationId, body) {
  return withTransaction(async (tx) => {
    const conv = await participant(viewer, conversationId, tx);
    if (!conv.can_send) throw new AppError(403, 'You can only message your friends.', { code: 'NOT_FRIENDS' });
    const { rows: settings } = await tx.query('SELECT messages_from FROM user_settings WHERE user_id = $1', [conv.other_id]);
    if (settings[0]?.messages_from === 'nobody') {
      throw new AppError(403, 'This member has turned off private messages.', { code: 'MESSAGES_CLOSED' });
    }
    const { rows } = await tx.query(
      'INSERT INTO messages (conversation_id, sender_id, body) VALUES ($1, $2, $3) RETURNING id, sender_id, body, created_at, read_at',
      [conversationId, viewer.id, body],
    );
    await tx.query('UPDATE conversations SET last_message_at = $2 WHERE id = $1', [conversationId, rows[0].created_at]);
    return { message: toMessage(rows[0], viewer.id) };
  });
}

export async function markRead(viewer, conversationId) {
  await participant(viewer, conversationId);
  await query('UPDATE messages SET read_at = now() WHERE conversation_id = $1 AND sender_id <> $2 AND read_at IS NULL', [conversationId, viewer.id]);
}
