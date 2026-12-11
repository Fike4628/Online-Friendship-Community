import { query } from '../config/db.js';

/** Append an entry to the audit log. The table rejects updates and deletes. */
export async function recordAudit({ actorId = null, action, resourceType, resourceId = null, result = 'success', details = {}, ip = null }, db = { query }) {
  await db.query(
    `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, result, details, ip_address)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [actorId, action, resourceType, resourceId, result, details, ip],
  );
}
