import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { metrics } from '../utils/metrics.js';

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * Assigns or propagates a safe X-Request-Id header and emits lightweight,
 * single-line completion logs without logging bodies or recursively scanning
 * safe primitive fields. Skips finish-listener overhead on public health probes.
 */
export function requestContextMiddleware(req, res, next) {
  const incomingId = req.get('x-request-id');
  const requestId =
    incomingId && SAFE_REQUEST_ID_PATTERN.test(incomingId)
      ? incomingId
      : crypto.randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  // Fast path: keep public health probes ultra-lightweight with zero finish-listener allocations
  if (req.path === '/api/health') {
    return next();
  }

  const startedAt = performance.now();

  res.on('finish', () => {
    const durationMs = performance.now() - startedAt;
    metrics.recordHttpRequest(durationMs, res.statusCode);

    if (env.isTest && res.statusCode < 500) {
      return;
    }

    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message: 'HTTP request completed.',
      meta: {
        requestId,
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        ...(res.locals?.errorCode ? { code: res.locals.errorCode } : {}),
        durationMs: Number(durationMs.toFixed(2)),
      },
    });

    if (level === 'error') {
      process.stderr.write(`${line}\n`);
    } else if (level === 'warn') {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  });

  return next();
}
