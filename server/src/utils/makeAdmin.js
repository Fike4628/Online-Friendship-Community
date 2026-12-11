import { fileURLToPath } from 'node:url';
import { pool } from '../config/db.js';
import { recordAudit } from '../models/auditModel.js';

/**
 * Give an existing account the administrator (or moderator) role from the server console:
 *   npm run make-admin -- <username or email> [admin|moderator|member]
 * The first administrator can only be created this way; later ones from the admin dashboard.
 * The account keeps its own password; nothing is printed except the result.
 */
export async function makeAdmin(login, role = 'admin') {
  if (!['admin', 'moderator', 'member'].includes(role)) throw new Error('Role must be admin, moderator or member.');
  const { rows } = await pool.query(
    `UPDATE users SET role = $2::user_role, token_version = token_version + 1
     WHERE (lower(username) = lower($1) OR lower(email) = lower($1)) AND status <> 'suspended'
     RETURNING id, username`,
    [login, role],
  );
  if (!rows[0]) throw new Error('No account (that is not suspended) has this username or email.');
  await recordAudit({ action: 'user.role_changed', resourceType: 'user', resourceId: rows[0].id, details: { role, via: 'console' } });
  return rows[0];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [login, role = 'admin'] = process.argv.slice(2);
  if (!login) {
    console.error('Usage: npm run make-admin -- <username or email> [admin|moderator|member]');
    process.exitCode = 1;
  } else {
    makeAdmin(login, role)
      .then((u) => console.log(`@${u.username} is now ${role}. They need to sign in again.`))
      .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
      })
      .finally(() => pool.end());
  }
}
