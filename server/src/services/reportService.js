import { query } from '../config/db.js';
import { commentModel } from '../models/postModel.js';
import { memberModel } from '../models/memberModel.js';
import { visibleOr404 } from './postService.js';
import { AppError } from '../utils/AppError.js';

const gone = () => new AppError(404, 'This content is no longer available.', { code: 'TARGET_NOT_FOUND' });

/**
 * What is being reported, checked against what the reporter can see.
 * Returns the owner of the content and a copy of it as it is now.
 */
async function resolveTarget(viewer, type, id) {
  if (type === 'post') {
    const p = await visibleOr404(viewer, id);
    return { ownerId: p.author_id, snapshot: { body: p.body, author: p.author_username, images: p.media.length, groupId: p.group_id } };
  }
  if (type === 'comment') {
    const c = await commentModel.findById(id);
    if (!c) throw gone();
    await visibleOr404(viewer, c.post_id);
    return { ownerId: c.author_id, snapshot: { body: c.body, author: c.author_username, postId: c.post_id } };
  }
  if (type === 'user') {
    const m = await memberModel.findCard(viewer.id, id);
    if (!m) throw gone();
    return { ownerId: m.id, snapshot: { username: m.username, fullName: m.full_name, bio: m.bio } };
  }
  if (type === 'group') {
    const { rows } = await query('SELECT owner_id, name, description FROM groups WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (!rows[0]) throw gone();
    return { ownerId: rows[0].owner_id, snapshot: { name: rows[0].name, description: rows[0].description } };
  }
  if (type === 'event') {
    const { rows } = await query('SELECT created_by, title, description FROM events WHERE id = $1 AND deleted_at IS NULL', [id]);
    if (!rows[0]) throw gone();
    return { ownerId: rows[0].created_by, snapshot: { title: rows[0].title, description: rows[0].description } };
  }
  // message: only a received message in one of the reporter's own conversations.
  const { rows } = await query(
    `SELECT m.sender_id, m.body, u.username FROM messages m JOIN conversations c ON c.id = m.conversation_id JOIN users u ON u.id = m.sender_id
     WHERE m.id = $1 AND (c.user_low = $2 OR c.user_high = $2) AND m.sender_id <> $2`,
    [id, viewer.id],
  );
  if (!rows[0]) throw gone();
  return { ownerId: rows[0].sender_id, snapshot: { body: rows[0].body, author: rows[0].username } };
}

export async function createReport(viewer, { targetType, targetId, reason, details }) {
  const target = await resolveTarget(viewer, targetType, targetId);
  if (target.ownerId === viewer.id) throw new AppError(422, "You can't report your own content.", { code: 'OWN_CONTENT' });
  try {
    const { rows } = await query(
      `INSERT INTO reports (reporter_id, target_type, target_id, target_user_id, reason, details, snapshot)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, status, created_at`,
      [viewer.id, targetType, targetId, target.ownerId, reason, details || null, target.snapshot],
    );
    return { report: { id: Number(rows[0].id), status: rows[0].status, createdAt: rows[0].created_at } };
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'You already reported this. Our team is reviewing it.', { code: 'ALREADY_REPORTED' });
    throw err;
  }
}
