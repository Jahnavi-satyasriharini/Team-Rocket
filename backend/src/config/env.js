import dotenv from 'dotenv';

dotenv.config();

function parsePositiveInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function parseNonNegativeInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseOrigins(rawOrigins, isProduction) {
  const defaults = ['http://localhost:5173', 'http://127.0.0.1:5173'];
  if (!rawOrigins || typeof rawOrigins !== 'string' || !rawOrigins.trim()) {
    return isProduction ? [] : defaults;
  }

  return rawOrigins
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => Boolean(origin) && !(isProduction && origin === '*'));
}

function parseTrustProxy(rawValue, isProduction) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return isProduction ? 1 : false;
  }
  const normalized = String(rawValue).trim().toLowerCase();
  if (normalized === 'false' || normalized === '0') return false;
  if (normalized === 'true') return true;
  const numeric = Number.parseInt(normalized, 10);
  return Number.isFinite(numeric) && numeric >= 0 ? numeric : isProduction ? 1 : false;
}

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const isProduction = nodeEnv === 'production';

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: parsePositiveInt(process.env.PORT, 5000),
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, isProduction),
  metricsApiKey: (process.env.METRICS_API_KEY || '').trim(),
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  mongo: Object.freeze({
    maxPoolSize: parsePositiveInt(process.env.MONGO_MAX_POOL_SIZE, 10),
    minPoolSize: parseNonNegativeInt(process.env.MONGO_MIN_POOL_SIZE, 1),
    maxIdleTimeMS: parsePositiveInt(process.env.MONGO_MAX_IDLE_MS, 30000),
    queryTimeoutMs: parsePositiveInt(process.env.MONGO_QUERY_TIMEOUT_MS, 5000),
  }),
  frontendUrlConfigured: Boolean(process.env.FRONTEND_URL && process.env.FRONTEND_URL.trim()),
  frontendUrls: parseOrigins(process.env.FRONTEND_URL, isProduction),
  llm: Object.freeze({
    provider: (process.env.LLM_PROVIDER || '').trim().toLowerCase(),
    apiKey: (process.env.LLM_API_KEY || '').trim(),
    model: (process.env.LLM_MODEL || '').trim(),
    baseUrl: (process.env.LLM_BASE_URL || '').trim().replace(/\/+$/, ''),
    // Full BriefReady analyses generate a multi-array JSON document (often 700+
    // output tokens) and can legitimately take 20-60s on Gemini's free tier.
    timeoutMs: parsePositiveInt(process.env.LLM_TIMEOUT_MS, 60000),
    // Shared overall deadline across all validation and transient retries for one analysis.
    // Defaults below the server requestTimeout cap (120s) and frontend timeout (150s).
    totalBudgetMs: Math.min(parsePositiveInt(process.env.LLM_TOTAL_BUDGET_MS, 110000), 115000),
    maxRetries: Math.min(parseNonNegativeInt(process.env.LLM_MAX_RETRIES, 2), 3),
    // Retries for retryable provider responses (408/429/5xx, e.g. Gemini 503 overload).
    // Kept separate from validation retries above so permanent 4xx errors are never retried.
    maxTransientRetries: Math.min(parseNonNegativeInt(process.env.LLM_PROVIDER_MAX_RETRIES, 2), 3),
    backoffBaseMs: parsePositiveInt(process.env.LLM_BACKOFF_BASE_MS, 400),
    maxConcurrency: parsePositiveInt(process.env.LLM_MAX_CONCURRENCY, 5),
    maxQueue: parseNonNegativeInt(process.env.LLM_MAX_QUEUE, 10),
    circuitFailureThreshold: parsePositiveInt(process.env.LLM_CIRCUIT_FAILURE_THRESHOLD, 5),
    circuitResetMs: parsePositiveInt(process.env.LLM_CIRCUIT_RESET_MS, 30000),
  }),
  rateLimit: Object.freeze({
    windowMs: parsePositiveInt(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    maxRequests: parsePositiveInt(process.env.RATE_LIMIT_MAX_REQUESTS, 100),
    analyzeMaxRequests: parsePositiveInt(process.env.ANALYZE_RATE_LIMIT_MAX_REQUESTS, 20),
  }),
  limits: Object.freeze({
    titleMaxLength: 120,
    requirementsMaxLength: 20000,
    maxArrayItems: 100,
    requestBodyLimit: '256kb',
    finalBriefMaxLength: 50000,
  }),
});

export function isLlmConfigured() {
  if (!env.llm.provider || !env.llm.apiKey) {
    return false;
  }
  if (env.llm.provider === 'openai-compatible' && !env.llm.baseUrl) {
    return false;
  }
  return true;
}

export function isMongoConfigured() {
  return Boolean(env.mongodbUri);
}
