import { verifyToken } from '../services/tokenService.js';
import { userModel } from '../models/userModel.js';
import { AppError } from '../utils/AppError.js';

/** Requires a valid bearer token and loads the current account (status can change at any time). */
export async function requireAuth(req, res, next) {
  const header = req.get('authorization') ?? '';
  const payload = header.startsWith('Bearer ') ? verifyToken(header.slice(7)) : null;
  if (!payload) throw new AppError(401, 'Your session has expired. Please sign in again.', { code: 'UNAUTHENTICATED' });
  const user = await userModel.findById(payload.sub);
  // Tokens issued before a password change or "sign out everywhere" carry an older version.
  if (!user || (payload.ver ?? 0) !== user.token_version) {
    throw new AppError(401, 'Your session has expired. Please sign in again.', { code: 'UNAUTHENTICATED' });
  }
  if (user.status === 'suspended') throw new AppError(403, 'This account is suspended. Contact support for help.', { code: 'ACCOUNT_SUSPENDED' });
  req.user = user;
  next();
}

/** Only lets accounts with one of the given roles through (checked on every request). */
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw new AppError(403, 'You do not have permission to do this.', { code: 'FORBIDDEN' });
  }
  next();
};

/** Only lets accounts in one of the given statuses through. */
export const requireStatus = (...statuses) => (req, res, next) => {
  if (!statuses.includes(req.user.status)) {
    throw new AppError(403, 'This action is not available for your account right now.', { code: 'WRONG_ACCOUNT_STATUS' });
  }
  next();
};

/** Loads the account when a valid token is sent, but lets anonymous requests through. */
export async function optionalAuth(req, res, next) {
  if (!req.get('authorization')) return next();
  return requireAuth(req, res, next);
}
