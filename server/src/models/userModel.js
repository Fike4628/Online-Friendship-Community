import { query } from '../config/db.js';

const COLUMNS =
  'id, full_name, username, email, phone, password_hash, role, status, contact_verified_at, phone_verified_at, email_verified_at, onboarded_at, created_at, token_version, suspended_at, suspension_reason, (SELECT avatar_url FROM profiles WHERE user_id = users.id) AS avatar_url';

export const userModel = {
  async findById(id, db = { query }) {
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM users WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async findByContact({ channel, value }) {
    const column = channel === 'email' ? 'email' : 'phone';
    const { rows } = await query(`SELECT ${COLUMNS} FROM users WHERE ${column} = $1`, [value]);
    return rows[0] ?? null;
  },

  async usernameExists(username) {
    const { rowCount } = await query('SELECT 1 FROM users WHERE username = $1', [username]);
    return rowCount > 0;
  },

  async create({ fullName, username, contact, passwordHash }, db = { query }) {
    const { rows } = await db.query(
      `INSERT INTO users (full_name, username, email, phone, password_hash)
       VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
      [fullName, username, contact.channel === 'email' ? contact.value : null, contact.channel === 'phone' ? contact.value : null, passwordHash],
    );
    return rows[0];
  },

  async setStatus(id, status, db = { query }) {
    const { rows } = await db.query(`UPDATE users SET status = $2 WHERE id = $1 RETURNING ${COLUMNS}`, [id, status]);
    return rows[0];
  },

  async markVerified(id, db = { query }) {
    const { rows } = await db.query(
      `UPDATE users SET contact_verified_at = now(), status = 'awaiting_payment'
       WHERE id = $1 AND status = 'unverified' RETURNING ${COLUMNS}`,
      [id],
    );
    return rows[0];
  },

  /** Locks the account row until the transaction ends (serialises code requests per account). */
  async lockById(id, db) {
    await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [id]);
  },

  /** Records a verified phone number or email address; it replaces the previous one. */
  async setVerifiedContact(id, type, value, db = { query }) {
    const sql =
      type === 'phone'
        ? 'UPDATE users SET phone = $2, phone_verified_at = now() WHERE id = $1'
        : 'UPDATE users SET email = $2, email_verified_at = now() WHERE id = $1';
    const { rows } = await db.query(`${sql} RETURNING ${COLUMNS}`, [id, value]);
    return rows[0];
  },

  async markOnboarded(id, db = { query }) {
    const { rows } = await db.query(
      `UPDATE users SET onboarded_at = COALESCE(onboarded_at, now()) WHERE id = $1 RETURNING ${COLUMNS}`,
      [id],
    );
    return rows[0];
  },

  /** Newest active, onboarded members other than the viewer (feed sidebar until friend suggestions exist). */
  async suggested(viewerId, limit = 5) {
    const { rows } = await query(
      `SELECT u.id, u.full_name, u.username, p.interests, p.avatar_url
       FROM users u LEFT JOIN profiles p ON p.user_id = u.id
       WHERE u.status = 'active' AND u.onboarded_at IS NOT NULL AND u.id <> $1
       ORDER BY u.onboarded_at DESC LIMIT $2`,
      [viewerId, limit],
    );
    return rows;
  },

  touchLogin(id) {
    return query('UPDATE users SET last_login_at = now() WHERE id = $1', [id]);
  },
};
