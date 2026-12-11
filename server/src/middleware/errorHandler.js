import { AppError } from '../utils/AppError.js';

export function notFound(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} not found`, code: 'NOT_FOUND' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (err.type === 'entity.parse.failed') err = new AppError(400, 'The request body is not valid JSON.');
  // Keep the status of expected client errors raised by Express itself (e.g. a missing static file).
  if (!(err instanceof AppError) && err.expose && err.status >= 400 && err.status < 500) {
    err = new AppError(err.status, err.status === 404 ? 'Not found.' : 'The request could not be processed.');
  }
  // AppErrors are written for the user (including deliberate 503s such as "SMS is unavailable");
  // anything else is unexpected, so it is logged and its details are hidden.
  const known = err instanceof AppError;
  const status = known ? err.status : 500;
  if (!known) console.error(err);
  res.status(status).json({
    message: known ? err.message : 'Something went wrong on our side. Please try again.',
    ...(known && err.code ? { code: err.code } : {}),
    ...(known && err.errors ? { errors: err.errors } : {}),
  });
}
