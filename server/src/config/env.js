import path from 'node:path';
import { fileURLToPath } from 'node:url';

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';
const isTest = nodeEnv === 'test';

function required(name, fallback) {
  const value = process.env[name] || fallback;
  if (!value) throw new Error(`Missing required environment variable ${name}`);
  return value;
}

const jwtSecret = required('JWT_SECRET', isTest ? 'test-secret-that-is-long-enough-for-hmac-signing' : undefined);
if (jwtSecret.length < 32 || jwtSecret.startsWith('change-me')) {
  throw new Error('JWT_SECRET must be a random value of at least 32 characters');
}

const paymentProvider = process.env.PAYMENT_PROVIDER || 'sandbox';
if (isProduction && paymentProvider === 'sandbox') {
  throw new Error('The sandbox payment provider cannot be used in production');
}

/*
 * "manual": members pay to these accounts and submit the transaction ID; an administrator
 * approves the payment in Admin → Payments before the membership becomes active.
 */
const paymentAccounts = [
  process.env.PAYMENT_CBE_ACCOUNT && { method: 'cbe', label: 'Commercial Bank of Ethiopia (CBE)', number: process.env.PAYMENT_CBE_ACCOUNT.trim() },
  process.env.PAYMENT_TELEBIRR_NUMBER && { method: 'telebirr', label: 'telebirr', number: process.env.PAYMENT_TELEBIRR_NUMBER.trim() },
].filter(Boolean);
const paymentAccountName = (process.env.PAYMENT_ACCOUNT_NAME || '').trim();
if (paymentProvider === 'manual' && (!paymentAccounts.length || !paymentAccountName)) {
  throw new Error('PAYMENT_PROVIDER=manual needs PAYMENT_ACCOUNT_NAME and PAYMENT_CBE_ACCOUNT and/or PAYMENT_TELEBIRR_NUMBER');
}

function intSetting(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be a whole number between ${min} and ${max}`);
  }
  return value;
}

/*
 * Delivery providers for verification codes.
 *   SMS:   smshub (SMSHub Ethiopia) | console (development: printed to the server log) | mock (tests)
 *   Email: smtp (any SMTP server, e.g. Gmail or a transactional provider) | console | mock
 * Without an explicit choice: tests use mock; elsewhere the real provider is used once its
 * credentials are set, otherwise console in development and "none" (unavailable) in production.
 */
const DEV_ONLY_PROVIDERS = new Set(['console', 'mock']);
function deliveryProvider(name, real, configured) {
  const chosen = process.env[name] || (isTest ? 'mock' : configured ? real : isProduction ? 'none' : 'console');
  if (![real, 'none', ...DEV_ONLY_PROVIDERS].includes(chosen)) throw new Error(`${name} must be one of: ${real}, console, mock`);
  if (isProduction && DEV_ONLY_PROVIDERS.has(chosen)) throw new Error(`${name}=${chosen} cannot be used in production`);
  if (chosen === real && !configured) throw new Error(`${name}=${real} needs its credentials; see .env.example`);
  return chosen;
}

const smsConfigured = Boolean(process.env.SMS_API_KEY);
const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.EMAIL_FROM);
const smtpPort = intSetting('SMTP_PORT', 587, 1, 65535);

export const env = {
  nodeEnv,
  isProduction,
  isTest,
  port: Number(process.env.PORT ?? 4000),
  clientUrl: required('CLIENT_URL', 'http://localhost:5173'),
  databaseUrl: required(isTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  membershipFee: Number(process.env.MEMBERSHIP_FEE_ETB ?? 100),
  paymentProvider,
  paymentAccounts,
  paymentAccountName,
  otp: {
    expiryMinutes: intSetting('OTP_EXPIRY_MINUTES', 5, 1, 30),
    resendSeconds: intSetting('OTP_RESEND_SECONDS', 60, 10, 3600),
    maxAttempts: intSetting('OTP_MAX_ATTEMPTS', 5, 1, 10),
    // Codes sent per account per type, and per phone number / email address, in one hour.
    maxSendsPerHour: intSetting('OTP_MAX_SENDS_PER_HOUR', 5, 1, 50),
  },
  sms: {
    provider: deliveryProvider('SMS_PROVIDER', 'smshub', smsConfigured),
    apiUrl: process.env.SMS_API_URL || 'https://api.smshub.et/api/sms',
    apiKey: process.env.SMS_API_KEY || '',
    // SMSHub has no sender field; this name is written at the start of the message text.
    senderId: process.env.SMS_SENDER_ID || 'Online Friendship Community',
    timeoutMs: intSetting('SMS_TIMEOUT_MS', 10_000, 1000, 60_000),
  },
  email: {
    provider: deliveryProvider('EMAIL_PROVIDER', 'smtp', smtpConfigured),
    host: process.env.SMTP_HOST || '',
    port: smtpPort,
    // Port 465 uses TLS from the start; 587 and 25 upgrade with STARTTLS (required below).
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.EMAIL_FROM || '',
    fromName: process.env.EMAIL_FROM_NAME || 'Online Friendship Community',
  },
  // Fixed verification code for local development and tests only (console and mock delivery).
  devFixedOtp: isProduction ? null : process.env.DEV_FIXED_OTP || null,
  // Uploaded files are stored here (server/uploads by default).
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '../../uploads')),
};
