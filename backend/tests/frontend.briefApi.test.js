import assert from 'node:assert/strict';
import { register } from 'node:module';
import { afterEach, describe, it } from 'node:test';

// Register a minimal async loader hook (supported in Node >=20.6, keeping compatibility
// with engines >=20.19.0) to stub Vite's import.meta.env module without modifying env.js.
const STUB_ENV_URL =
  'data:text/javascript,' +
  encodeURIComponent(`
  export const APP_CONFIG = Object.freeze({
    appName: 'BriefReady',
    apiBaseUrl: '',
    analyzeEndpoint: '/api/analyze',
    analyzeUrl: '/api/analyze',
    requestTimeoutMs: 5000,
    minRequirementsLength: 20,
    maxRequirementsLength: 20000,
  });
`);

const LOADER_HOOK_URL =
  'data:text/javascript,' +
  encodeURIComponent(`
  export async function resolve(specifier, context, nextResolve) {
    if (
      specifier === '../config/env.js' &&
      context.parentURL?.includes('/frontend/src/services/briefApi.js')
    ) {
      return { url: ${JSON.stringify(STUB_ENV_URL)}, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  }
`);

register(LOADER_HOOK_URL, import.meta.url);

const {
  analyzeProjectRequest,
  BriefApiError,
  extractServerErrorDetails,
  listBriefs,
  saveBrief,
} = await import('../../frontend/src/services/briefApi.js');

const ORIGINAL_FETCH = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = ORIGINAL_FETCH;
});

describe('briefApi — backend error-code preservation & malformed response handling', () => {
  it('extractServerErrorDetails handles valid, missing, malformed, and unsafe payloads', () => {
    assert.deepEqual(
      extractServerErrorDetails({ code: ' AI_UNAVAILABLE ', message: 'Try again.' }),
      { serverCode: 'AI_UNAVAILABLE', serverMessage: 'Try again.' }
    );
    assert.deepEqual(extractServerErrorDetails(null), { serverCode: null, serverMessage: '' });
    assert.deepEqual(extractServerErrorDetails(['not', 'an', 'object']), {
      serverCode: null,
      serverMessage: '',
    });
    assert.deepEqual(extractServerErrorDetails({ code: 123, message: 'Fallback' }), {
      serverCode: null,
      serverMessage: 'Fallback',
    });
    assert.deepEqual(extractServerErrorDetails({ code: 'bad code with spaces!', detail: 'Detail msg' }), {
      serverCode: null,
      serverMessage: 'Detail msg',
    });
    assert.deepEqual(extractServerErrorDetails({ error: 'Legacy error text' }), {
      serverCode: null,
      serverMessage: 'Legacy error text',
    });
  });

  it('preserves AI_UNAVAILABLE, ANALYSIS_FAILED, VALIDATION_ERROR, and REQUEST_CANCELLED on analyzeProjectRequest', async () => {
    const cases = [
      { status: 503, code: 'AI_UNAVAILABLE', message: 'Provider unavailable.' },
      { status: 500, code: 'ANALYSIS_FAILED', message: 'Validation failed.' },
      { status: 400, code: 'VALIDATION_ERROR', message: 'Requirements required.' },
      { status: 499, code: 'REQUEST_CANCELLED', message: 'Cancelled.' },
    ];

    for (const tc of cases) {
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({ success: false, code: tc.code, message: tc.message }),
          { status: tc.status, headers: { 'Content-Type': 'application/json' } }
        );

      await assert.rejects(
        () =>
          analyzeProjectRequest({
            title: 'Test',
            requirements: 'Build a simple portfolio website.',
          }),
        (err) =>
          err instanceof BriefApiError &&
          err.code === 'HTTP_ERROR' &&
          err.status === tc.status &&
          err.serverCode === tc.code &&
          err.message === tc.message
      );
    }
  });

  it('handles malformed JSON error bodies and non-JSON error responses safely', async () => {
    globalThis.fetch = async () =>
      new Response('{broken-error-json', {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => analyzeProjectRequest({ requirements: 'Build a simple portfolio website.' }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'HTTP_ERROR' &&
        err.status === 502 &&
        err.serverCode === null &&
        /HTTP 502/.test(err.message)
    );

    globalThis.fetch = async () =>
      new Response('<html>Gateway Error</html>', {
        status: 503,
        headers: { 'Content-Type': 'text/html' },
      });

    await assert.rejects(
      () => analyzeProjectRequest({ requirements: 'Build a simple portfolio website.' }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'HTTP_ERROR' &&
        err.status === 503 &&
        err.serverCode === null
    );
  });

  it('classifies malformed JSON on HTTP 200 analyze response as INVALID_RESPONSE instead of NETWORK_ERROR', async () => {
    globalThis.fetch = async () =>
      new Response('{not-valid-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    await assert.rejects(
      () => analyzeProjectRequest({ requirements: 'Build a simple portfolio website.' }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'INVALID_RESPONSE' &&
        err.status === 200 &&
        /malformed JSON/i.test(err.message)
    );
  });

  it('preserves serverCode on briefsRequest (listBriefs) and saveBrief errors', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          code: 'DATABASE_UNAVAILABLE',
          message: 'Database offline.',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => listBriefs({ page: 1, limit: 10 }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'HTTP_ERROR' &&
        err.status === 503 &&
        err.serverCode === 'DATABASE_UNAVAILABLE' &&
        err.message === 'Database offline.'
    );

    await assert.rejects(
      () =>
        saveBrief({
          title: 'Test',
          originalRequest: 'Build a simple portfolio website.',
          analysis: {
            summary: 'Simple portfolio.',
            confirmed: [],
            unclear: [],
            missing: [],
            clarificationQuestions: [],
            deliverables: [],
          },
        }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'HTTP_ERROR' &&
        err.status === 503 &&
        err.serverCode === 'DATABASE_UNAVAILABLE' &&
        err.message === 'Database offline.'
    );
  });

  it('preserves serverCode on 404 responses even when apiBaseUrl is empty', async () => {
    globalThis.fetch = async () =>
      new Response(
        JSON.stringify({
          success: false,
          code: 'NOT_FOUND',
          message: 'Route not found.',
        }),
        { status: 404, headers: { 'Content-Type': 'application/json' } }
      );

    await assert.rejects(
      () => analyzeProjectRequest({ requirements: 'Build a simple portfolio website.' }),
      (err) =>
        err instanceof BriefApiError &&
        err.code === 'HTTP_ERROR' &&
        err.status === 404 &&
        err.serverCode === 'NOT_FOUND'
    );
  });
});
