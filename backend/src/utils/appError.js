export class AppError extends Error {
  /**
   * @param {string} message - Safe user-facing error message
   * @param {number} statusCode - HTTP status code
   * @param {string} code - Stable machine-readable error code
   * @param {unknown} [details] - Internal-only diagnostic details (never sent to client in production)
   */
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}
