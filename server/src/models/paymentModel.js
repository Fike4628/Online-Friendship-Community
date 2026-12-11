import { query } from '../config/db.js';

const COLUMNS = 'id, reference, user_id, amount, currency, method, provider, provider_reference, status, failure_reason, confirmed_at, created_at, payer_name, payer_account, reviewed_at';

export const paymentModel = {
  async create({ reference, userId, amount, method, provider, providerReference = null, payerName = null, payerAccount = null }, db = { query }) {
    const { rows } = await db.query(
      `INSERT INTO membership_payments (reference, user_id, amount, method, provider, provider_reference, payer_name, payer_account)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING ${COLUMNS}`,
      [reference, userId, amount, method, provider, providerReference, payerName, payerAccount],
    );
    return rows[0];
  },

  async setProviderReference(id, providerReference) {
    const { rows } = await query(
      `UPDATE membership_payments SET provider_reference = $2 WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, providerReference],
    );
    return rows[0];
  },

  async findByReferenceForUser(reference, userId) {
    const { rows } = await query(`SELECT ${COLUMNS} FROM membership_payments WHERE reference = $1 AND user_id = $2`, [reference, userId]);
    return rows[0] ?? null;
  },

  /** The member's most recent payment (any status). */
  async latestForUser(userId) {
    const { rows } = await query(`SELECT ${COLUMNS} FROM membership_payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`, [userId]);
    return rows[0] ?? null;
  },

  async findPendingForUser(userId) {
    const { rows } = await query(
      `SELECT ${COLUMNS} FROM membership_payments WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      [userId],
    );
    return rows[0] ?? null;
  },

  /** Lock the row so two status checks can't both confirm the same payment. */
  async lockById(id, db) {
    const { rows } = await db.query(`SELECT ${COLUMNS} FROM membership_payments WHERE id = $1 FOR UPDATE`, [id]);
    return rows[0];
  },

  async settle(id, { status, failureReason = null }, db) {
    const { rows } = await db.query(
      `UPDATE membership_payments
       SET status = $2::payment_status, failure_reason = $3,
           confirmed_at = CASE WHEN $2::payment_status = 'confirmed' THEN now() ELSE NULL END
       WHERE id = $1 RETURNING ${COLUMNS}`,
      [id, status, failureReason],
    );
    return rows[0];
  },
};
