import crypto from 'node:crypto';
import fs from 'node:fs';
import { getDatabaseStatus, isDatabaseConnected } from '../config/database.js';
import { env, isLlmConfigured } from '../config/env.js';
import {
  getAiReliabilityStatus,
  SUPPORTED_LLM_PROVIDERS,
} from '../services/ai.service.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';
import { metrics } from '../utils/metrics.js';

// Read package version once at startup (no per-request disk I/O).
let SERVICE_VERSION = '1.0.0';
try {
  const pkgUrl = new URL('../../package.json', import.meta.url);
  const pkg = JSON.parse(fs.readFileSync(pkgUrl, 'utf8'));
  if (pkg?.version) SERVICE_VERSION = String(pkg.version);
} catch {
  SERVICE_VERSION = '1.0.0';
}

function timingSafeEquals(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Ultra-lightweight public health endpoint.
 * Intentionally exposes minimal status without leaking internal pool sizes,
 * provider names, circuit breaker internals, or traffic metrics.
 */
export function healthCheckController(_req, res) {
  return sendSuccess(res, {
    status: 'ok',
    service: 'briefready-backend',
    version: SERVICE_VERSION,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      connected: isDatabaseConnected(),
    },
    ai: {
      configured: isLlmConfigured(),
    },
  });
}

/**
 * Protected internal observability endpoint.
 * Disabled (404) unless METRICS_API_KEY is explicitly configured on the server.
 */
export function healthDetailsController(req, res) {
  if (!env.metricsApiKey) {
    return sendError(res, 404, 'NOT_FOUND', 'Route not found: GET /api/health/details');
  }

  const headerKey = req.get('x-metrics-key') || '';
  const authHeader = req.get('authorization') || '';
  const bearerKey = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const candidate = headerKey || bearerKey;

  if (!timingSafeEquals(candidate, env.metricsApiKey)) {
    return sendError(res, 401, 'UNAUTHORIZED', 'Invalid or missing metrics authorization key.');
  }

  const db = getDatabaseStatus();
  const reliability = getAiReliabilityStatus();

  return sendSuccess(res, {
    status: 'ok',
    service: 'briefready-backend',
    version: SERVICE_VERSION,
    environment: env.nodeEnv,
    uptimeSeconds: Number(process.uptime().toFixed(1)),
    timestamp: new Date().toISOString(),
    database: db,
    ai: {
      configured: isLlmConfigured(),
      provider: env.llm.provider || null,
      model: env.llm.model || null,
      supportedProviders: SUPPORTED_LLM_PROVIDERS,
      circuitBreaker: reliability.circuitBreaker,
      concurrency: reliability.concurrency,
    },
    metrics: metrics.getSnapshot(),
  });
}
