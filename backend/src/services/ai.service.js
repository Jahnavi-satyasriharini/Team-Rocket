import { z } from 'zod';
import { env, isLlmConfigured } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { CircuitBreaker } from '../utils/circuitBreaker.js';
import { ConcurrencyLimiter } from '../utils/concurrencyLimiter.js';
import { logger, redactSensitiveText } from '../utils/logger.js';
import { metrics } from '../utils/metrics.js';
import { aiAnalysisOutputSchema } from '../validators/analysis.schema.js';

const DEFAULT_MODELS = {
  openai: 'gpt-4o-mini',
  gemini: 'gemini-2.0-flash',
  anthropic: 'claude-3-5-sonnet-latest',
  'openai-compatible': 'gpt-4o-mini',
};

const DEFAULT_BASE_URLS = {
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  anthropic: 'https://api.anthropic.com/v1',
};

const RETRYABLE_HTTP_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export const aiCircuitBreaker = new CircuitBreaker({
  failureThreshold: env.llm.circuitFailureThreshold,
  resetTimeoutMs: env.llm.circuitResetMs,
});

export const aiConcurrencyLimiter = new ConcurrencyLimiter({
  maxConcurrent: env.llm.maxConcurrency,
  maxQueue: env.llm.maxQueue,
});

function createProviderError(
  message,
  statusCode,
  code,
  details,
  retryable = false,
  circuitFailure = retryable
) {
  const err = new AppError(message, statusCode, code, details);
  err.retryable = retryable;
  // Permanent misconfiguration/auth errors should not trip the transient-failure circuit breaker.
  err.circuitFailure = circuitFailure;
  return err;
}

function sleepWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createProviderError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED', 'Client aborted', false));
      return;
    }

    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    function onAbort() {
      clearTimeout(timer);
      reject(createProviderError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED', 'Client aborted', false));
    }

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
  });
}

export function computeBackoffMs(attempt, baseMs) {
  const exponential = baseMs * 2 ** Math.max(0, attempt - 1);
  const jitter = Math.random() * baseMs;
  return Math.min(Math.round(exponential + jitter), 8000);
}

async function fetchWithTimeout(url, options, timeoutMs, externalSignal, context = {}) {
  const controller = new AbortController();
  const provider = context.provider || 'unknown';
  const model = context.model || '(default)';
  const startedAt = performance.now();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const forwardAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw createProviderError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED', 'Client aborted', false);
    }
    externalSignal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (error?.name === 'AbortError') {
      if (timedOut) {
        metrics.recordAiTimeout();
        logger.error('LLM provider request timed out before a response was received.', {
          provider,
          model,
          timeoutMs,
          durationMs: Math.round(performance.now() - startedAt),
        });
        // Do not retry timeouts at the provider layer: each retry costs a full timeout
        // window and would push the response past the client's request timeout.
        throw createProviderError(
          'The AI analysis service timed out. Please try again.',
          503,
          'AI_UNAVAILABLE',
          `LLM request timed out after ${timeoutMs}ms`,
          false,
          true
        );
      }
      throw createProviderError(
        'Analysis request was cancelled.',
        499,
        'REQUEST_CANCELLED',
        'Client disconnected',
        false
      );
    }

    const safeMessage = redactSensitiveText(String(error?.message || 'LLM network failure')).slice(0, 300);
    logger.error('LLM provider request failed before a response was received.', {
      provider,
      model,
      errorName: error?.name || 'Error',
      message: safeMessage,
      durationMs: Math.round(performance.now() - startedAt),
    });
    throw createProviderError(
      'Unable to reach the AI analysis service. Please try again later.',
      503,
      'AI_UNAVAILABLE',
      safeMessage,
      true
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}

const MAX_UPSTREAM_ERROR_LENGTH = 300;

/**
 * Reads a failed provider response body and extracts a short, redacted,
 * human-readable upstream error message for diagnostics. Never returns raw
 * credentials/headers and never throws.
 */
export async function readProviderErrorDetails(response) {
  let raw = '';
  try {
    raw = await response.text();
  } catch {
    return '';
  }
  if (!raw) return '';

  let message = '';
  try {
    const parsed = JSON.parse(raw);
    const upstreamError = Array.isArray(parsed) ? parsed[0]?.error : parsed?.error;
    if (upstreamError && typeof upstreamError === 'object') {
      message = [upstreamError.status, upstreamError.message]
        .filter((part) => typeof part === 'string' && part.trim())
        .join(': ');
    }
  } catch {
    // Non-JSON error body; fall back to the raw text below.
  }

  if (!message) message = raw;
  const safe = redactSensitiveText(String(message)).replace(/\s+/g, ' ').trim();
  return safe.length > MAX_UPSTREAM_ERROR_LENGTH
    ? `${safe.slice(0, MAX_UPSTREAM_ERROR_LENGTH)}…`
    : safe;
}

/**
 * Parses a successful provider HTTP response as JSON. A non-JSON body (for
 * example an HTML gateway page returned with status 200) is treated as a
 * transient provider failure instead of an unhandled SyntaxError.
 */
async function parseProviderPayload(response, provider) {
  try {
    return await response.json();
  } catch {
    logger.error('LLM provider returned a non-JSON response body.', { provider });
    throw createProviderError(
      'The AI analysis provider returned an unreadable response. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      `${provider} returned a non-JSON body`,
      true
    );
  }
}

export function classifyProviderHttpFailure(provider, status, upstreamMessage = '') {
  const isRetryable = RETRYABLE_HTTP_STATUSES.has(status);
  const details = upstreamMessage
    ? `${provider} HTTP ${status}: ${upstreamMessage}`
    : `${provider} HTTP ${status}`;

  logger.error('LLM provider returned non-OK status.', {
    provider,
    upstreamStatus: status,
    upstreamMessage: upstreamMessage || '(no error message returned)',
    retryable: isRetryable,
  });

  if (status === 429) {
    return createProviderError(
      'The AI analysis provider is temporarily rate-limited. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      details,
      true
    );
  }

  if (status === 401 || status === 403) {
    return createProviderError(
      'The AI analysis provider rejected server credentials. Contact the administrator.',
      503,
      'AI_UNAVAILABLE',
      details,
      false,
      false
    );
  }

  if (status === 503) {
    return createProviderError(
      'The AI analysis provider is temporarily overloaded or unavailable. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      details,
      true
    );
  }

  if (status === 404) {
    return createProviderError(
      'The configured AI model or endpoint was not found. Check LLM_MODEL and LLM_BASE_URL in the backend configuration.',
      503,
      'AI_UNAVAILABLE',
      details,
      false,
      false
    );
  }

  if (status === 400) {
    return createProviderError(
      'The AI analysis provider rejected the request configuration. Check LLM_MODEL and the backend AI settings.',
      503,
      'AI_UNAVAILABLE',
      details,
      false,
      false
    );
  }

  return createProviderError(
    'The AI analysis service is currently unavailable. Please try again later.',
    503,
    'AI_UNAVAILABLE',
    details,
    isRetryable
  );
}

async function callOpenAiCompatible({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal }) {
  const url = `${baseUrl}/chat/completions`;
  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    },
    timeoutMs,
    signal,
    { provider: 'openai-compatible', model }
  );

  if (!response.ok) {
    const upstreamMessage = await readProviderErrorDetails(response);
    throw classifyProviderHttpFailure('openai-compatible', response.status, upstreamMessage);
  }

  const payload = await parseProviderPayload(response, 'openai-compatible');
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw createProviderError(
      'The AI analysis provider returned an empty response. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      'Empty content from OpenAI-compatible provider',
      true
    );
  }

  return content;
}

export const GEMINI_MAX_OUTPUT_TOKENS = 8192;

const GEMINI_BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
]);

function sanitizeJsonSchemaForGemini(node) {
  if (Array.isArray(node)) {
    return node.map(sanitizeJsonSchemaForGemini);
  }
  if (!node || typeof node !== 'object') {
    return node;
  }
  const sanitized = {};
  for (const [key, value] of Object.entries(node)) {
    // Gemini compiles responseJsonSchema into a constrained-decoding state
    // machine. Array length bounds (minItems/maxItems) duplicate the item
    // schema for each counted position and can exceed Gemini's state limit
    // ("too many states for serving" 400). These bounds stay enforced by
    // backend validation (aiAnalysisOutputSchema via validation.service.js).
    // minLength/maxLength are likewise stripped server-side by Gemini and
    // enforced locally, so drop them here as well.
    if (
      key === '$schema' ||
      key === 'default' ||
      key === 'maxItems' ||
      key === 'minItems' ||
      key === 'minLength' ||
      key === 'maxLength'
    ) {
      continue;
    }
    sanitized[key] = sanitizeJsonSchemaForGemini(value);
  }
  return sanitized;
}

export function buildGeminiResponseJsonSchema(schema = aiAnalysisOutputSchema) {
  return sanitizeJsonSchemaForGemini(z.toJSONSchema(schema));
}

const GEMINI_RESPONSE_JSON_SCHEMA = buildGeminiResponseJsonSchema();

export function extractGeminiResponseText(payload) {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((part) => part && !part.thought && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
    .trim();
}

export async function callGemini({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal }) {
  const encodedModel = encodeURIComponent(model);
  const url = `${baseUrl}/models/${encodedModel}:generateContent`;

  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
          responseMimeType: 'application/json',
          responseJsonSchema: GEMINI_RESPONSE_JSON_SCHEMA,
        },
      }),
    },
    timeoutMs,
    signal,
    { provider: 'gemini', model }
  );

  if (!response.ok) {
    const upstreamMessage = await readProviderErrorDetails(response);
    throw classifyProviderHttpFailure('gemini', response.status, upstreamMessage);
  }

  const payload = await parseProviderPayload(response, 'gemini');
  const candidate = payload?.candidates?.[0];
  const blockReason = payload?.promptFeedback?.blockReason;
  const finishReason = candidate?.finishReason;
  const text = extractGeminiResponseText(payload);

  if (finishReason === 'MAX_TOKENS') {
    logger.warn('Gemini response was truncated at maxOutputTokens.', {
      provider: 'gemini',
      model,
      finishReason,
      outputLimit: GEMINI_MAX_OUTPUT_TOKENS,
    });
    throw createProviderError(
      'The AI analysis response was truncated before finishing. Please try again with a shorter or more focused project request.',
      503,
      'AI_UNAVAILABLE',
      `Gemini response truncated (finishReason: MAX_TOKENS, maxOutputTokens: ${GEMINI_MAX_OUTPUT_TOKENS})`,
      false,
      false
    );
  }

  if (blockReason || GEMINI_BLOCKED_FINISH_REASONS.has(finishReason)) {
    const reasonDetail = [
      blockReason ? `blockReason: ${blockReason}` : '',
      finishReason ? `finishReason: ${finishReason}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    logger.warn('Gemini response was blocked by provider policy.', {
      provider: 'gemini',
      model,
      blockReason: blockReason || null,
      finishReason: finishReason || null,
    });
    throw createProviderError(
      'The AI analysis provider could not complete this request due to content restrictions. Please rephrase and try again.',
      503,
      'AI_UNAVAILABLE',
      `Gemini response blocked (${reasonDetail})`,
      false,
      false
    );
  }

  if (!text) {
    throw createProviderError(
      'The AI analysis provider returned an empty response. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      `Empty content from Gemini provider${finishReason ? ` (finishReason: ${finishReason})` : ''}`,
      true
    );
  }

  if (finishReason && finishReason !== 'STOP') {
    logger.warn('Gemini response finished with unexpected finishReason.', {
      provider: 'gemini',
      model,
      finishReason,
    });
  }

  return text;
}

async function callAnthropic({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal }) {
  const url = `${baseUrl}/messages`;

  const response = await fetchWithTimeout(
    url,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 4096,
        temperature: 0.1,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    },
    timeoutMs,
    signal,
    { provider: 'anthropic', model }
  );

  if (!response.ok) {
    const upstreamMessage = await readProviderErrorDetails(response);
    throw classifyProviderHttpFailure('anthropic', response.status, upstreamMessage);
  }

  const payload = await parseProviderPayload(response, 'anthropic');
  const text = payload?.content
    ?.filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();

  if (!text) {
    throw createProviderError(
      'The AI analysis provider returned an empty response. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      'Empty content from Anthropic provider',
      true
    );
  }

  return text;
}

async function invokeConfiguredProvider({ systemPrompt, userPrompt, signal, timeoutMs }) {
  const { provider, apiKey } = env.llm;
  const effectiveTimeoutMs =
    typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
      ? Math.min(timeoutMs, env.llm.timeoutMs)
      : env.llm.timeoutMs;
  const model = env.llm.model || DEFAULT_MODELS[provider];
  const baseUrl = env.llm.baseUrl || DEFAULT_BASE_URLS[provider];

  if (env.isProduction && baseUrl && !baseUrl.startsWith('https://')) {
    throw createProviderError(
      'The AI analysis provider endpoint must use HTTPS in production.',
      503,
      'AI_UNAVAILABLE',
      'Refusing non-HTTPS LLM_BASE_URL in production',
      false
    );
  }

  switch (provider) {
    case 'openai':
    case 'openai-compatible':
      if (!baseUrl) {
        throw createProviderError(
          'The AI analysis provider base URL is not configured.',
          503,
          'AI_UNAVAILABLE',
          'Missing LLM_BASE_URL for openai-compatible provider',
          false
        );
      }
      return callOpenAiCompatible({
        baseUrl,
        apiKey,
        model,
        systemPrompt,
        userPrompt,
        timeoutMs: effectiveTimeoutMs,
        signal,
      });

    case 'gemini':
      return callGemini({
        baseUrl,
        apiKey,
        model,
        systemPrompt,
        userPrompt,
        timeoutMs: effectiveTimeoutMs,
        signal,
      });

    case 'anthropic':
      return callAnthropic({
        baseUrl,
        apiKey,
        model,
        systemPrompt,
        userPrompt,
        timeoutMs: effectiveTimeoutMs,
        signal,
      });

    default:
      throw createProviderError(
        'The configured AI provider is not supported.',
        503,
        'AI_UNAVAILABLE',
        `Unsupported LLM_PROVIDER: ${provider}`,
        false
      );
  }
}

function createDeadlineExceededError() {
  metrics.recordAiTimeout();
  return createProviderError(
    'The AI analysis service timed out before completing. Please try again.',
    503,
    'AI_UNAVAILABLE',
    'Analysis deadline budget exhausted',
    false,
    false
  );
}

/**
 * Runs an AI call with circuit breaker, concurrency limiting, shared deadline
 * budget enforcement, and exponential backoff with jitter for transient provider failures.
 */
export async function executeWithProviderResilience(
  callFn,
  {
    signal,
    deadlineAt = null,
    now = Date.now,
    circuitBreaker = aiCircuitBreaker,
    limiter = aiConcurrencyLimiter,
    maxTransientRetries = env.llm.maxTransientRetries,
    backoffBaseMs = env.llm.backoffBaseMs,
  } = {}
) {
  if (!circuitBreaker.canExecute()) {
    throw createProviderError(
      'The AI analysis service is temporarily paused after repeated failures. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      'Circuit breaker open',
      false
    );
  }

  return limiter.run(async () => {
    let lastError;
    const totalAttempts = Math.max(1, maxTransientRetries + 1);

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      const remainingBeforeAttempt =
        typeof deadlineAt === 'number' && Number.isFinite(deadlineAt)
          ? deadlineAt - now()
          : Infinity;

      if (remainingBeforeAttempt <= 0) {
        throw createDeadlineExceededError();
      }

      const attemptTimeoutMs = Number.isFinite(remainingBeforeAttempt)
        ? Math.min(env.llm.timeoutMs, remainingBeforeAttempt)
        : env.llm.timeoutMs;

      metrics.recordAiAttempt();
      const startedAt = performance.now();

      try {
        const result = await callFn({ attemptTimeoutMs, remainingMs: remainingBeforeAttempt });
        metrics.recordAiProviderDuration(performance.now() - startedAt);
        circuitBreaker.recordSuccess();
        return result;
      } catch (error) {
        metrics.recordAiProviderDuration(performance.now() - startedAt);
        lastError = error;

        if (error?.code === 'REQUEST_CANCELLED') {
          throw error;
        }

        metrics.recordAiError();

        const isRetryable = Boolean(error?.retryable);
        const countsAsCircuitFailure =
          typeof error?.circuitFailure === 'boolean'
            ? error.circuitFailure
            : isRetryable || error?.statusCode >= 500;
        if (countsAsCircuitFailure) {
          circuitBreaker.recordFailure();
        }

        if (!isRetryable || attempt >= totalAttempts) {
          throw error;
        }

        const delayMs = computeBackoffMs(attempt, backoffBaseMs);
        const remainingBeforeSleep =
          typeof deadlineAt === 'number' && Number.isFinite(deadlineAt)
            ? deadlineAt - now()
            : Infinity;

        if (remainingBeforeSleep <= delayMs) {
          throw createDeadlineExceededError();
        }

        metrics.recordAiTransientRetry();
        await sleepWithAbort(delayMs, signal);
      }
    }

    throw lastError;
  }, signal);
}

/**
 * Generates a raw completion string using the configured LLM provider adapter.
 *
 * @param {{ systemPrompt: string, userPrompt: string, signal?: AbortSignal, timeoutMs?: number, deadlineAt?: number | null }} params
 * @returns {Promise<string>}
 */
export async function generateStructuredCompletion({
  systemPrompt,
  userPrompt,
  signal,
  timeoutMs,
  deadlineAt = null,
}) {
  if (!isLlmConfigured()) {
    throw createProviderError(
      'The AI analysis provider is not configured on the server. Set LLM_PROVIDER and LLM_API_KEY in backend/.env.',
      503,
      'AI_UNAVAILABLE',
      'LLM_PROVIDER or LLM_API_KEY missing',
      false
    );
  }

  const effectiveDeadline =
    typeof deadlineAt === 'number' && Number.isFinite(deadlineAt)
      ? deadlineAt
      : typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0
        ? Date.now() + timeoutMs
        : null;

  return executeWithProviderResilience(
    ({ attemptTimeoutMs }) =>
      invokeConfiguredProvider({
        systemPrompt,
        userPrompt,
        signal,
        timeoutMs: attemptTimeoutMs,
      }),
    {
      signal,
      deadlineAt: effectiveDeadline,
      maxTransientRetries: env.llm.maxTransientRetries,
    }
  );
}

export function getAiReliabilityStatus() {
  return {
    circuitBreaker: aiCircuitBreaker.getSnapshot(),
    concurrency: aiConcurrencyLimiter.getSnapshot(),
  };
}

export const SUPPORTED_LLM_PROVIDERS = Object.freeze([
  'openai',
  'gemini',
  'anthropic',
  'openai-compatible',
]);
