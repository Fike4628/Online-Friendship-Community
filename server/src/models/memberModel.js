import { query } from '../config/db.js';
import { avatarUrl } from '../utils/serialize.js';

/** Friendship state of member `u` as seen by viewer $1: friends | request_sent | request_received | null. */
export const FRIENDSHIP_STATE = `(
  SELECT CASE WHEN f.status = 'accepted' THEN 'friends' WHEN f.requester_id = $1 THEN 'request_sent' ELSE 'request_received' END
  FROM friendships f
  WHERE LEAST(f.requester_id, f.addressee_id) = LEAST($1::uuid, u.id) AND GREATEST(f.requester_id, f.addressee_id) = GREATEST($1::uuid, u.id)
)`;

// Members others can find: active and past onboarding.
export const DISCOVERABLE = `u.status = 'active' AND u.onboarded_at IS NOT NULL`;

const CARD = `u.id, u.full_name, u.username, u.created_at, p.avatar_url, p.bio, p.interests, p.visibility, ${FRIENDSHIP_STATE} AS friendship`;

export const memberModel = {
  async byUsername(viewerId, username) {
    const { rows } = await query(
      `SELECT ${CARD}, u.status, u.onboarded_at, p.location, p.occupation,
              (SELECT count(*)::int FROM friendships f WHERE f.status = 'accepted' AND (f.requester_id = u.id OR f.addressee_id = u.id)) AS friend_count,
              (SELECT count(*)::int FROM posts x WHERE x.author_id = u.id AND x.deleted_at IS NULL AND x.group_id IS NULL) AS post_count
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.username = $2`,
      [viewerId, username],
    );
    return rows[0] ?? null;
  },

  async findCard(viewerId, userId) {
    const { rows } = await query(`SELECT ${CARD} FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = $2 AND ${DISCOVERABLE}`, [viewerId, userId]);
    return rows[0] ?? null;
  },

  async search(viewerId, pattern, limit) {
    const { rows } = await query(
      `SELECT ${CARD} FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       WHERE ${DISCOVERABLE} AND u.id <> $1 AND (u.full_name ILIKE $2 ESCAPE '\\' OR u.username ILIKE $2 ESCAPE '\\')
       ORDER BY (u.username ILIKE $2 ESCAPE '\\') DESC, u.full_name LIMIT $3`,
      [viewerId, pattern, limit],
    );
    return rows;
  },

  /** Newest members the viewer is not connected with yet, sharing interests first. */
  async suggestions(viewerId, limit) {
    const { rows } = await query(
      `SELECT ${CARD} FROM users u
       LEFT JOIN profiles p ON p.user_id = u.id
       LEFT JOIN profiles me ON me.user_id = $1
       WHERE ${DISCOVERABLE} AND u.id <> $1 AND ${FRIENDSHIP_STATE} IS NULL
       ORDER BY cardinality(ARRAY(SELECT unnest(p.interests) INTERSECT SELECT unnest(me.interests))) DESC, u.onboarded_at DESC
       LIMIT $2`,
      [viewerId, limit],
    );
    return rows;
  },

  async friends(viewerId, userId, { offset, limit }) {
    const { rows } = await query(
      `SELECT ${CARD} FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.requester_id = $2 THEN f.addressee_id ELSE f.requester_id END
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE f.status = 'accepted' AND (f.requester_id = $2 OR f.addressee_id = $2) AND u.status = 'active'
       ORDER BY u.full_name LIMIT $3 OFFSET $4`,
      [viewerId, userId, limit, offset],
    );
    return rows;
  },

  /** Pending requests: `incoming` (to the viewer) or outgoing (sent by the viewer). */
  async requests(viewerId, incoming) {
    const { rows } = await query(
      `SELECT ${CARD}, f.created_at AS requested_at FROM friendships f
       JOIN users u ON u.id = ${incoming ? 'f.requester_id' : 'f.addressee_id'}
       LEFT JOIN profiles p ON p.user_id = u.id
       WHERE f.status = 'pending' AND ${incoming ? 'f.addressee_id' : 'f.requester_id'} = $1 AND u.status = 'active'
       ORDER BY f.created_at DESC`,
      [viewerId],
    );
    return rows;
  },
};

export const friendshipModel = {
  async between(a, b, db = { query }) {
    const { rows } = await db.query(
      `SELECT * FROM friendships WHERE LEAST(requester_id, addressee_id) = LEAST($1::uuid, $2::uuid)
       AND GREATEST(requester_id, addressee_id) = GREATEST($1::uuid, $2::uuid) FOR UPDATE`,
      [a, b],
    );
    return rows[0] ?? null;
  },
  async create(requesterId, addresseeId, db) {
    await db.query('INSERT INTO friendships (requester_id, addressee_id) VALUES ($1, $2)', [requesterId, addresseeId]);
  },
  async accept(id, db) {
    await db.query("UPDATE friendships SET status = 'accepted', responded_at = now() WHERE id = $1", [id]);
  },
  async remove(id, db) {
    await db.query('DELETE FROM friendships WHERE id = $1', [id]);
  },
};

/** A member as shown in lists and cards. Profile details only when the profile is visible to the viewer. */
export function memberCard(row, viewerId) {
  const self = row.id === viewerId;
  const open = self || row.visibility === 'community' || (row.visibility === 'friends' && row.friendship === 'friends');
  return {
    id: row.id,
    fullName: row.full_name,
    username: row.username,
    avatarUrl: avatarUrl(row.avatar_url), // the photo and name are always shown, even on private profiles
    bio: open ? row.bio ?? null : null,
    interests: open ? (row.interests ?? []).slice(0, 5) : [],
    friendship: self ? 'self' : row.friendship ?? 'none',
  };
}
