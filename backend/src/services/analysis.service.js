import { env } from '../config/env.js';
import { AppError } from '../utils/appError.js';
import { logger } from '../utils/logger.js';
import { metrics } from '../utils/metrics.js';
import { generateStructuredCompletion } from './ai.service.js';
import { buildAnalysisUserPrompt, SYSTEM_PROMPT } from './prompt.service.js';
import { validateAnalysisOutput } from './validation.service.js';

/**
 * Orchestrates AI requirement analysis with strict schema + anti-hallucination
 * validation, client cancellation propagation, phase timing metrics, and a
 * controlled validation-retry loop.
 *
 * @param {{ title?: string | null, requirements: string }} input
 * @param {{ aiClient?: typeof generateStructuredCompletion, maxRetries?: number, signal?: AbortSignal }} [options]
 * @returns {Promise<object>} Exact agreed BriefReady analysis response `data` object
 */
export async function analyzeRequirements(input, options = {}) {
  const aiClient = options.aiClient ?? generateStructuredCompletion;
  const maxRetries =
    typeof options.maxRetries === 'number' ? options.maxRetries : env.llm.maxRetries;
  const signal = options.signal;
  const totalAttempts = Math.max(1, maxRetries + 1);

  const originalRequest = input.requirements;
  const totalStartedAt = performance.now();
  let lastValidationErrors = [];

  try {
    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      if (signal?.aborted) {
        throw new AppError('Analysis request was cancelled.', 499, 'REQUEST_CANCELLED');
      }

      const userPrompt = buildAnalysisUserPrompt({
        title: input.title ?? null,
        requirements: originalRequest,
        validationErrors: attempt > 1 ? lastValidationErrors : [],
      });

      const rawResponse = await aiClient({
        systemPrompt: SYSTEM_PROMPT,
        userPrompt,
        attempt,
        signal,
      });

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
        errors: validation.errors.slice(0, 3),
      });

      if (attempt < totalAttempts) {
        metrics.recordAiRetry();
      }
    }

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
