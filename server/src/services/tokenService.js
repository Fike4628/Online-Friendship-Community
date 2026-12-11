import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

const OPTIONS = { algorithm: 'HS256', issuer: 'ofc-api', audience: 'ofc-client' };

// `ver` is the account's token_version: increasing it signs out every existing session.
export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role, ver: user.token_version ?? 0 }, env.jwtSecret, { ...OPTIONS, expiresIn: env.jwtExpiresIn });

/** Returns the payload, or null when the token is missing, malformed or expired. */
export function verifyToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret, { ...OPTIONS, algorithms: ['HS256'] });
  } catch {
    return null;
  }
}
