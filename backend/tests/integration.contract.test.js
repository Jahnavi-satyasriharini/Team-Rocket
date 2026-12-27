import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import request from 'supertest';
import { normalizeAnalysisResponse } from '../../frontend/src/types/briefContract.js';
import { createApp } from '../src/app.js';
import { isLlmConfigured } from '../src/config/env.js';
import { extractGeminiResponseText } from '../src/services/ai.service.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { handleDbError } from '../src/services/brief.service.js';
import { AppError } from '../src/utils/appError.js';
import { redactSensitiveText } from '../src/utils/logger.js';

const SAMPLE_REQUIREMENTS =
  'Create a modern portfolio website with three sections and finish ASAP.';

const MOCK_AI_OUTPUT = {
  summary: 'A portfolio website with three sections is requested with an urgent timeline.',
  confirmed: [
    {
      id: 'R1',
      title: 'Portfolio website',
      details: 'A portfolio website is explicitly requested.',
      category: 'Website',
      evidence: 'Create a modern portfolio website',
    },
    {
      id: 'R2',
      title: 'Three sections',
      details: 'The website must contain three sections.',
      category: 'Structure',
      evidence: 'three sections',
    },
  ],
  unclear: [
    {
      id: 'R3',
      title: 'Modern design',
      details: 'Visual design style is subjective.',
      category: 'Design',
      evidence: 'modern',
      reason: 'No visual style guide was provided.',
    },
  ],
  missing: [
    {
      id: 'R4',
      title: 'Colour scheme',
      details: 'Preferred colour palette is omitted.',
      category: 'Design',
      reason: 'No colour preference was stated.',
    },
  ],
  clarificationQuestions: [
    {
      id: 'Q1',
      question: 'What colour scheme do you prefer?',
      context: 'Colour preference was missing.',
      priority: 'High',
      relatedRequirementId: 'R4',
    },
  ],
  deliverables: [
    {
      id: 'D1',
      title: 'Three-section portfolio website',
      description: 'Website with the three requested sections.',
      phase: 'Development',
      completed: false,
    },
  ],
};

function createMemoryBriefService() {
  const byId = new Map();
  const byKey = new Map();

  return {
    async createBrief(payload, { idempotencyKey } = {}) {
      if (idempotencyKey && byKey.has(idempotencyKey)) {
        return { ...byKey.get(idempotencyKey), _replayed: true };
      }
      const id = new mongoose.Types.ObjectId().toString();
      const now = new Date().toISOString();
      const doc = {
        _id: id,
        id,
        title: payload.title ?? null,
        originalRequest: payload.originalRequest,
        summary: payload.summary ?? '',
        confirmed: payload.confirmed ?? [],
        unclear: payload.unclear ?? [],
        missing: payload.missing ?? [],
        clarificationQuestions: payload.clarificationQuestions ?? [],
        deliverables: payload.deliverables ?? [],
        finalBrief: payload.finalBrief ?? '',
        createdAt: now,
        updatedAt: now,
      };
      byId.set(id, doc);
      if (idempotencyKey) byKey.set(idempotencyKey, doc);
      return doc;
    },
    async listBriefs({ page = 1, limit = 10 }) {
      const items = Array.from(byId.values()).reverse();
      return {
        items: items.slice((page - 1) * limit, page * limit),
        pagination: { page, limit, total: items.length, totalPages: 1 },
      };
    },
    async getBriefById(id) {
      const doc = byId.get(id);
      if (!doc) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      return doc;
    },
    async updateBriefById(id, updates, { expectedUpdatedAt } = {}) {
      const doc = byId.get(id);
      if (!doc) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      if (expectedUpdatedAt && doc.updatedAt !== expectedUpdatedAt) {
        throw new AppError('Conflict.', 409, 'CONFLICT');
      }
      const next = { ...doc, ...updates, updatedAt: new Date(Date.now() + 1000).toISOString() };
      byId.set(id, next);
      return next;
    },
    async deleteBriefById(id) {
      if (!byId.delete(id)) throw new AppError('Brief not found.', 404, 'NOT_FOUND');
      return { id, deleted: true };
    },
  };
}

describe('Frontend-Backend contract integration & Gemini/MongoDB hardening', () => {
  it('filters Gemini thinking parts from candidate response text', () => {
    const payload = {
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: 'Let me reason step by step...' },
              { text: '{"summary":"ok","confirmed":[]}' },
            ],
          },
        },
      ],
    };
    assert.equal(extractGeminiResponseText(payload), '{"summary":"ok","confirmed":[]}');
    assert.equal(extractGeminiResponseText({}), '');
  });

  it('redacts query-parameter API keys in log text', () => {
    const text = 'Request failed for https://example.com/v1?key=my-secret-value&alt=json';
    const redacted = redactSensitiveText(text);
    assert.equal(redacted.includes('my-secret-value'), false);
    assert.ok(redacted.includes('key=[REDACTED]'));
  });

  it('maps MongoDB timeout and server-selection errors to 503 DATABASE_UNAVAILABLE', () => {
    const maxTimeErr = Object.assign(new Error('operation exceeded time limit'), {
      name: 'MongoServerError',
      code: 50,
    });
    assert.throws(
      () => handleDbError(maxTimeErr),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
    );

    const netTimeoutErr = Object.assign(new Error('socket timeout'), {
      name: 'MongoNetworkTimeoutError',
    });
    assert.throws(
      () => handleDbError(netTimeoutErr),
      (err) => err instanceof AppError && err.statusCode === 503 && err.code === 'DATABASE_UNAVAILABLE'
    );
  });

  it('passes POST /api/analyze response through frontend normalizeAnalysisResponse and saves via POST /api/briefs', async () => {
    const briefService = createMemoryBriefService();
    const app = createApp({
      briefService,
      corsOrigins: ['http://localhost:5173'],
      analysisRunner: (input) =>
        analyzeRequirements(input, {
          maxRetries: 0,
          aiClient: async () => JSON.stringify(MOCK_AI_OUTPUT),
        }),
    });

    const analyzeRes = await request(app)
      .post('/api/analyze')
      .set('Origin', 'http://localhost:5173')
      .send({ title: 'Portfolio Website', requirements: SAMPLE_REQUIREMENTS })
      .expect(200);

    const normalized = normalizeAnalysisResponse(analyzeRes.body);
    assert.ok(normalized, 'Frontend normalizer must accept backend POST /api/analyze payload');
    // Frontend normalizer preserves every field and adds optional `reason: ''` to confirmed items;
    // buildSaveBriefPayload strips it before POST /api/briefs.
    assert.equal(normalized.originalRequest, analyzeRes.body.data.originalRequest);
    assert.equal(normalized.summary, analyzeRes.body.data.summary);
    assert.deepEqual(
      normalized.confirmed.map(({ id, title, details, category, evidence }) => ({
        id,
        title,
        details,
        category,
        evidence,
      })),
      analyzeRes.body.data.confirmed
    );
    assert.deepEqual(normalized.unclear, analyzeRes.body.data.unclear);
    assert.deepEqual(normalized.missing, analyzeRes.body.data.missing);
    assert.deepEqual(
      normalized.clarificationQuestions,
      analyzeRes.body.data.clarificationQuestions
    );
    assert.deepEqual(normalized.deliverables, analyzeRes.body.data.deliverables);

    const savePayload = {
      title: 'Portfolio Website',
      originalRequest: normalized.originalRequest,
      summary: normalized.summary,
      confirmed: normalized.confirmed.map(({ id, title, details, category, evidence }) => ({
        id,
        title,
        details,
        category,
        evidence,
      })),
      unclear: normalized.unclear.map(({ id, title, details, category, evidence, reason }) => ({
        id,
        title,
        details,
        category,
        evidence,
        reason,
      })),
      missing: normalized.missing.map(({ id, title, details, category, reason }) => ({
        id,
        title,
        details,
        category,
        reason,
      })),
      clarificationQuestions: normalized.clarificationQuestions.map(
        ({ id, question, context, priority, relatedRequirementId }) => ({
          id,
          question,
          context,
          priority,
          relatedRequirementId,
        })
      ),
      deliverables: normalized.deliverables.map(({ id, title, description, phase, completed }) => ({
        id,
        title,
        description,
        phase,
        completed,
      })),
    };

    const saveRes = await request(app)
      .post('/api/briefs')
      .set('Idempotency-Key', 'e2e-key-1')
      .send(savePayload)
      .expect(201);

    const updatedRes = await request(app)
      .patch(`/api/briefs/${saveRes.body.data.id}`)
      .set('If-Unmodified-Since', saveRes.body.data.updatedAt)
      .send({
        title: 'Updated Portfolio',
        deliverables: [{ ...savePayload.deliverables[0], completed: true }],
      })
      .expect(200);

    assert.equal(updatedRes.body.data.title, 'Updated Portfolio');
    assert.equal(updatedRes.body.data.deliverables[0].completed, true);

    await request(app).delete(`/api/briefs/${saveRes.body.data.id}`).expect(200);
    await request(app).get(`/api/briefs/${saveRes.body.data.id}`).expect(404);
  });

  it('allows CORS preflight headers required by the updated frontend (Idempotency-Key, If-Unmodified-Since)', async () => {
    const app = createApp({ corsOrigins: ['https://briefready.example.com'] });

    const preflight = await request(app)
      .options('/api/briefs')
      .set('Origin', 'https://briefready.example.com')
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'Content-Type, Idempotency-Key, If-Unmodified-Since')
      .expect(204);

    assert.equal(preflight.headers['access-control-allow-origin'], 'https://briefready.example.com');
    const allowHeaders = (preflight.headers['access-control-allow-headers'] || '').toLowerCase();
    assert.ok(allowHeaders.includes('idempotency-key'));
    assert.ok(allowHeaders.includes('if-unmodified-since'));
  });

  it('rejects requirements exceeding 20,000 characters and missing brief IDs cleanly', async () => {
    const app = createApp({ briefService: createMemoryBriefService() });

    const tooLong = await request(app)
      .post('/api/analyze')
      .send({ title: 'Long', requirements: 'a'.repeat(20001) })
      .expect(400);
    assert.equal(tooLong.body.success, false);
    assert.equal(tooLong.body.code, 'VALIDATION_ERROR');

    const missing = await request(app)
      .get('/api/briefs/507f1f77bcf86cd799439011')
      .expect(404);
    assert.equal(missing.body.success, false);
    assert.equal(missing.body.code, 'NOT_FOUND');
  });

  it('returns 503 AI_UNAVAILABLE via real route when LLM credentials are missing', async () => {
    if (isLlmConfigured()) {
      return;
    }
    const app = createApp();
    const res = await request(app)
      .post('/api/analyze')
      .send({ title: 'Unconfigured', requirements: SAMPLE_REQUIREMENTS })
      .expect(503);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'AI_UNAVAILABLE');
  });
});
