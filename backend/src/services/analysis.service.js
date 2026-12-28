import { env } from '../config/env.js';
import { sanitizeValidationErrorsForLog } from '../middleware/error.middleware.js';
import { AppError } from '../utils/appError.js';
import { logger } from '../utils/logger.js';
import { metrics } from '../utils/metrics.js';
import { generateStructuredCompletion } from './ai.service.js';
import { buildAnalysisUserPrompt, SYSTEM_PROMPT } from './prompt.service.js';
import { validateAnalysisOutput } from './validation.service.js';

/**
 * Orchestrates AI requirement analysis with strict schema + anti-hallucination
 * validation, client cancellation propagation, a shared per-analysis deadline
 * budget, phase timing metrics, and a controlled validation-retry loop.
 *
 * @param {{ title?: string | null, requirements: string }} input
 * @param {{
 *   aiClient?: typeof generateStructuredCompletion,
 *   maxRetries?: number,
 *   totalBudgetMs?: number,
 *   now?: () => number,
 *   signal?: AbortSignal,
 * }} [options]
 * @returns {Promise<object>} Exact agreed BriefReady analysis response `data` object
 */
export async function analyzeRequirements(input, options = {}) {
  const aiClient = options.aiClient ?? generateStructuredCompletion;
  const maxRetries =
    typeof options.maxRetries === 'number' ? options.maxRetries : env.llm.maxRetries;
  const totalBudgetMs =
    typeof options.totalBudgetMs === 'number' &&
    Number.isFinite(options.totalBudgetMs) &&
    options.totalBudgetMs > 0
      ? options.totalBudgetMs
      : env.llm.totalBudgetMs;
  const now = typeof options.now === 'function' ? options.now : Date.now;
  const signal = options.signal;
  const totalAttempts = Math.max(1, maxRetries + 1);
  const deadlineAt = now() + totalBudgetMs;

  const originalRequest = input.requirements;
  const totalStartedAt = performance.now();
  let lastValidationErrors = [];
  let requestFailureRecorded = false;

  const recordFailureOnce = () => {
    if (!requestFailureRecorded) {
      requestFailureRecorded = true;
      metrics.recordAiRequestFailure();
    }
  };

  const createBudgetExhaustedError = () => {
    metrics.recordAiTimeout();
    recordFailureOnce();
    return new AppError(
      'The AI analysis service timed out before completing. Please try again.',
      503,
      'AI_UNAVAILABLE',
      'Analysis deadline budget exhausted'
    );
  };

  metrics.recordAiRequest();

  try {
    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      if (signal?.aborted) {
        throw new AppError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED');
      }

      const remainingMs = deadlineAt - now();
      if (remainingMs <= 0) {
        throw createBudgetExhaustedError();
      }

      const attemptTimeoutMs = Math.min(env.llm.timeoutMs, remainingMs);

      const userPrompt = buildAnalysisUserPrompt({
        title: input.title ?? null,
        requirements: originalRequest,
        validationErrors: attempt > 1 ? lastValidationErrors : [],
      });

      let rawResponse;
      try {
        rawResponse = await aiClient({
          systemPrompt: SYSTEM_PROMPT,
          userPrompt,
          attempt,
          signal,
          timeoutMs: attemptTimeoutMs,
          deadlineAt,
        });
      } catch (error) {
        if (error?.code !== 'REQUEST_CANCELLED') {
          recordFailureOnce();
        }
        throw error;
      }

      if (signal?.aborted) {
        throw new AppError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED');
      }

      const validationStartedAt = performance.now();
      const validation = validateAnalysisOutput(rawResponse, originalRequest);
      metrics.recordAiValidationDuration(performance.now() - validationStartedAt);

      if (validation.valid) {
        return validation.data;
      }

      lastValidationErrors = validation.errors;
      logger.warn('AI analysis output failed validation.', {
        attempt,
        totalAttempts,
        errorCount: validation.errors.length,
        errors: sanitizeValidationErrorsForLog(validation.errors.slice(0, 3)),
      });

      if (attempt < totalAttempts) {
        if (deadlineAt - now() <= 0) {
          throw createBudgetExhaustedError();
        }
        metrics.recordAiValidationRetry();
      }
    }

    recordFailureOnce();
    throw new AppError(
      'Unable to analyse the project request reliably. The AI output did not pass requirement validation. Please try again.',
      500,
      'ANALYSIS_FAILED',
      { validationErrors: lastValidationErrors }
    );
  } finally {
    metrics.recordAiTotalDuration(performance.now() - totalStartedAt);
  }
}
