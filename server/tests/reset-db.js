/**
 * Empties the TEST database before the end-to-end tests start.
 * Refuses to run unless NODE_ENV=test, in which case env.js points at TEST_DATABASE_URL.
 */
import { env } from '../src/config/env.js';
import { pool } from '../src/config/db.js';

if (!env.isTest) {
  console.error('reset-db only runs with NODE_ENV=test');
  process.exit(1);
}
await pool.query('TRUNCATE users, verifications, membership_payments, profiles, posts, post_media, reactions, comments, audit_logs RESTART IDENTITY CASCADE');
await pool.end();
console.log('test database emptied');
