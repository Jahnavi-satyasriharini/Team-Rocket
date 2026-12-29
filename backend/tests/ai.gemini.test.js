import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import {
  buildGeminiResponseJsonSchema,
  callGemini,
  extractGeminiResponseText,
  GEMINI_MAX_OUTPUT_TOKENS,
} from '../src/services/ai.service.js';
import { analyzeRequirements } from '../src/services/analysis.service.js';
import { AppError } from '../src/utils/appError.js';

const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
});

const SAMPLE_REQUIREMENTS =
  'Create a modern portfolio website with three sections and finish ASAP.';

const VALID_OUTPUT = {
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
  clarificationQuestions: [
    {
      id: 'Q1',
      question: 'Which three sections should be included?',
      context: 'Section names were not provided.',
      priority: 'High',
      relatedRequirementId: 'R1',
    },
  ],
  deliverables: [
    {
      id: 'D1',
      title: 'Portfolio website',
      description: 'Website with three sections.',
      phase: 'Development',
      completed: false,
    },
  ],
};

const BASE_CALL_ARGS = {
  baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
  apiKey: 'test-gemini-key-placeholder',
  model: 'gemini-2.0-flash',
  systemPrompt: 'System instructions',
  userPrompt: 'User request',
  timeoutMs: 5000,
};

function hasKeyDeep(value, targetKey) {
  if (Array.isArray(value)) {
    return value.some((item) => hasKeyDeep(item, targetKey));
  }
  if (!value || typeof value !== 'object') {
    return false;
  }
  if (Object.prototype.hasOwnProperty.call(value, targetKey)) {
    return true;
  }
  return Object.values(value).some((nested) => hasKeyDeep(nested, targetKey));
}

describe('Gemini structured JSON schema output & finishReason handling', () => {
  it('builds a Gemini-compatible JSON schema from aiAnalysisOutputSchema without $schema or default keys', () => {
    const schema = buildGeminiResponseJsonSchema();

    assert.equal(schema.type, 'object');
    assert.equal(schema.additionalProperties, false);
    assert.equal(hasKeyDeep(schema, '$schema'), false);
    assert.equal(hasKeyDeep(schema, 'default'), false);
    assert.deepEqual(schema.required, [
      'summary',
      'confirmed',
      'unclear',
      'missing',
      'clarificationQuestions',
      'deliverables',
    ]);
    // Array/string length bounds must NOT be sent to Gemini: minItems/maxItems
    // duplicate the item schema per counted position and exceed Gemini's
    // constrained-decoding state limit ("too many states for serving" 400).
    // They remain enforced by backend validation (aiAnalysisOutputSchema).
    assert.equal(hasKeyDeep(schema, 'maxItems'), false);
    assert.equal(hasKeyDeep(schema, 'minItems'), false);
    assert.equal(hasKeyDeep(schema, 'minLength'), false);
    assert.equal(hasKeyDeep(schema, 'maxLength'), false);
    assert.equal(schema.properties.confirmed.type, 'array');
    assert.equal(schema.properties.confirmed.items.additionalProperties, false);
    assert.deepEqual(
      schema.properties.clarificationQuestions.items.properties.priority.enum,
      ['High', 'Medium', 'Low']
    );
  });

  it('sends responseJsonSchema, responseMimeType, maxOutputTokens, and API key header without exposing key in URL', async () => {
    let capturedUrl = '';
    let capturedInit = null;

    globalThis.fetch = async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  { thought: true, text: 'Internal reasoning should be skipped.' },
                  { text: JSON.stringify(VALID_OUTPUT) },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const rawText = await callGemini(BASE_CALL_ARGS);
    assert.equal(rawText, JSON.stringify(VALID_OUTPUT));
    assert.equal(
      capturedUrl,
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent'
    );
    assert.equal(capturedUrl.includes(BASE_CALL_ARGS.apiKey), false);
    assert.equal(capturedInit.headers['x-goog-api-key'], BASE_CALL_ARGS.apiKey);

    const requestBody = JSON.parse(capturedInit.body);
    assert.equal(requestBody.generationConfig.temperature, 0.1);
    assert.equal(requestBody.generationConfig.maxOutputTokens, GEMINI_MAX_OUTPUT_TOKENS);
    assert.equal(requestBody.generationConfig.responseMimeType, 'application/json');
    assert.deepEqual(
      requestBody.generationConfig.responseJsonSchema,
      buildGeminiResponseJsonSchema()
    );
  });

  it('preserves extractGeminiResponseText filtering of thought parts', () => {
    const payload = {
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: 'step 1' },
              { text: '{"summary":"' },
              { thought: true, text: 'step 2' },
              { text: 'ok"}' },
            ],
          },
        },
      ],
    };
    assert.equal(extractGeminiResponseText(payload), '{"summary":"ok"}');
  });

  it('rejects truncated MAX_TOKENS responses even when partial text is returned', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'MAX_TOKENS',
              content: {
                parts: [{ text: '{"summary":"partial","confirmed":[' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => callGemini(BASE_CALL_ARGS),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        err.retryable === false &&
        err.circuitFailure === false &&
        /truncated/i.test(err.message) &&
        /MAX_TOKENS/.test(err.details)
    );
  });

  it('rejects blocked responses cleanly without retry or circuit breaker failure', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          promptFeedback: { blockReason: 'SAFETY' },
          candidates: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => callGemini(BASE_CALL_ARGS),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        err.retryable === false &&
        err.circuitFailure === false &&
        /SAFETY/.test(err.details)
    );

    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'SAFETY',
              content: { parts: [{ text: '{"partial":true}' }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => callGemini(BASE_CALL_ARGS),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        err.retryable === false &&
        err.circuitFailure === false &&
        /SAFETY/.test(err.details)
    );
  });

  it('treats non-JSON HTTP 200 gateway bodies as retryable AI_UNAVAILABLE errors', async () => {
    globalThis.fetch = async () =>
      new Response('<html><body>Bad Gateway</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      });

    await assert.rejects(
      () => callGemini(BASE_CALL_ARGS),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        err.retryable === true &&
        /non-JSON/i.test(err.details)
    );
  });

  it('treats empty non-blocked responses as retryable AI_UNAVAILABLE errors', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ thought: true, text: 'only thoughts' }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => callGemini(BASE_CALL_ARGS),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 503 &&
        err.code === 'AI_UNAVAILABLE' &&
        err.retryable === true &&
        /Empty content/i.test(err.details)
    );
  });

  it('passes malformed model JSON text to validation retry and returns 500 ANALYSIS_FAILED when exhausted', async () => {
    let calls = 0;
    globalThis.fetch = async () => {
      calls += 1;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              finishReason: 'STOP',
              content: { parts: [{ text: '{malformed-json' }] },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    await assert.rejects(
      () =>
        analyzeRequirements(
          { title: 'Portfolio', requirements: SAMPLE_REQUIREMENTS },
          {
            maxRetries: 1,
            aiClient: ({ systemPrompt, userPrompt, signal }) =>
              callGemini({ ...BASE_CALL_ARGS, systemPrompt, userPrompt, signal }),
          }
        ),
      (err) =>
        err instanceof AppError &&
        err.statusCode === 500 &&
        err.code === 'ANALYSIS_FAILED'
    );

    assert.equal(calls, 2);
  });
});
