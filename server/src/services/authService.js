import bcrypt from 'bcryptjs';
import { userModel } from '../models/userModel.js';
import { withTransaction } from '../config/db.js';
import { recordAudit } from '../models/auditModel.js';
import { issueRegistrationCode } from './verificationService.js';
import { signToken } from './tokenService.js';
import { AppError } from '../utils/AppError.js';
import { publicUser } from '../utils/serialize.js';

const BCRYPT_ROUNDS = 12;
// Compared against when no account matches, so a missing account takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

export const RESERVED_USERNAMES = new Set(['admin', 'administrator', 'moderator', 'support', 'help', 'root', 'system', 'api', 'app', 'settings']);

export async function isUsernameAvailable(username) {
  if (RESERVED_USERNAMES.has(username.toLowerCase())) return false;
  return !(await userModel.usernameExists(username));
}

export async function register({ fullName, username, contact, password }, ip) {
  const errors = {};
  if (!(await isUsernameAvailable(username))) errors.username = 'This username is already taken.';
  if (await userModel.findByContact(contact)) errors.contact = 'An account with this contact already exists.';
  if (Object.keys(errors).length) throw new AppError(409, 'Please fix the highlighted fields.', { errors });

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  let user;
  try {
    user = await withTransaction(async (tx) => {
      const created = await userModel.create({ fullName, username, contact, passwordHash }, tx);
      await recordAudit({ actorId: created.id, action: 'account.registered', resourceType: 'user', resourceId: created.id, ip }, tx);
      await issueRegistrationCode(created, tx);
      return created;
    });
  } catch (err) {
    // Two sign-ups raced for the same username or contact.
    if (err.code === '23505') throw new AppError(409, 'Please fix the highlighted fields.', { errors: { username: 'This username or contact is already registered.' } });
    throw err;
  }
  return { token: signToken(user), user: publicUser(user) };
}

export async function login({ contact, password }) {
  const user = contact ? await userModel.findByContact(contact) : null;
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'Incorrect email/phone or password.', { code: 'INVALID_CREDENTIALS' });
  if (user.status === 'suspended') throw new AppError(403, 'This account is suspended. Contact support for help.', { code: 'ACCOUNT_SUSPENDED' });
  await userModel.touchLogin(user.id);
  return { token: signToken(user), user: publicUser(user) };
}
