import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { AppError } from '../src/utils/appError.js';

const SAMPLE_REQUIREMENTS =
  'Create a modern portfolio website with three sections and finish ASAP.';

const VALID_MOCK_AI_OUTPUT = {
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
  unclear: [
    {
      id: 'R2',
      title: 'Modern design',
      details: 'The requested design style needs clarification.',
      category: 'Design',
      evidence: 'modern',
      reason: 'The preferred visual style is not defined.',
    },
  ],
  missing: [
    {
      id: 'R3',
      title: 'Colour scheme',
      details: 'The preferred colour scheme is not specified.',
      category: 'Design',
      reason: 'No colour preference was provided.',
    },
  ],
  clarificationQuestions: [
    {
      id: 'Q1',
      question: 'What colour scheme would you prefer?',
      context: 'The colour scheme was not specified.',
      priority: 'High',
      relatedRequirementId: 'R3',
    },
  ],
  deliverables: [
    {
      id: 'D1',
      title: 'Portfolio website',
      description: 'A website containing the three requested sections.',
      phase: 'Development',
      completed: false,
    },
  ],
};

function createTestAppWithAi(aiClient, maxRetries = 1) {
  return createApp({
    analysisRunner: (input) => analyzeRequirements(input, { aiClient, maxRetries }),
  });
}

describe('POST /api/analyze & GET /api/health (mocked AI provider)', () => {
  it('returns 200 and exact API contract for a valid request', async () => {
    const app = createTestAppWithAi(async () => JSON.stringify(VALID_MOCK_AI_OUTPUT));

    const res = await request(app)
      .post('/api/analyze')
      .send({
        title: 'Portfolio Website',
        requirements: SAMPLE_REQUIREMENTS,
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.originalRequest, SAMPLE_REQUIREMENTS);
    assert.equal(res.body.data.summary, VALID_MOCK_AI_OUTPUT.summary);
    assert.equal(res.body.data.confirmed[0].evidence, 'Create a modern portfolio website');
    assert.equal(res.body.data.unclear[0].reason, 'The preferred visual style is not defined.');
    assert.equal(res.body.data.missing[0].id, 'R3');
    assert.equal(res.body.data.clarificationQuestions[0].relatedRequirementId, 'R3');
    assert.equal(res.body.data.deliverables[0].completed, false);
  });

  it('accepts null title', async () => {
    const app = createTestAppWithAi(async () => JSON.stringify(VALID_MOCK_AI_OUTPUT));

    const res = await request(app)
      .post('/api/analyze')
      .send({
        title: null,
        requirements: SAMPLE_REQUIREMENTS,
      })
      .expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.originalRequest, SAMPLE_REQUIREMENTS);
  });

  it('rejects empty/whitespace-only requirements with 400', async () => {
    const app = createTestAppWithAi(async () => JSON.stringify(VALID_MOCK_AI_OUTPUT));

    const res = await request(app)
      .post('/api/analyze')
      .send({
        title: 'Empty Test',
        requirements: '   \n\t  ',
      })
      .expect(400);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });

  it('rejects missing requirements field with 400', async () => {
    const app = createTestAppWithAi(async () => JSON.stringify(VALID_MOCK_AI_OUTPUT));

    const res = await request(app)
      .post('/api/analyze')
      .send({ title: 'Missing Requirements' })
      .expect(400);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'VALIDATION_ERROR');
  });

  it('rejects malformed JSON body with 400 BAD_JSON', async () => {
    const app = createTestAppWithAi(async () => JSON.stringify(VALID_MOCK_AI_OUTPUT));

    const res = await request(app)
      .post('/api/analyze')
      .set('Content-Type', 'application/json')
      .send('{"requirements": "broken')
      .expect(400);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'BAD_JSON');
  });

  it('returns 503 AI_UNAVAILABLE when AI provider fails', async () => {
    const app = createTestAppWithAi(async () => {
      throw new AppError(
        'The AI analysis service is currently unavailable. Please try again later.',
        503,
        'AI_UNAVAILABLE'
      );
    });

    const res = await request(app)
      .post('/api/analyze')
      .send({ title: 'Provider Fail', requirements: SAMPLE_REQUIREMENTS })
      .expect(503);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'AI_UNAVAILABLE');
  });

  it('retries once when first AI output has malformed JSON and succeeds on second attempt', async () => {
    let calls = 0;
    const app = createTestAppWithAi(async () => {
      calls += 1;
      if (calls === 1) {
        return 'not-json-output';
      }
      return JSON.stringify(VALID_MOCK_AI_OUTPUT);
    }, 1);

    const res = await request(app)
      .post('/api/analyze')
      .send({ title: 'Retry Test', requirements: SAMPLE_REQUIREMENTS })
      .expect(200);

    assert.equal(calls, 2);
    assert.equal(res.body.success, true);
  });

  it('returns 500 ANALYSIS_FAILED after retries exhaust on malformed or hallucinated AI output', async () => {
    let calls = 0;
    const app = createTestAppWithAi(async () => {
      calls += 1;
      return JSON.stringify({
        ...VALID_MOCK_AI_OUTPUT,
        confirmed: [
          {
            id: 'R1',
            title: 'Fabricated feature',
            details: 'Not in user input.',
            category: 'Backend',
            evidence: 'build a blockchain marketplace',
          },
        ],
      });
    }, 1);

    const res = await request(app)
      .post('/api/analyze')
      .send({ title: 'Hallucination Fail', requirements: SAMPLE_REQUIREMENTS })
      .expect(500);

    assert.equal(calls, 2);
    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'ANALYSIS_FAILED');
  });

  it('returns health status without exposing secrets', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health').expect(200);

    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, 'ok');
    assert.equal(res.body.data.service, 'briefready-backend');
    assert.equal('apiKey' in res.body.data.ai, false);
    assert.equal('uri' in res.body.data.database, false);
  });

  it('sets CORS headers for allowed frontend origin and blocks disallowed origin', async () => {
    const app = createApp({ corsOrigins: ['http://localhost:5173'] });

    const allowed = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173')
      .expect(200);
    assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');

    const blocked = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example.com')
      .expect(403);
    assert.equal(blocked.body.code, 'CORS_FORBIDDEN');
  });
});
