import { AppError } from '../utils/appError.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, _res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (res.headersSent) {
    return _next(err);
  }

  if (err instanceof AppError) {
    // Store error code on res.locals so requestContextMiddleware logs a single structured line.
    res.locals.errorCode = err.code;
    return sendError(res, err.statusCode, err.code, err.message);
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return sendError(res, 400, 'BAD_JSON', 'Request body contains invalid JSON.');
  }

  if (err?.type === 'entity.too.large') {
    return sendError(
      res,
      400,
      'PAYLOAD_TOO_LARGE',
      'Request payload exceeds the maximum allowed size.'
    );
  }

  if (err?.name === 'CastError') {
    return sendError(res, 400, 'INVALID_ID', 'Invalid resource ID format.');
  }

  if (err?.message === 'Origin not allowed by CORS') {
    return sendError(res, 403, 'CORS_FORBIDDEN', 'Origin is not permitted by CORS policy.');
  }

  logger.error('Unhandled server error.', {
    method: req.method,
    path: req.path,
    name: err?.name,
    message: err?.message,
  });

  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'An unexpected server error occurred. Please try again.'
  );
}
