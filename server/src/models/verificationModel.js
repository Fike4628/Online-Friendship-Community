import { query } from '../config/db.js';

const COLUMNS = 'id, user_id, verification_type, destination, otp_hash, attempts, expires_at, verified_at, created_at';

/** One-time verification challenges (table `verifications`), one series per user and type. */
export const verificationModel = {
  async create({ userId, type, destination, otpHash, expiresAt }, db = { query }) {
    const { rows } = await db.query(
      `INSERT INTO verifications (user_id, verification_type, destination, otp_hash, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [userId, type, destination, otpHash, expiresAt],
    );
    return rows[0];
  },

  /** The newest challenge of this type; only the newest one can be used. */
  async latest(userId, type, { db = { query }, lock = false } = {}) {
    const { rows } = await db.query(
      `SELECT ${COLUMNS} FROM verifications WHERE user_id = $1 AND verification_type = $2
       ORDER BY created_at DESC, id DESC LIMIT 1 ${lock ? 'FOR UPDATE' : ''}`,
      [userId, type],
    );
    return rows[0] ?? null;
  },

  /** Codes sent in the last hour to this account (for this type) and to this destination. */
  async recentSends(userId, type, destination, db = { query }) {
    const { rows } = await db.query(
      `SELECT
         count(*) FILTER (WHERE user_id = $1 AND verification_type = $2)::int AS by_user,
         count(*) FILTER (WHERE destination = $3)::int AS by_destination
       FROM verifications
       WHERE created_at > now() - interval '1 hour' AND (user_id = $1 OR destination = $3)`,
      [userId, type, destination],
    );
    return rows[0];
  },

  async addAttempt(id, db = { query }) {
    const { rows } = await db.query('UPDATE verifications SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts', [id]);
    return rows[0].attempts;
  },

  async markVerified(id, db = { query }) {
    const { rowCount } = await db.query('UPDATE verifications SET verified_at = now() WHERE id = $1 AND verified_at IS NULL', [id]);
    return rowCount === 1;
  },

  /** Removes a challenge whose code could not be delivered, so it does not block a retry. */
  async remove(id, db = { query }) {
    await db.query('DELETE FROM verifications WHERE id = $1 AND verified_at IS NULL', [id]);
  },
};
