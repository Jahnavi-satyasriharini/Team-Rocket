import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { sanitizeValidationErrorsForLog } from '../src/middleware/error.middleware.js';
import { executeWithProviderResilience } from '../src/services/ai.service.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { AppError } from '../src/utils/appError.js';
import { CircuitBreaker } from '../src/utils/circuitBreaker.js';
import { ConcurrencyLimiter } from '../src/utils/concurrencyLimiter.js';
import { metrics } from '../src/utils/metrics.js';

const SAMPLE_REQUIREMENTS =
  'Create a modern portfolio website with three sections and finish ASAP.';

const VALID_JSON = JSON.stringify({
  summary: 'A portfolio website with three sections is requested.',
  confirmed: [
    {
      id: 'R1',
      title: 'Portfolio website',
      details: 'A portfolio website is explicitly requested.',
      category: 'Website',
      evidence: 'Create a modern portfolio website',
    },
  ],
  unclear: [],
  missing: [],
  clarificationQuestions: [],
  deliverables: [
    {
      id: 'D1',
      title: 'Portfolio website',
      description: 'Website with three sections.',
      phase: 'Development',
      completed: false,
    },
  ],
});

beforeEach(() => {
  metrics.reset();
});

describe('Per-analysis deadline budget, retry metric separation & safe ANALYSIS_FAILED logging', () => {
  it('configures env.llm.totalBudgetMs safely below the 120s server timeout cap', () => {
    assert.equal(typeof env.llm.totalBudgetMs, 'number');
    assert.ok(env.llm.totalBudgetMs > 0);
    assert.ok(env.llm.totalBudgetMs <= 115000);
  });

  it('passes shrinking remaining timeoutMs and shared deadlineAt across validation retries', async () => {
    let fakeNow = 10000;
    const seen = [];

    const result = await analyzeRequirements(
      { title: 'Portfolio', requirements: SAMPLE_REQUIREMENTS },
      {
        maxRetries: 2,
        totalBudgetMs: 10000,
        now: () => fakeNow,
        aiClient: async ({ attempt, timeoutMs, deadlineAt }) => {
          seen.push({ attempt, timeoutMs, deadlineAt });
          fakeNow += 3500;
          return attempt === 1 ? 'malformed-json' : VALID_JSON;
        },
      }
    );

    assert.equal(result.originalRequest, SAMPLE_REQUIREMENTS);
    assert.equal(seen.length, 2);
    assert.equal(seen[0].deadlineAt, 20000);
    assert.equal(seen[1].deadlineAt, 20000);
    assert.equal(seen[0].timeoutMs, 10000);
    assert.equal(seen[1].timeoutMs, 6500);

    const snap = metrics.getSnapshot().ai;
    assert.equal(snap.requests, 1);
    assert.equal(snap.requestFailures, 0);
    assert.equal(snap.validationRetries, 1);
    assert.equal(snap.transientRetries, 0);
    assert.equal(snap.retries, 1);
  });

  it('stops retrying and records a single requestFailure when deadline budget is exhausted between validation attempts', async () => {
    let fakeNow = 0;
    let calls = 0;

    await assert.rejects(
      () =>
        analyzeRequirements(
          { title: 'Portfolio', requirements: SAMPLE_REQUIREMENTS },
          {
            maxRetries: 2,
            totalBudgetMs: 5000,
            now: () => fakeNow,
            aiClient: async () => {
              calls += 1;
              fakeNow += 5200;
              return 'malformed-json';
            },
          }
        ),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        /deadline budget exhausted/i.test(err.details)
    );

    assert.equal(calls, 1);
    const snap = metrics.getSnapshot().ai;
    assert.equal(snap.requests, 1);
    assert.equal(snap.requestFailures, 1);
    assert.equal(snap.timeouts, 1);
    assert.equal(snap.validationRetries, 0);
    assert.equal(snap.transientRetries, 0);
  });

  it('aborts transient retry backoff in executeWithProviderResilience when remaining budget cannot fit backoff delay', async () => {
    const breaker = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 5000 });
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });
    const fakeNow = 1000;
    let calls = 0;

    await assert.rejects(
      () =>
        executeWithProviderResilience(
          async ({ attemptTimeoutMs }) => {
            calls += 1;
            assert.equal(attemptTimeoutMs, 200);
            const err = new AppError('Provider 503', 503, 'AI_UNAVAILABLE');
            err.retryable = true;
            err.circuitFailure = true;
            throw err;
          },
          {
            deadlineAt: fakeNow + 200,
            now: () => fakeNow,
            circuitBreaker: breaker,
            limiter,
            maxTransientRetries: 2,
            backoffBaseMs: 400,
          }
        ),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        /deadline budget exhausted/i.test(err.details)
    );

    assert.equal(calls, 1);
    const snap = metrics.getSnapshot().ai;
    assert.equal(snap.attempts, 1);
    assert.equal(snap.transientRetries, 0);
    assert.equal(snap.timeouts, 1);
    // Transient failure recorded once; circuit breaker should remain closed below threshold
    assert.equal(breaker.getSnapshot().state, 'closed');
    assert.equal(breaker.getSnapshot().consecutiveFailures, 1);
  });

  it('separates transient retries, validation retries, and final request failures without double counting', async () => {
    const breaker = new CircuitBreaker({ failureThreshold: 5, resetTimeoutMs: 5000 });
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });
    let providerCalls = 0;

    await assert.rejects(
      () =>
        analyzeRequirements(
          { title: 'Portfolio', requirements: SAMPLE_REQUIREMENTS },
          {
            maxRetries: 1,
            totalBudgetMs: 30000,
            aiClient: async () =>
              executeWithProviderResilience(
                async () => {
                  providerCalls += 1;
                  if (providerCalls === 1) {
                    const err = new AppError('Transient 503', 503, 'AI_UNAVAILABLE');
                    err.retryable = true;
                    throw err;
                  }
                  return 'malformed-json';
                },
                {
                  circuitBreaker: breaker,
                  limiter,
                  maxTransientRetries: 1,
                  backoffBaseMs: 1,
                }
              ),
          }
        ),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 500 &&
        err.code === 'ANALYSIS_FAILED'
    );

    assert.equal(providerCalls, 3);
    const snap = metrics.getSnapshot().ai;
    assert.equal(snap.requests, 1);
    assert.equal(snap.requestFailures, 1);
    assert.equal(snap.attempts, 3);
    assert.equal(snap.transientRetries, 1);
    assert.equal(snap.validationRetries, 1);
    assert.equal(snap.retries, 2);
  });

  it('does not count REQUEST_CANCELLED as an AI error or requestFailure', async () => {
    const controller = new AbortController();
    const breaker = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });

    await assert.rejects(
      () =>
        analyzeRequirements(
          { title: 'Cancel', requirements: SAMPLE_REQUIREMENTS },
          {
            signal: controller.signal,
            maxRetries: 2,
            aiClient: async ({ signal }) =>
              executeWithProviderResilience(
                async () => {
                  controller.abort();
                  const err = new AppError('Cancelled', 499, 'REQUEST_CANCELLED');
                  throw err;
                },
                { signal, circuitBreaker: breaker, limiter, maxTransientRetries: 2 }
              ),
          }
        ),
      (err) => err instanceof AppError && err.code === 'REQUEST_CANCELLED'
    );

    const snap = metrics.getSnapshot().ai;
    assert.equal(snap.requests, 1);
    assert.equal(snap.requestFailures, 0);
    assert.equal(snap.errors, 0);
    assert.equal(breaker.getSnapshot().consecutiveFailures, 0);
  });

  it('sanitizes quoted user content, secrets, and length in ANALYSIS_FAILED logs without exposing details to clients', async () => {
    const rawErrors = [
      'Duplicate title "Confidential Client Secret Roadmap" found in confirmed.',
      'Bad key AIzaSyD1234567890abcdefghijk in mongodb+srv://u:p@cluster0.mongodb.net/db',
      'a'.repeat(300),
      'err 4',
      'err 5',
      'err 6 should be truncated',
    ];

    const sanitized = sanitizeValidationErrorsForLog(rawErrors);
    assert.equal(sanitized.length, 5);
    assert.equal(sanitized[0].includes('Confidential Client Secret Roadmap'), false);
    assert.ok(sanitized[0].includes('"[REDACTED]"'));
    assert.equal(sanitized[1].includes('AIzaSyD1234567890abcdefghijk'), false);
    assert.equal(sanitized[1].includes('mongodb+srv://'), false);
    assert.ok(sanitized[1].includes('[REDACTED_KEY]'));
    assert.ok(sanitized[1].includes('[REDACTED_URI]'));
    assert.ok(sanitized[2].endsWith('…'));

    const capturedErrors = [];
    const originalError = console.error;
    console.error = (...args) => {
      capturedErrors.push(args.join(' '));
    };

    try {
      const app = createApp({
        analysisRunner: async () => {
          throw new AppError(
            'Unable to analyse reliably.',
            500,
            'ANALYSIS_FAILED',
            { validationErrors: rawErrors }
          );
        },
      });

      const res = await request(app)
        .post('/api/analyze')
        .send({ title: 'Secret', requirements: SAMPLE_REQUIREMENTS })
        .expect(500);

      assert.equal(res.body.success, false);
      assert.equal(res.body.code, 'ANALYSIS_FAILED');
      assert.equal('details' in res.body, false);
      assert.equal('validationErrors' in res.body, false);

      const combinedLogs = capturedErrors.join('\n');
      assert.ok(combinedLogs.includes('AI analysis failed after validation attempts.'));
      assert.equal(combinedLogs.includes('Confidential Client Secret Roadmap'), false);
      assert.equal(combinedLogs.includes('AIzaSyD1234567890abcdefghijk'), false);
    } finally {
      console.error = originalError;
    }
  });

  it('sanitizes quoted user content in per-attempt validation warning logs from analysis.service', async () => {
    const capturedWarnings = [];
    const originalWarn = console.warn;
    const originalNodeEnv = process.env.NODE_ENV;
    console.warn = (...args) => {
      capturedWarnings.push(args.join(' '));
    };

    try {
      // env.isTest is evaluated at module import (not 'test' unless explicitly set),
      // so logger.warn emits normally under npm test.
      await assert.rejects(
        () =>
          analyzeRequirements(
            { title: 'Secret', requirements: SAMPLE_REQUIREMENTS },
            {
              maxRetries: 0,
              aiClient: async () =>
                JSON.stringify({
                  summary: 'Portfolio summary.',
                  confirmed: [
                    {
                      id: 'R1',
                      title: 'Private Client Acquisition AIzaSyD1234567890abcdefghijk',
                      details: 'Requested.',
                      category: 'Scope',
                      evidence: 'Create a modern portfolio website',
                    },
                    {
                      id: 'R2',
                      title: 'Private Client Acquisition AIzaSyD1234567890abcdefghijk',
                      details: 'Duplicate.',
                      category: 'Scope',
                      evidence: 'Create a modern portfolio website',
                    },
                  ],
                  unclear: [],
                  missing: [],
                  clarificationQuestions: [],
                  deliverables: [],
                }),
            }
          ),
        (err) => err instanceof AppError && err.code === 'ANALYSIS_FAILED'
      );

      const combinedWarnings = capturedWarnings.join('\n');
      assert.ok(combinedWarnings.includes('AI analysis output failed validation.'));
      const warningEntry = JSON.parse(capturedWarnings[0]);
      assert.ok(warningEntry.meta.errors.some((e) => e.includes('"[REDACTED]"')));
      assert.equal(combinedWarnings.includes('Private Client Acquisition'), false);
      assert.equal(combinedWarnings.includes('AIzaSyD1234567890abcdefghijk'), false);
    } finally {
      console.warn = originalWarn;
      if (originalNodeEnv !== undefined) {
        process.env.NODE_ENV = originalNodeEnv;
      }
    }
  });
});
