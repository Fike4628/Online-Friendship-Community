import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../config/db.js';
import { userModel } from '../models/userModel.js';
import { recordAudit } from '../models/auditModel.js';
import { RESERVED_USERNAMES } from './authService.js';
import { signToken } from './tokenService.js';
import { AppError } from '../utils/AppError.js';
import { publicUser } from '../utils/serialize.js';

const DEFAULTS = {
  friend_requests_from: 'everyone',
  messages_from: 'friends',
  notify_friend_requests: true,
  notify_reactions: true,
  notify_comments: true,
  notify_groups: true,
  notify_events: true,
};

// API name → column
const PRIVACY = { friendRequestsFrom: 'friend_requests_from', messagesFrom: 'messages_from' };
const NOTIFY = {
  friendRequests: 'notify_friend_requests',
  reactions: 'notify_reactions',
  comments: 'notify_comments',
  groups: 'notify_groups',
  events: 'notify_events',
};

export async function getSettings(user) {
  const { rows } = await query(
    `SELECT s.*, p.visibility FROM users u LEFT JOIN user_settings s ON s.user_id = u.id LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = $1`,
    [user.id],
  );
  const s = { ...DEFAULTS, ...Object.fromEntries(Object.entries(rows[0] ?? {}).filter(([, v]) => v !== null)) };
  return {
    account: publicUser(user),
    privacy: { profileVisibility: s.visibility ?? 'friends', friendRequestsFrom: s.friend_requests_from, messagesFrom: s.messages_from },
    notifications: Object.fromEntries(Object.entries(NOTIFY).map(([k, col]) => [k, s[col]])),
  };
}

async function upsertSettings(userId, columns, db) {
  const entries = Object.entries(columns);
  if (!entries.length) return;
  const names = entries.map(([c]) => c);
  await db.query(
    `INSERT INTO user_settings (user_id, ${names.join(', ')}) VALUES ($1, ${names.map((_, i) => `$${i + 2}`).join(', ')})
     ON CONFLICT (user_id) DO UPDATE SET ${names.map((c) => `${c} = EXCLUDED.${c}`).join(', ')}`,
    [userId, ...entries.map(([, v]) => v)],
  );
}

export async function updatePrivacy(user, changes, ip) {
  await withTransaction(async (tx) => {
    const columns = Object.fromEntries(Object.entries(PRIVACY).filter(([k]) => changes[k] !== undefined).map(([k, col]) => [col, changes[k]]));
    await upsertSettings(user.id, columns, tx);
    if (changes.profileVisibility) {
      await tx.query(
        `INSERT INTO profiles (user_id, visibility) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET visibility = EXCLUDED.visibility, updated_at = now()`,
        [user.id, changes.profileVisibility],
      );
    }
    await recordAudit({ actorId: user.id, action: 'settings.privacy_updated', resourceType: 'user', resourceId: user.id, details: changes, ip }, tx);
  });
  return getSettings(user);
}

export async function updateNotifications(user, changes) {
  const columns = Object.fromEntries(Object.entries(NOTIFY).filter(([k]) => changes[k] !== undefined).map(([k, col]) => [col, changes[k]]));
  await upsertSettings(user.id, columns, { query });
  return getSettings(user);
}

export async function updateAccount(user, { fullName, username }, ip) {
  if (username && username.toLowerCase() !== user.username.toLowerCase()) {
    if (RESERVED_USERNAMES.has(username.toLowerCase()) || (await userModel.usernameExists(username))) {
      throw new AppError(409, 'This username is already taken.', { code: 'USERNAME_TAKEN', errors: { username: 'This username is already taken.' } });
    }
  }
  try {
    await query('UPDATE users SET full_name = COALESCE($2, full_name), username = COALESCE($3, username) WHERE id = $1', [user.id, fullName ?? null, username ?? null]);
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'This username is already taken.', { code: 'USERNAME_TAKEN', errors: { username: 'This username is already taken.' } });
    throw err;
  }
  await recordAudit({ actorId: user.id, action: 'account.updated', resourceType: 'user', resourceId: user.id, details: { fullName: Boolean(fullName), username: Boolean(username) }, ip });
  return { user: publicUser(await userModel.findById(user.id)) };
}

/** Ends every session by increasing token_version; returns a fresh token for this device. */
async function bumpTokenVersion(userId, db) {
  const { rows } = await db.query('UPDATE users SET token_version = token_version + 1 WHERE id = $1 RETURNING id, role, token_version', [userId]);
  return signToken(rows[0]);
}

export async function changePassword(user, { currentPassword, newPassword }, ip) {
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new AppError(400, 'Your current password is incorrect.', { code: 'WRONG_PASSWORD', errors: { currentPassword: 'Incorrect password.' } });
  }
  if (await bcrypt.compare(newPassword, user.password_hash)) {
    throw new AppError(422, 'Choose a password you have not used for this account.', { code: 'SAME_PASSWORD', errors: { newPassword: 'Same as the current password.' } });
  }
  const hash = await bcrypt.hash(newPassword, 12);
  const token = await withTransaction(async (tx) => {
    await tx.query('UPDATE users SET password_hash = $2 WHERE id = $1', [user.id, hash]);
    await recordAudit({ actorId: user.id, action: 'account.password_changed', resourceType: 'user', resourceId: user.id, ip }, tx);
    return bumpTokenVersion(user.id, tx);
  });
  return { token };
}

export async function signOutEverywhere(user, ip) {
  const token = await withTransaction(async (tx) => {
    await recordAudit({ actorId: user.id, action: 'account.signed_out_everywhere', resourceType: 'user', resourceId: user.id, ip }, tx);
    return bumpTokenVersion(user.id, tx);
  });
  return { token };
}
