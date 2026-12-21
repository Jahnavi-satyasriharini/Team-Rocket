import { AppError } from '../utils/appError.js';

/**
 * Validates req.body, req.params, or req.query against a Zod schema.
 */
export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const firstIssue = result.error.issues[0];
      const message = firstIssue?.message || 'Invalid request input.';
      const code =
        source === 'params' && firstIssue?.path?.includes('id')
          ? 'INVALID_ID'
          : 'VALIDATION_ERROR';
      return next(new AppError(message, 400, code, result.error.issues));
    }

    req[source] = result.data;
    return next();
  };
}
