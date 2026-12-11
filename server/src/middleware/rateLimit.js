import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

const limiter = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.isTest,
    message: { message, code: 'RATE_LIMITED' },
  });

export const loginLimiter = limiter(15, 10, 'Too many sign-in attempts. Please wait a few minutes and try again.');
export const registerLimiter = limiter(60, 10, 'Too many sign-ups from this network. Please try again later.');
export const verifyLimiter = limiter(15, 20, 'Too many verification attempts. Please wait a few minutes.');

// Per-member limits for writing content (applied after requireAuth).
const perMember = (windowMinutes, limit, message) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    keyGenerator: (req) => req.user.id,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => env.isTest,
    message: { message, code: 'RATE_LIMITED' },
  });

export const postLimiter = perMember(10, 20, "You're posting very quickly. Please wait a few minutes.");
export const commentLimiter = perMember(10, 60, "You're commenting very quickly. Please wait a few minutes.");

// Verification codes: by network (before sign-in is checked) and by account (after requireAuth).
// The service also enforces a cooldown and an hourly cap per account and per phone/email.
export const otpSendIpLimiter = limiter(15, 10, 'Too many verification codes were requested from this network. Please wait a few minutes.');
export const otpSendAccountLimiter = perMember(60, 10, 'Too many verification codes were requested. Please try again later.');
export const otpVerifyIpLimiter = limiter(15, 30, 'Too many verification attempts from this network. Please wait a few minutes.');
export const otpVerifyAccountLimiter = perMember(15, 15, 'Too many verification attempts. Please wait a few minutes.');

// Community features (per member).
export const messageLimiter = perMember(1, 30, "You're sending messages very quickly. Please slow down.");
export const friendRequestLimiter = perMember(60, 50, 'Too many friend requests. Please try again later.');
export const reportLimiter = perMember(60, 20, 'Too many reports. Please try again later.');
export const createLimiter = perMember(60, 10, "You're creating groups or events very quickly. Please wait a while.");
export const photoLimiter = perMember(60, 20, "You're changing your photo very quickly. Please wait a while.");
export const searchLimiter = perMember(1, 30, 'Too many searches. Please wait a moment.');
// Contact form: per network, also for visitors who are not signed in.
export const ticketLimiter = limiter(60, 5, 'Too many support requests from this network. Please try again later.');
