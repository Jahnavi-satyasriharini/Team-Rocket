import { env, isLlmConfigured } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { CircuitBreaker } from '../utils/circuitBreaker.js';
import { ConcurrencyLimiter } from '../utils/concurrencyLimiter.js';
import { logger } from '../utils/logger.js';
import { metrics } from '../utils/metrics.js';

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

function createProviderError(message, statusCode, code, details, retryable = false) {
  const err = new AppError(message, statusCode, code, details);
  err.retryable = retryable;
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

function computeBackoffMs(attempt, baseMs) {
  const exponential = baseMs * 2 ** Math.max(0, attempt - 1);
  const jitter = Math.random() * baseMs;
  return Math.min(Math.round(exponential + jitter), 8000);
}

async function fetchWithTimeout(url, options, timeoutMs, externalSignal) {
  const controller = new AbortController();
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
        throw createProviderError(
          'The AI analysis service timed out. Please try again.',
          503,
          'AI_UNAVAILABLE',
          'LLM request timed out',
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

    throw createProviderError(
      'Unable to reach the AI analysis service. Please try again later.',
      503,
      'AI_UNAVAILABLE',
      error?.message || 'LLM network failure',
      true
    );
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', forwardAbort);
    }
  }
}

function classifyProviderHttpFailure(provider, status) {
  const isRetryable = RETRYABLE_HTTP_STATUSES.has(status);
  logger.error('LLM provider returned non-OK status.', {
    provider,
    status,
    retryable: isRetryable,
  });

  if (status === 429) {
    return createProviderError(
      'The AI analysis provider is temporarily rate-limited. Please try again shortly.',
      503,
      'AI_UNAVAILABLE',
      `${provider} HTTP 429`,
      true
    );
  }

  if (status === 401 || status === 403) {
    return createProviderError(
      'The AI analysis provider rejected server credentials. Contact the administrator.',
      503,
      'AI_UNAVAILABLE',
      `${provider} HTTP ${status}`,
      false
    );
  }

  return createProviderError(
    'The AI analysis service is currently unavailable. Please try again later.',
    503,
    'AI_UNAVAILABLE',
    `${provider} HTTP ${status}`,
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
    signal
  );

  if (!response.ok) {
    throw classifyProviderHttpFailure('openai-compatible', response.status);
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw createProviderError(
      'Unable to analyse the project request. Please try again.',
      500,
      'ANALYSIS_FAILED',
      'Empty content from OpenAI-compatible provider',
      false
    );
  }

  return content;
}

async function callGemini({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal }) {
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
          responseMimeType: 'application/json',
        },
      }),
    },
    timeoutMs,
    signal
  );

  if (!response.ok) {
    throw classifyProviderHttpFailure('gemini', response.status);
  }

  const payload = await response.json();
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part?.text || '')
    .join('')
    .trim();

  if (!text) {
    throw createProviderError(
      'Unable to analyse the project request. Please try again.',
      500,
      'ANALYSIS_FAILED',
      'Empty content from Gemini provider',
      false
    );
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
    signal
  );

  if (!response.ok) {
    throw classifyProviderHttpFailure('anthropic', response.status);
  }

  const payload = await response.json();
  const text = payload?.content
    ?.filter((block) => block?.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();

  if (!text) {
    throw createProviderError(
      'Unable to analyse the project request. Please try again.',
      500,
      'ANALYSIS_FAILED',
      'Empty content from Anthropic provider',
      false
    );
  }

  return text;
}

async function invokeConfiguredProvider({ systemPrompt, userPrompt, signal }) {
  const { provider, apiKey, timeoutMs } = env.llm;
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
      return callOpenAiCompatible({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal });

    case 'gemini':
      return callGemini({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal });

    case 'anthropic':
      return callAnthropic({ baseUrl, apiKey, model, systemPrompt, userPrompt, timeoutMs, signal });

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

/**
 * Runs an AI call with circuit breaker, concurrency limiting, and exponential
 * backoff with jitter for transient provider failures.
 */
export async function executeWithProviderResilience(
  callFn,
  {
    signal,
    circuitBreaker = aiCircuitBreaker,
    limiter = aiConcurrencyLimiter,
    maxTransientRetries = 1,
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
      metrics.recordAiAttempt();
      const startedAt = performance.now();

      try {
        const result = await callFn();
        metrics.recordAiProviderDuration(performance.now() - startedAt);
        circuitBreaker.recordSuccess();
        return result;
      } catch (error) {
        metrics.recordAiProviderDuration(performance.now() - startedAt);
        metrics.recordAiError();
        lastError = error;

        if (error?.code === 'REQUEST_CANCELLED') {
          throw error;
        }

        const isRetryable = Boolean(error?.retryable);
        if (isRetryable) {
          circuitBreaker.recordFailure();
        } else if (error?.statusCode >= 500) {
          circuitBreaker.recordFailure();
        }

        if (!isRetryable || attempt >= totalAttempts) {
          throw error;
        }

        metrics.recordAiRetry();
        const delayMs = computeBackoffMs(attempt, backoffBaseMs);
        await sleepWithAbort(delayMs, signal);
      }
    }

    throw lastError;
  }, signal);
}

/**
 * Generates a raw completion string using the configured LLM provider adapter.
 *
 * @param {{ systemPrompt: string, userPrompt: string, signal?: AbortSignal }} params
 * @returns {Promise<string>}
 */
export async function generateStructuredCompletion({ systemPrompt, userPrompt, signal }) {
  if (!isLlmConfigured()) {
    throw createProviderError(
      'The AI analysis provider is not configured on the server. Set LLM_PROVIDER and LLM_API_KEY in backend/.env.',
      503,
      'AI_UNAVAILABLE',
      'LLM_PROVIDER or LLM_API_KEY missing',
      false
    );
  }

  return executeWithProviderResilience(
    () => invokeConfiguredProvider({ systemPrompt, userPrompt, signal }),
    { signal }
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
