import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { createSmshubProvider } from './smshubProvider.js';
import { createSmtpProvider } from './smtpProvider.js';
import { otpEmail, otpSms, supportReplyEmail } from './templates.js';

/*
 * Sends verification codes by SMS or email through the provider chosen in env.js.
 *   console: development only. The code is printed to the server log.
 *   mock:    tests. Messages are kept in `outbox`; `failNext` makes the next send fail.
 *   none:    production without credentials. Sending is refused (503).
 */
export const outbox = [];
export const failNext = { sms: null, email: null };

const consoleProvider = (channel) => ({
  name: 'console',
  async send(message) {
    console.log(`[dev] ${channel} to ${message.to}:\n${message.text}`);
    return { messageId: null };
  },
});

const mockProvider = (channel) => ({
  name: 'mock',
  async send(message) {
    if (failNext[channel]) {
      const err = failNext[channel];
      failNext[channel] = null;
      throw err;
    }
    outbox.push({ channel, ...message });
    return { messageId: `mock-${outbox.length}` };
  },
});

const unavailableProvider = (channel) => ({
  name: 'none',
  async send() {
    throw new AppError(503, `${channel === 'sms' ? 'SMS' : 'Email'} verification is temporarily unavailable. Please try again later.`, {
      code: 'DELIVERY_UNAVAILABLE',
    });
  },
});

function build(channel, provider) {
  if (provider === 'smshub') return createSmshubProvider(env.sms);
  if (provider === 'smtp') return createSmtpProvider(env.email);
  if (provider === 'console') return consoleProvider(channel);
  if (provider === 'mock') return mockProvider(channel);
  return unavailableProvider(channel);
}

const providers = { sms: build('sms', env.sms.provider), email: build('email', env.email.provider) };

if (env.isProduction) {
  for (const [channel, p] of Object.entries(providers)) {
    if (p.name === 'none') console.warn(`[startup] ${channel} verification is not configured; sending ${channel} codes will fail until it is.`);
  }
}

/** True when codes are not really delivered (development and tests), so a fixed code may be used. */
export const isSimulated = (type) => ['console', 'mock'].includes(providers[type === 'phone' ? 'sms' : 'email'].name);

/** Deliver a verification code. Throws an AppError the user can act on if delivery fails. */
export async function sendOtp({ type, destination, code }) {
  const minutes = env.otp.expiryMinutes;
  if (type === 'phone') {
    return providers.sms.send({ to: destination, text: otpSms({ code, minutes, senderId: env.sms.senderId }) });
  }
  return providers.email.send({ to: destination, ...otpEmail({ code, minutes }) });
}

/**
 * Email a support reply when the request left an email address. Returns how the reply was
 * delivered: 'email', or 'in_app' when there is no email address or email is not set up.
 */
export async function sendSupportReply({ contact, name, subject, reply, original }) {
  if (!contact.includes('@') || providers.email.name === 'none') return 'in_app';
  await providers.email.send({ to: contact, ...supportReplyEmail({ name, subject, reply, original }) });
  return 'email';
}
