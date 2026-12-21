import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { validateAnalysisOutput } from '../src/services/validation.service.js';
import { redactSensitiveText, sanitizeMeta } from '../src/utils/logger.js';

describe('Security & deployment hardening checks', () => {
  it('redacts MongoDB URIs, Bearer tokens, and provider API key patterns in logs', () => {
    const raw =
      'Failed connecting mongodb+srv://admin:secretpass@cluster0.mongodb.net/briefready with Bearer abc.def.ghi and keys sk-1234567890abcdefghij sk-ant-api03-1234567890abcd AIzaSyD1234567890abcdefghijk';
    const redacted = redactSensitiveText(raw);

    assert.equal(redacted.includes('secretpass'), false);
    assert.equal(redacted.includes('abc.def.ghi'), false);
    assert.equal(redacted.includes('sk-1234567890abcdefghij'), false);
    assert.equal(redacted.includes('sk-ant-api03-1234567890abcd'), false);
    assert.equal(redacted.includes('AIzaSyD1234567890abcdefghijk'), false);
    assert.ok(redacted.includes('[REDACTED_URI]'));
    assert.ok(redacted.includes('[REDACTED_KEY]'));
  });

  it('deep-sanitizes nested metadata objects with sensitive key names', () => {
    const safe = sanitizeMeta({
      nested: {
        apiKey: 'should-hide',
        mongodbUri: 'mongodb://user:pass@localhost:27017/db',
        authorization: 'Bearer token123',
        safeField: 'visible',
      },
      items: [{ password: 'pw' }],
    });

    assert.equal(safe.nested.apiKey, '[REDACTED]');
    assert.equal(safe.nested.mongodbUri, '[REDACTED]');
    assert.equal(safe.nested.authorization, '[REDACTED]');
    assert.equal(safe.nested.safeField, 'visible');
    assert.equal(safe.items[0].password, '[REDACTED]');
  });

  it('rejects oversized AI output arrays (>100 items) to prevent memory exhaustion', () => {
    const oversized = Array.from({ length: 101 }, (_, i) => ({
      id: `R${i + 1}`,
      title: `Missing item ${i + 1}`,
      details: 'Detail',
      category: 'Cat',
      reason: 'Reason',
    }));

    const result = validateAnalysisOutput(
      {
        summary: 'Test',
        confirmed: [],
        unclear: [],
        missing: oversized,
        clarificationQuestions: [],
        deliverables: [],
      },
      'Test project request.'
    );
    assert.equal(result.valid, false);
    assert.ok(result.errors.some((e) => /missing/i.test(e)));
  });

  it('sets Helmet headers, disables x-powered-by, and never leaks stack traces', async () => {
    const app = createApp({
      analysisRunner: async () => {
        throw new Error('secret internal failure with stack');
      },
    });

    const health = await request(app).get('/api/health').expect(200);
    assert.equal(health.headers['x-powered-by'], undefined);
    assert.ok(health.headers['x-content-type-options']);
    assert.ok(health.headers['x-frame-options']);

    const errRes = await request(app)
      .post('/api/analyze')
      .send({ title: 'Boom', requirements: 'Trigger unexpected error test.' })
      .expect(500);

    assert.equal(errRes.body.success, false);
    assert.equal(errRes.body.code, 'INTERNAL_ERROR');
    assert.equal('stack' in errRes.body, false);
    assert.equal(errRes.body.message.includes('secret internal failure'), false);
  });

  it('enforces JSON request payload size limit (256kb)', async () => {
    const app = createApp();
    const hugeBody = {
      title: 'Oversized',
      requirements: 'a'.repeat(300 * 1024),
    };

    const res = await request(app)
      .post('/api/analyze')
      .send(hugeBody)
      .expect(400);

    assert.equal(res.body.success, false);
    assert.equal(res.body.code, 'PAYLOAD_TOO_LARGE');
  });

  it('provides a valid render.yaml blueprint pointing to backend/ and /api/health', () => {
    const renderPath = path.resolve(process.cwd(), '../render.yaml');
    assert.ok(fs.existsSync(renderPath), 'render.yaml should exist at repo root');
    const content = fs.readFileSync(renderPath, 'utf8');
    assert.match(content, /rootDir:\s*backend/);
    assert.match(content, /buildCommand:\s*npm ci/);
    assert.match(content, /startCommand:\s*npm start/);
    assert.match(content, /healthCheckPath:\s*\/api\/health/);
    assert.match(content, /NODE_ENV/);
    assert.match(content, /MONGODB_URI/);
    assert.match(content, /LLM_API_KEY/);
  });
});
