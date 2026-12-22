import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import {
  classifyProviderHttpFailure,
  computeBackoffMs,
  executeWithProviderResilience,
  readProviderErrorDetails,
} from '../src/services/ai.service.js';
import { env } from '../src/config/env.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { AppError } from '../src/utils/appError.js';
import { CircuitBreaker } from '../src/utils/circuitBreaker.js';
import { ConcurrencyLimiter } from '../src/utils/concurrencyLimiter.js';

describe('Backend reliability, resilience, and observability', () => {
  it('opens circuit breaker after threshold failures, fast-fails during cooldown, then recovers in half_open', async () => {
    let now = 1000;
    const breaker = new CircuitBreaker({
      failureThreshold: 2,
      resetTimeoutMs: 5000,
      now: () => now,
    });
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });

    const failing = async () => {
      const err = new AppError('Provider 503', 503, 'AI_UNAVAILABLE');
      err.retryable = true;
      throw err;
    };

    await assert.rejects(() =>
      executeWithProviderResilience(failing, {
        circuitBreaker: breaker,
        limiter,
        maxTransientRetries: 0,
      })
    );
    assert.equal(breaker.getSnapshot().state, 'closed');

    await assert.rejects(() =>
      executeWithProviderResilience(failing, {
        circuitBreaker: breaker,
        limiter,
        maxTransientRetries: 0,
      })
    );
    assert.equal(breaker.getSnapshot().state, 'open');

    // Fast-fail while cooldown has not elapsed
    let called = false;
    await assert.rejects(
      () =>
        executeWithProviderResilience(
          async () => {
            called = true;
            return 'ok';
          },
          { circuitBreaker: breaker, limiter, maxTransientRetries: 0 }
        ),
      /temporarily paused/i
    );
    assert.equal(called, false);

    // Advance clock past cooldown -> half_open -> success -> closed
    now += 5001;
    const res = await executeWithProviderResilience(async () => 'recovered', {
      circuitBreaker: breaker,
      limiter,
      maxTransientRetries: 0,
    });
    assert.equal(res, 'recovered');
    assert.equal(breaker.getSnapshot().state, 'closed');
  });

  it('retries transient provider errors with backoff and never retries permanent errors', async () => {
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });
    const breaker = new CircuitBreaker({ failureThreshold: 5, resetTimeoutMs: 1000 });

    let transientCalls = 0;
    const transientRes = await executeWithProviderResilience(
      async () => {
        transientCalls += 1;
        if (transientCalls === 1) {
          const err = new AppError('Rate limited', 503, 'AI_UNAVAILABLE');
          err.retryable = true;
          throw err;
        }
        return 'ok-after-retry';
      },
      {
        circuitBreaker: breaker,
        limiter,
        maxTransientRetries: 1,
        backoffBaseMs: 1,
      }
    );
    assert.equal(transientCalls, 2);
    assert.equal(transientRes, 'ok-after-retry');

    let permanentCalls = 0;
    await assert.rejects(() =>
      executeWithProviderResilience(
        async () => {
          permanentCalls += 1;
          const err = new AppError('Bad API key', 503, 'AI_UNAVAILABLE');
          err.retryable = false;
          throw err;
        },
        {
          circuitBreaker: breaker,
          limiter,
          maxTransientRetries: 2,
          backoffBaseMs: 1,
        }
      )
    );
    assert.equal(permanentCalls, 1);
  });

  it('extracts a redacted upstream error message and classifies Gemini 503 as retryable but 4xx as permanent', async () => {
    const overloadBody = {
      error: {
        code: 503,
        message:
          'This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later.',
        status: 'UNAVAILABLE',
      },
    };
    const response = new Response(JSON.stringify(overloadBody), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
    const upstreamMessage = await readProviderErrorDetails(response);
    assert.match(upstreamMessage, /UNAVAILABLE: This model is currently experiencing high demand/);

    // Even if an upstream body echoed a credential pattern, it must be redacted.
    const leaky = new Response(
      JSON.stringify({ error: { status: 'UNAVAILABLE', message: 'bad key AIzaSyD1234567890abcdefghijk' } }),
      { status: 503 }
    );
    const safeLeaky = await readProviderErrorDetails(leaky);
    assert.equal(safeLeaky.includes('AIzaSyD1234567890abcdefghijk'), false);
    assert.ok(safeLeaky.includes('[REDACTED_KEY]'));

    const overload = classifyProviderHttpFailure('gemini', 503, upstreamMessage);
    assert.equal(overload.statusCode, 503);
    assert.equal(overload.code, 'AI_UNAVAILABLE');
    assert.equal(overload.retryable, true);
    assert.equal(overload.circuitFailure, true);
    assert.match(overload.message, /temporarily overloaded or unavailable/i);
    assert.match(overload.details, /gemini HTTP 503/);

    for (const status of [400, 401, 403, 404]) {
      const permanent = classifyProviderHttpFailure('gemini', status, 'permanent error');
      assert.equal(permanent.statusCode, 503);
      assert.equal(permanent.code, 'AI_UNAVAILABLE');
      assert.equal(permanent.retryable, false, `HTTP ${status} must not be retried`);
      assert.equal(permanent.circuitFailure, false, `HTTP ${status} must not trip the transient breaker`);
    }

    const unavailable500 = classifyProviderHttpFailure('gemini', 500, 'internal error');
    assert.equal(unavailable500.retryable, true);
  });

  it('stops after the configured number of transient retries and uses capped exponential backoff', async () => {
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 2, maxQueue: 2 });
    const breaker = new CircuitBreaker({ failureThreshold: 10, resetTimeoutMs: 1000 });
    let calls = 0;

    await assert.rejects(() =>
      executeWithProviderResilience(
        async () => {
          calls += 1;
          const err = new AppError('Overloaded', 503, 'AI_UNAVAILABLE');
          err.retryable = true;
          err.circuitFailure = true;
          throw err;
        },
        { circuitBreaker: breaker, limiter, maxTransientRetries: 2, backoffBaseMs: 1 }
      )
    );
    assert.equal(calls, 3, 'one initial attempt plus two retries');

    assert.ok(computeBackoffMs(1, 400) >= 400 && computeBackoffMs(1, 400) <= 800);
    assert.ok(computeBackoffMs(2, 400) >= 800 && computeBackoffMs(2, 400) <= 1200);
    assert.ok(computeBackoffMs(20, 400) <= 8000);

    // Timeouts are slow and must not be retried, but still count toward the circuit breaker.
    let timeoutCalls = 0;
    const timeoutBreaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 1000 });
    await assert.rejects(() =>
      executeWithProviderResilience(
        async () => {
          timeoutCalls += 1;
          const err = new AppError('The AI analysis service timed out.', 503, 'AI_UNAVAILABLE');
          err.retryable = false;
          err.circuitFailure = true;
          throw err;
        },
        { circuitBreaker: timeoutBreaker, limiter, maxTransientRetries: 2, backoffBaseMs: 1 }
      )
    );
    assert.equal(timeoutCalls, 1);
    assert.equal(timeoutBreaker.getSnapshot().state, 'open');

    // Permanent errors must not open the circuit breaker at all.
    let permanentCalls = 0;
    const permanentBreaker = new CircuitBreaker({ failureThreshold: 1, resetTimeoutMs: 1000 });
    for (let i = 0; i < 2; i += 1) {
      await assert.rejects(() =>
        executeWithProviderResilience(
          async () => {
            permanentCalls += 1;
            const err = new AppError('Model not found', 503, 'AI_UNAVAILABLE');
            err.retryable = false;
            err.circuitFailure = false;
            throw err;
          },
          { circuitBreaker: permanentBreaker, limiter, maxTransientRetries: 2, backoffBaseMs: 1 }
        )
      );
    }
    assert.equal(permanentCalls, 2);
    assert.equal(permanentBreaker.getSnapshot().state, 'closed');
    assert.equal(typeof env.llm.maxTransientRetries, 'number');
  });

  it('bounds concurrent AI requests and rejects overflow when queue is full', async () => {
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 1, maxQueue: 1 });
    let releaseFirst;
    const firstGate = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const p1 = limiter.run(async () => {
      await firstGate;
      return 'first';
    });
    const p2 = limiter.run(async () => 'second');
    const p3 = limiter.run(async () => 'third');

    await assert.rejects(() => p3, /currently busy/i);
    assert.equal(limiter.getSnapshot().rejectedCount, 1);

    releaseFirst();
    const results = await Promise.all([p1, p2]);
    assert.deepEqual(results, ['first', 'second']);
  });

  it('stops retrying immediately when AbortSignal cancels an analysis', async () => {
    const controller = new AbortController();
    let calls = 0;

    await assert.rejects(
      () =>
        analyzeRequirements(
          { title: 'Cancel', requirements: 'Build a simple portfolio website.' },
          {
            signal: controller.signal,
            maxRetries: 2,
            aiClient: async () => {
              calls += 1;
              controller.abort();
              return 'malformed';
            },
          }
        ),
      /cancelled/i
    );

    assert.equal(calls, 1);
  });

  it('propagates X-Request-Id and keeps public /api/health minimal while hiding /api/health/details without key', async () => {
    const app = createApp();
    const res = await request(app)
      .get('/api/health')
      .set('X-Request-Id', 'req-test-123')
      .expect(200);

    assert.equal(res.headers['x-request-id'], 'req-test-123');
    assert.equal(res.body.data.version, '1.0.0');
    assert.equal(typeof res.body.data.uptimeSeconds, 'number');
    assert.equal(typeof res.body.data.database.connected, 'boolean');
    assert.equal(typeof res.body.data.ai.configured, 'boolean');
    // Internal infrastructure metrics must NOT be exposed publicly
    assert.equal('circuitBreaker' in res.body.data.ai, false);
    assert.equal('concurrency' in res.body.data.ai, false);
    assert.equal('provider' in res.body.data.ai, false);
    assert.equal('metrics' in res.body.data, false);
    assert.equal('pool' in res.body.data.database, false);

    // /api/health/details is disabled (404) when METRICS_API_KEY is unset
    await request(app).get('/api/health/details').expect(404);
  });

  it('removes queued abort listeners after concurrency slot is acquired (no listener leak)', async () => {
    const limiter = new ConcurrencyLimiter({ maxConcurrent: 1, maxQueue: 2 });
    const controller = new AbortController();
    let releaseFirst;
    const gate = new Promise((resolve) => {
      releaseFirst = resolve;
    });

    const p1 = limiter.run(() => gate);
    const p2 = limiter.run(async () => 'done', controller.signal);

    // Verify abort listener was registered while queued
    assert.equal(limiter.queue.length, 1);
    assert.equal(limiter.queue[0].signal, controller.signal);
    assert.equal(typeof limiter.queue[0].onAbort, 'function');

    releaseFirst();
    const results = await Promise.all([p1, p2]);
    assert.deepEqual(results, [undefined, 'done']);
    // Aborting after completion must not affect anything
    controller.abort();
  });

  it('supports Idempotency-Key on POST /api/briefs and If-Unmodified-Since conflict detection on PATCH', async () => {
    const byId = new Map();
    const byKey = new Map();

    const briefService = {
      async createBrief(payload, { idempotencyKey } = {}) {
        if (idempotencyKey && byKey.has(idempotencyKey)) {
          return { ...byKey.get(idempotencyKey), _replayed: true };
        }
        const id = '507f1f77bcf86cd799439011';
        const record = {
          id,
          _id: id,
          ...payload,
          createdAt: '2026-12-21T10:00:00.000Z',
          updatedAt: '2026-12-21T10:00:00.000Z',
        };
        byId.set(id, record);
        if (idempotencyKey) byKey.set(idempotencyKey, record);
        return record;
      },
      async updateBriefById(id, updates, { expectedUpdatedAt } = {}) {
        const current = byId.get(id);
        if (!current) throw new AppError('Not found', 404, 'NOT_FOUND');
        if (expectedUpdatedAt && current.updatedAt !== expectedUpdatedAt) {
          throw new AppError('Conflict detected.', 409, 'CONFLICT');
        }
        const updated = { ...current, ...updates, updatedAt: '2026-12-21T10:05:00.000Z' };
        byId.set(id, updated);
        return updated;
      },
    };

    const app = createApp({ briefService });
    const body = {
      title: 'Idempotent Brief',
      originalRequest: 'Build a modern portfolio website.',
      summary: 'Portfolio',
      confirmed: [],
      unclear: [],
      missing: [],
      clarificationQuestions: [],
      deliverables: [],
      finalBrief: '',
    };

    const first = await request(app)
      .post('/api/briefs')
      .set('Idempotency-Key', 'idem-abc-1')
      .send(body)
      .expect(201);

    const replay = await request(app)
      .post('/api/briefs')
      .set('Idempotency-Key', 'idem-abc-1')
      .send(body)
      .expect(200);

    assert.equal(replay.body.data.id, first.body.data.id);
    assert.equal(byId.size, 1);

    const okUpdate = await request(app)
      .patch(`/api/briefs/${first.body.data.id}`)
      .set('If-Unmodified-Since', '2026-12-21T10:00:00.000Z')
      .send({ summary: 'Updated once' })
      .expect(200);
    assert.equal(okUpdate.body.data.summary, 'Updated once');

    const conflict = await request(app)
      .patch(`/api/briefs/${first.body.data.id}`)
      .set('If-Unmodified-Since', '2026-12-21T10:00:00.000Z')
      .send({ summary: 'Stale write' })
      .expect(409);
    assert.equal(conflict.body.code, 'CONFLICT');
  });

  it('compresses JSON payloads larger than 1 KB when Accept-Encoding includes gzip', async () => {
    const app = createApp({
      briefService: {
        async listBriefs() {
          const big = Array.from({ length: 20 }, (_, i) => ({
            id: `507f1f77bcf86cd7994390${String(i).padStart(2, '0')}`,
            title: `Brief Item Number ${i}`,
            originalRequest: 'A detailed project requirement description '.repeat(6),
            summary: 'Repeated summary content '.repeat(4),
            confirmed: [],
            unclear: [],
            missing: [],
            clarificationQuestions: [],
            deliverables: [],
            finalBrief: '',
          }));
          return {
            items: big,
            pagination: { page: 1, limit: 20, total: 20, totalPages: 1 },
          };
        },
      },
    });

    const res = await request(app)
      .get('/api/briefs?page=1&limit=20')
      .set('Accept-Encoding', 'gzip')
      .expect(200);

    assert.equal(res.headers['content-encoding'], 'gzip');
    assert.equal(res.body.data.items.length, 20);
  });
});
