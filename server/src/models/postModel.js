import { query } from '../config/db.js';

/**
 * Who can see a post ($1 is always the viewer's id):
 * - its author always;
 * - a group post: active members of that (not deleted) group;
 * - otherwise by visibility: public → every active member, friends → accepted friends, private → author only.
 */
export const VISIBLE_TO_VIEWER = `p.deleted_at IS NULL AND u.status = 'active' AND (
  p.author_id = $1
  OR (p.group_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM group_members gm JOIN groups g ON g.id = gm.group_id
        WHERE gm.group_id = p.group_id AND gm.user_id = $1 AND gm.status = 'active' AND g.deleted_at IS NULL))
  OR (p.group_id IS NULL AND (p.visibility = 'public' OR (p.visibility = 'friends' AND are_friends(p.author_id, $1))))
)`;

const POST_SELECT = `
  SELECT p.id, p.author_id, p.body, p.visibility, p.created_at, p.edited_at,
         p.created_at::text AS cursor_ts,
         u.full_name AS author_full_name, u.username AS author_username, (SELECT avatar_url FROM profiles WHERE user_id = u.id) AS author_avatar,
         COALESCE((SELECT json_agg(json_build_object('id', m.id, 'key', m.storage_key, 'width', m.width, 'height', m.height) ORDER BY m.position)
                   FROM post_media m WHERE m.post_id = p.id), '[]') AS media,
         COALESCE((SELECT json_object_agg(t.type, t.n)
                   FROM (SELECT type, count(*)::int AS n FROM reactions r WHERE r.post_id = p.id GROUP BY type) t), '{}') AS reaction_counts,
         (SELECT r.type FROM reactions r WHERE r.post_id = p.id AND r.user_id = $1) AS my_reaction,
         (SELECT count(*)::int FROM comments c WHERE c.post_id = p.id AND c.deleted_at IS NULL) AS comment_count,
         EXISTS (SELECT 1 FROM saved_posts s WHERE s.post_id = p.id AND s.user_id = $1) AS saved,
         p.group_id, (SELECT g.name FROM groups g WHERE g.id = p.group_id) AS group_name
  FROM posts p JOIN users u ON u.id = p.author_id`;

const PAGE = `($2::timestamptz IS NULL OR (p.created_at, p.id) < ($2::timestamptz, $3::uuid))`;
const pageArgs = (cursor) => [cursor?.ts ?? null, cursor?.id ?? null];

export const postModel = {
  async create({ authorId, body, visibility, groupId = null }, db = { query }) {
    const { rows } = await db.query('INSERT INTO posts (author_id, body, visibility, group_id) VALUES ($1, $2, $3, $4) RETURNING id', [
      authorId, body, visibility, groupId,
    ]);
    return rows[0].id;
  },

  async addMedia(postId, media, db = { query }) {
    for (const m of media) {
      await db.query(
        `INSERT INTO post_media (post_id, storage_key, mime_type, width, height, size_bytes, position)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [postId, m.storageKey, m.mimeType, m.width, m.height, m.size, m.position],
      );
    }
  },

  /** Home feed (not group posts). Newest first, keyset-paginated by (created_at, id). */
  async feed(viewerId, { cursor, limit }) {
    const { rows } = await query(
      `${POST_SELECT}
       WHERE ${VISIBLE_TO_VIEWER} AND p.group_id IS NULL AND ${PAGE}
       ORDER BY p.created_at DESC, p.id DESC LIMIT $4`,
      [viewerId, ...pageArgs(cursor), limit],
    );
    return rows;
  },

  /** A member's posts on their profile (not group posts), as the viewer may see them. */
  async byAuthor(viewerId, authorId, { cursor, limit }) {
    const { rows } = await query(
      `${POST_SELECT}
       WHERE ${VISIBLE_TO_VIEWER} AND p.group_id IS NULL AND p.author_id = $5 AND ${PAGE}
       ORDER BY p.created_at DESC, p.id DESC LIMIT $4`,
      [viewerId, ...pageArgs(cursor), limit, authorId],
    );
    return rows;
  },

  async byGroup(viewerId, groupId, { cursor, limit }) {
    const { rows } = await query(
      `${POST_SELECT}
       WHERE ${VISIBLE_TO_VIEWER} AND p.group_id = $5 AND ${PAGE}
       ORDER BY p.created_at DESC, p.id DESC LIMIT $4`,
      [viewerId, ...pageArgs(cursor), limit, groupId],
    );
    return rows;
  },

  /** Saved posts that are still visible, most recently saved first (offset pages). */
  async saved(viewerId, { offset, limit }) {
    const { rows } = await query(
      `${POST_SELECT} JOIN saved_posts sp ON sp.post_id = p.id AND sp.user_id = $1
       WHERE ${VISIBLE_TO_VIEWER}
       ORDER BY sp.created_at DESC, p.id DESC LIMIT $2 OFFSET $3`,
      [viewerId, limit, offset],
    );
    return rows;
  },

  /** Text search in visible posts. `pattern` is an escaped ILIKE pattern. */
  async search(viewerId, pattern, limit) {
    const { rows } = await query(
      `${POST_SELECT} WHERE ${VISIBLE_TO_VIEWER} AND p.body ILIKE $2 ESCAPE '\\'
       ORDER BY p.created_at DESC, p.id DESC LIMIT $3`,
      [viewerId, pattern, limit],
    );
    return rows;
  },

  /** Public posts with the most reactions and comments in the last `days` days. */
  async trending(viewerId, { days, limit }) {
    const { rows } = await query(
      `SELECT * FROM (${POST_SELECT}
         WHERE ${VISIBLE_TO_VIEWER} AND p.group_id IS NULL AND p.visibility = 'public'
           AND p.created_at > now() - make_interval(days => $2)) t
       ORDER BY (t.comment_count + (SELECT count(*) FROM reactions r WHERE r.post_id = t.id)) DESC, t.created_at DESC
       LIMIT $3`,
      [viewerId, days, limit],
    );
    return rows;
  },

  async save(userId, postId) {
    await query('INSERT INTO saved_posts (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [userId, postId]);
  },

  async unsave(userId, postId) {
    await query('DELETE FROM saved_posts WHERE user_id = $1 AND post_id = $2', [userId, postId]);
  },

  async findVisible(viewerId, postId, db = { query }) {
    const { rows } = await db.query(`${POST_SELECT} WHERE ${VISIBLE_TO_VIEWER} AND p.id = $2`, [viewerId, postId]);
    return rows[0] ?? null;
  },

  async update(postId, { body, visibility }) {
    await query(
      `UPDATE posts SET body = COALESCE($2, body), visibility = COALESCE($3, visibility), edited_at = now()
       WHERE id = $1 AND deleted_at IS NULL`,
      [postId, body ?? null, visibility ?? null],
    );
  },

  async softDelete(postId, deletedBy) {
    await query('UPDATE posts SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL', [postId, deletedBy]);
  },

  /** Returns true when this is the member's first reaction to the post (not a change). */
  async setReaction(postId, userId, type) {
    const { rows } = await query(
      `INSERT INTO reactions (post_id, user_id, type) VALUES ($1, $2, $3)
       ON CONFLICT (post_id, user_id) DO UPDATE SET type = EXCLUDED.type, created_at = now()
       RETURNING (xmax = 0) AS inserted`,
      [postId, userId, type],
    );
    return rows[0].inserted;
  },

  async removeReaction(postId, userId) {
    await query('DELETE FROM reactions WHERE post_id = $1 AND user_id = $2', [postId, userId]);
  },
};

export const commentModel = {
  async create({ postId, authorId, body }) {
    const { rows } = await query('INSERT INTO comments (post_id, author_id, body) VALUES ($1, $2, $3) RETURNING id', [postId, authorId, body]);
    return rows[0].id;
  },

  /** Oldest first, keyset-paginated by (created_at, id). */
  async listForPost(postId, { cursor, limit }) {
    const { rows } = await query(
      `SELECT c.id, c.post_id, c.author_id, c.body, c.created_at, c.created_at::text AS cursor_ts,
              u.full_name AS author_full_name, u.username AS author_username, (SELECT avatar_url FROM profiles WHERE user_id = u.id) AS author_avatar
       FROM comments c JOIN users u ON u.id = c.author_id
       WHERE c.post_id = $1 AND c.deleted_at IS NULL AND u.status = 'active'
         AND ($2::timestamptz IS NULL OR (c.created_at, c.id) > ($2::timestamptz, $3::uuid))
       ORDER BY c.created_at, c.id
       LIMIT $4`,
      [postId, cursor?.ts ?? null, cursor?.id ?? null, limit],
    );
    return rows;
  },

  async findById(commentId) {
    const { rows } = await query(
      `SELECT c.id, c.post_id, c.author_id, c.body, c.created_at, c.created_at::text AS cursor_ts,
              u.full_name AS author_full_name, u.username AS author_username, (SELECT avatar_url FROM profiles WHERE user_id = u.id) AS author_avatar, p.author_id AS post_author_id
       FROM comments c JOIN users u ON u.id = c.author_id JOIN posts p ON p.id = c.post_id
       WHERE c.id = $1 AND c.deleted_at IS NULL`,
      [commentId],
    );
    return rows[0] ?? null;
  },

  async softDelete(commentId, deletedBy) {
    await query('UPDATE comments SET deleted_at = now(), deleted_by = $2 WHERE id = $1 AND deleted_at IS NULL', [commentId, deletedBy]);
  },
};
