import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { verificationModel } from '../models/verificationModel.js';
import { userModel } from '../models/userModel.js';
import { recordAudit } from '../models/auditModel.js';
import { isSimulated, sendOtp } from './delivery/index.js';
import { AppError } from '../utils/AppError.js';
import { publicUser } from '../utils/serialize.js';

/*
 * Phone and email verification with one-time codes.
 * - Codes come from crypto.randomInt; only an HMAC (bound to type and destination) is stored.
 * - A code works once, for OTP_EXPIRY_MINUTES, with OTP_MAX_ATTEMPTS wrong tries. Only the
 *   newest code of each type works, so a resend cancels the previous one.
 * - Sending: OTP_RESEND_SECONDS between codes, OTP_MAX_SENDS_PER_HOUR per account and per
 *   destination. IP and account request limits are in middleware/rateLimit.js.
 * - A contact counts as verified only after its code is entered, never because a message was sent.
 */

export const TYPES = ['phone', 'email'];
const LABEL = { phone: 'phone number', email: 'email address' };
const field = (type) => (type === 'phone' ? { value: 'phone', verifiedAt: 'phone_verified_at' } : { value: 'email', verifiedAt: 'email_verified_at' });

const hashOtp = (type, destination, code) =>
  createHmac('sha256', env.jwtSecret).update(`otp:${type}:${destination}:${code}`).digest('hex');

const generateOtp = (type) =>
  env.devFixedOtp && isSimulated(type) ? env.devFixedOtp : String(randomInt(0, 1_000_000)).padStart(6, '0');

const secondsSince = (date) => Math.floor((Date.now() - date.getTime()) / 1000);

function sameCode(expectedHex, type, destination, code) {
  const expected = Buffer.from(expectedHex, 'hex');
  const given = Buffer.from(hashOtp(type, destination, String(code)), 'hex');
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Checks done inside the locked transaction before a new code is created. */
async function checkSendAllowed(user, type, destination, tx) {
  const owner = await userModel.findByContact({ channel: type, value: destination });
  if (owner && owner.id !== user.id) {
    throw new AppError(409, `This ${LABEL[type]} is already used by another account.`, {
      code: 'DESTINATION_TAKEN',
      errors: { [type]: `This ${LABEL[type]} is already registered.` },
    });
  }
  const f = field(type);
  if (owner && owner[f.verifiedAt]) {
    throw new AppError(409, `This ${LABEL[type]} is already verified.`, { code: 'ALREADY_VERIFIED' });
  }

  const latest = await verificationModel.latest(user.id, type, { db: tx });
  if (latest) {
    const wait = env.otp.resendSeconds - secondsSince(latest.created_at);
    if (wait > 0) throw new AppError(429, `Please wait ${wait} seconds before requesting a new code.`, { code: 'RESEND_COOLDOWN' });
  }
  const sends = await verificationModel.recentSends(user.id, type, destination, tx);
  if (sends.by_user >= env.otp.maxSendsPerHour || sends.by_destination >= env.otp.maxSendsPerHour) {
    throw new AppError(429, 'Too many codes were requested. Please try again in an hour.', { code: 'SEND_LIMIT' });
  }
}

async function createChallenge(user, type, destination, tx) {
  await userModel.lockById(user.id, tx); // one code request at a time per account
  await checkSendAllowed(user, type, destination, tx);
  const code = generateOtp(type);
  const challenge = await verificationModel.create(
    {
      userId: user.id,
      type,
      destination,
      otpHash: hashOtp(type, destination, code),
      expiresAt: new Date(Date.now() + env.otp.expiryMinutes * 60_000),
    },
    tx,
  );
  return { challenge, code };
}

/**
 * Create a code for `destination` (already normalised) and deliver it.
 * With `db` (an open transaction, used by registration) delivery happens inside it, so a
 * failed delivery undoes the whole transaction. Otherwise the code is saved first and
 * removed again if it cannot be delivered.
 */
export async function sendCode(user, type, destination, { db, ip } = {}) {
  if (db) {
    const { code } = await createChallenge(user, type, destination, db);
    await sendOtp({ type, destination, code });
    return;
  }
  const { challenge, code } = await withTransaction((tx) => createChallenge(user, type, destination, tx));
  try {
    await sendOtp({ type, destination, code });
  } catch (err) {
    await verificationModel.remove(challenge.id);
    throw err;
  }
  await recordAudit({ actorId: user.id, action: `verification.${type}_code_sent`, resourceType: 'user', resourceId: user.id, ip });
}

/** Send a new code to the destination of the pending challenge. */
export async function resendCode(user, type, { ip } = {}) {
  const latest = await verificationModel.latest(user.id, type);
  if (!latest) {
    throw new AppError(400, `Enter your ${LABEL[type]} and send a code first.`, { code: 'NO_PENDING_CODE' });
  }
  await sendCode(user, type, latest.destination, { ip });
}

/** Check a code. Wrong guesses are counted even though the request fails. */
export async function verifyCode(user, type, code, { ip } = {}) {
  const outcome = await withTransaction(async (tx) => {
    const ch = await verificationModel.latest(user.id, type, { db: tx, lock: true });
    if (!ch) return { error: new AppError(400, `Send a code to your ${LABEL[type]} first.`, { code: 'NO_PENDING_CODE' }) };
    if (ch.verified_at) return { error: new AppError(409, 'This code has already been used.', { code: 'ALREADY_VERIFIED' }) };
    if (ch.expires_at <= new Date()) {
      return { error: new AppError(400, 'This code has expired. Request a new one to continue.', { code: 'CODE_EXPIRED' }) };
    }
    if (ch.attempts >= env.otp.maxAttempts) {
      return { error: new AppError(429, 'Too many incorrect attempts. Request a new code.', { code: 'TOO_MANY_ATTEMPTS' }) };
    }
    if (!sameCode(ch.otp_hash, type, ch.destination, code)) {
      const left = env.otp.maxAttempts - (await verificationModel.addAttempt(ch.id, tx));
      const message = left > 0
        ? `That code is incorrect. ${left} ${left === 1 ? 'attempt' : 'attempts'} left.`
        : 'That code is incorrect and no attempts are left. Request a new code.';
      return { error: new AppError(400, message, { code: 'CODE_INCORRECT' }) };
    }

    // The destination may have been taken by another account since the code was sent.
    const owner = await userModel.findByContact({ channel: type, value: ch.destination });
    if (owner && owner.id !== user.id) {
      return { error: new AppError(409, `This ${LABEL[type]} is already used by another account.`, { code: 'DESTINATION_TAKEN' }) };
    }
    await verificationModel.markVerified(ch.id, tx);
    let row = await userModel.setVerifiedContact(user.id, type, ch.destination, tx);
    await recordAudit({ actorId: user.id, action: `account.${type}_verified`, resourceType: 'user', resourceId: user.id, ip }, tx);
    // Verifying a contact completes the first sign-up step.
    if (row.status === 'unverified') {
      row = await userModel.markVerified(user.id, tx);
      await recordAudit({ actorId: user.id, action: 'account.contact_verified', resourceType: 'user', resourceId: user.id, ip }, tx);
    }
    return { user: row };
  });
  if (outcome.error) throw outcome.error;
  return outcome.user;
}

/** Verified state of each contact, plus the pending code (if any) for the UI's timers. */
export async function verificationStatus(user) {
  const result = { settings: { expiryMinutes: env.otp.expiryMinutes, resendSeconds: env.otp.resendSeconds, maxAttempts: env.otp.maxAttempts } };
  for (const type of TYPES) {
    const f = field(type);
    const latest = await verificationModel.latest(user.id, type);
    const pending = latest && !latest.verified_at
      ? {
          destination: latest.destination,
          expiresAt: latest.expires_at,
          expired: latest.expires_at <= new Date(),
          attemptsLeft: Math.max(env.otp.maxAttempts - latest.attempts, 0),
          resendAvailableAt: new Date(latest.created_at.getTime() + env.otp.resendSeconds * 1000),
        }
      : null;
    result[type] = { value: user[f.value], verified: Boolean(user[f.verifiedAt]), verifiedAt: user[f.verifiedAt], pending };
  }
  return result;
}

// --- Registration step (existing /auth/verify endpoints) ---------------------------------
// At sign-up the code goes to the contact the account was registered with.

const registrationContact = (user) => (user.email ? { type: 'email', value: user.email } : { type: 'phone', value: user.phone });

function assertUnverified(user) {
  if (user.status !== 'unverified') throw new AppError(409, 'Your contact is already verified.');
}

export async function issueRegistrationCode(user, db) {
  const { type, value } = registrationContact(user);
  await sendCode(user, type, value, { db });
}

export async function resendRegistrationCode(user, ip) {
  assertUnverified(user);
  await resendCode(user, registrationContact(user).type, { ip });
}

export async function verifyRegistrationCode(user, code, ip) {
  assertUnverified(user);
  return publicUser(await verifyCode(user, registrationContact(user).type, code, { ip }));
}
