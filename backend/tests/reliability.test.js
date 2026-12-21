import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { executeWithProviderResilience } from '../src/services/ai.service.js';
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
