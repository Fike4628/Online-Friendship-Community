import { AppError } from '../utils/AppError.js';

/** Validate req[source] with a zod schema and replace it with the parsed value. */
export const validate = (schema, source = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[source] ?? {});
  if (!result.success) {
    const errors = {};
    for (const issue of result.error.issues) {
      const key = issue.path[0] ?? 'form';
      errors[key] ??= issue.message;
    }
    throw new AppError(422, 'Please fix the highlighted fields.', { code: 'VALIDATION_FAILED', errors });
  }
  // Express 5 makes req.query a getter, so parsed values go on req.valid.
  req.valid = { ...req.valid, [source]: result.data };
  next();
};
