import { APP_CONFIG } from '../config/env.js';
import { normalizeAnalysisResponse } from '../types/briefContract.js';

const SAFE_SERVER_CODE_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;

export class BriefApiError extends Error {
  /**
   * @param {string} message
   * @param {'NETWORK_ERROR' | 'TIMEOUT' | 'HTTP_ERROR' | 'INVALID_RESPONSE' | 'ABORTED'} code
   * @param {number | null} [status]
   * @param {string | null} [serverCode]
   */
  constructor(message, code, status = null, serverCode = null) {
    super(message);
    this.name = 'BriefApiError';
    this.code = code;
    this.status = status;
    this.serverCode =
      typeof serverCode === 'string' && SAFE_SERVER_CODE_PATTERN.test(serverCode.trim())
        ? serverCode.trim()
        : null;
  }
}

/**
 * Safely extracts a validated machine-readable backend error code and human-readable
 * message from a parsed JSON error body. Returns nulls/empty strings for malformed,
 * missing, or non-object payloads.
 *
 * @param {unknown} payload
 * @returns {{ serverCode: string | null, serverMessage: string }}
 */
export function extractServerErrorDetails(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { serverCode: null, serverMessage: '' };
  }

  const rawCode = typeof payload.code === 'string' ? payload.code.trim() : '';
  const serverCode = SAFE_SERVER_CODE_PATTERN.test(rawCode) ? rawCode : null;

  const serverMessage =
    typeof payload.message === 'string'
      ? payload.message
      : typeof payload.detail === 'string'
        ? payload.detail
        : typeof payload.error === 'string'
          ? payload.error
          : '';

  return { serverCode, serverMessage };
}

/**
 * Sends raw project requirements to the BriefReady backend for AI analysis.
 * Does not generate or fall back to fake/mock AI responses.
 *
 * @param {{ title?: string, requirements: string, signal?: AbortSignal }} params
 * @returns {Promise<import('../types/briefContract.js').BriefAnalysisResult>}
 */
export async function analyzeProjectRequest({ title = '', requirements, signal }) {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, APP_CONFIG.requestTimeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new BriefApiError('Analysis request was cancelled.', 'ABORTED');
    }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const response = await fetch(APP_CONFIG.analyzeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        title: title.trim() || null,
        requirements: requirements.trim(),
      }),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    if (!response.ok) {
      let errorBody = null;
      if (isJson) {
        try {
          errorBody = await response.json();
        } catch {
          errorBody = null;
        }
      }
      const { serverCode, serverMessage } = extractServerErrorDetails(errorBody);

      if (response.status === 404 && !APP_CONFIG.apiBaseUrl) {
        throw new BriefApiError(
          `The analysis endpoint (${APP_CONFIG.analyzeUrl}) is not connected yet. Configure VITE_API_BASE_URL in .env or enable the Vite proxy once the backend server is ready.`,
          'HTTP_ERROR',
          response.status,
          serverCode
        );
      }

      throw new BriefApiError(
        serverMessage ||
          `The backend returned HTTP ${response.status} while processing your request.`,
        'HTTP_ERROR',
        response.status,
        serverCode
      );
    }

    if (!isJson) {
      throw new BriefApiError(
        'The backend API responded with a non-JSON payload. Expected structured JSON analysis data.',
        'INVALID_RESPONSE',
        response.status
      );
    }

    let rawPayload;
    try {
      rawPayload = await response.json();
    } catch {
      throw new BriefApiError(
        'The backend API responded with malformed JSON. Expected structured JSON analysis data.',
        'INVALID_RESPONSE',
        response.status
      );
    }

    const normalized = normalizeAnalysisResponse(rawPayload);

    if (!normalized) {
      throw new BriefApiError(
        'The backend response did not match the expected BriefReady schema (confirmed, unclear, missing, clarificationQuestions, deliverables).',
        'INVALID_RESPONSE',
        response.status
      );
    }

    return normalized;
  } catch (error) {
    if (error instanceof BriefApiError) {
      throw error;
    }

    if (error?.name === 'AbortError') {
      if (timedOut) {
        throw new BriefApiError(
          `The analysis request timed out after ${Math.round(APP_CONFIG.requestTimeoutMs / 1000)} seconds. Please verify the backend service is running.`,
          'TIMEOUT'
        );
      }
      throw new BriefApiError('Analysis request was cancelled.', 'ABORTED');
    }

    throw new BriefApiError(
      `Unable to reach the BriefReady backend API at ${APP_CONFIG.analyzeUrl}. Start the backend server or configure VITE_API_BASE_URL once the API is available.`,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}

/**
 * Maps the analysed result to the exact fields accepted by the backend's
 * strict brief schemas. Values (IDs, evidence quotes, reasons, questions and
 * deliverable completion states) are passed through unchanged; only fields
 * the backend does not accept for a given item type are omitted.
 */
function buildSaveBriefPayload({ title, originalRequest, analysis }) {
  const source = analysis || {};

  return {
    title: typeof title === 'string' && title.trim() ? title.trim() : null,
    originalRequest: typeof originalRequest === 'string' ? originalRequest.trim() : '',
    summary: source.summary || '',
    confirmed: (source.confirmed || []).map((item) => ({
      id: item.id,
      title: item.title,
      details: item.details || '',
      category: item.category || '',
      evidence: item.evidence,
    })),
    unclear: (source.unclear || []).map((item) => ({
      id: item.id,
      title: item.title,
      details: item.details || '',
      category: item.category || '',
      evidence: item.evidence,
      reason: item.reason || '',
    })),
    missing: (source.missing || []).map((item) => ({
      id: item.id,
      title: item.title,
      details: item.details || '',
      category: item.category || '',
      reason: item.reason || '',
    })),
    clarificationQuestions: (source.clarificationQuestions || []).map((item) => ({
      id: item.id,
      question: item.question,
      context: item.context || '',
      priority: item.priority,
      relatedRequirementId: item.relatedRequirementId || '',
    })),
    deliverables: (source.deliverables || []).map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description || '',
      phase: item.phase || '',
      completed: Boolean(item.completed),
    })),
  };
}

/**
 * Saves an analysed project brief to the backend database via POST /api/briefs.
 * Uses the same API configuration, timeout, abort handling and error conventions
 * as analyzeProjectRequest.
 *
 * @param {{ title?: string, originalRequest: string, analysis: object, signal?: AbortSignal }} params
 * @returns {Promise<object>} The saved brief returned by the backend.
 */
export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `brief-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

// Shared JSON request helper for the /api/briefs CRUD endpoints. Mirrors the
// timeout/abort/error conventions of analyzeProjectRequest + saveBrief so the
// UI surfaces one consistent error shape (BriefApiError) everywhere.
async function briefsRequest({ method, path, body, signal, extraHeaders = {}, label = 'brief' }) {
  const url = `${APP_CONFIG.apiBaseUrl}${path}`;
  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, APP_CONFIG.requestTimeoutMs);
  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) { clearTimeout(timeoutId); throw new BriefApiError(`Request was cancelled.`, 'ABORTED'); }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }
  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...extraHeaders },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      signal: controller.signal,
    });
    const isJson = (response.headers.get('content-type') || '').includes('application/json');
    let payload = null;
    if (isJson) { try { payload = await response.json(); } catch { payload = null; } }
    if (!response.ok || payload?.success === false) {
      const { serverCode, serverMessage } = extractServerErrorDetails(payload);
      if (response.status === 404 && !APP_CONFIG.apiBaseUrl && method !== 'GET') {
        throw new BriefApiError(`The briefs endpoint (${url}) was not found. Check that the backend is running.`, 'HTTP_ERROR', response.status, serverCode);
      }
      throw new BriefApiError(serverMessage || `The backend returned HTTP ${response.status} while processing the ${label}.`, 'HTTP_ERROR', response.status, serverCode);
    }
    if (!payload || typeof payload.data !== 'object' || payload.data === null) {
      throw new BriefApiError(`The backend API responded without ${label} data.`, 'INVALID_RESPONSE', response.status);
    }
    return payload.data;
  } catch (error) {
    if (error instanceof BriefApiError) throw error;
    if (error?.name === 'AbortError') {
      if (timedOut) throw new BriefApiError(`Request timed out after ${Math.round(APP_CONFIG.requestTimeoutMs / 1000)} seconds.`, 'TIMEOUT');
      throw new BriefApiError('Request was cancelled.', 'ABORTED');
    }
    throw new BriefApiError(`Unable to reach the BriefReady backend API at ${url}.`, 'NETWORK_ERROR');
  } finally {
    clearTimeout(timeoutId);
    if (signal) signal.removeEventListener('abort', forwardAbort);
  }
}

export function listBriefs({ page = 1, limit = 10, search = '', signal } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (search?.trim()) params.set('search', search.trim());
  return briefsRequest({ method: 'GET', path: `/api/briefs?${params}`, signal, label: 'brief list' });
}

export function getBrief(id, { signal } = {}) {
  return briefsRequest({ method: 'GET', path: `/api/briefs/${encodeURIComponent(id)}`, signal, label: 'brief' });
}

export function updateBrief(id, updates, { expectedUpdatedAt, signal } = {}) {
  return briefsRequest({
    method: 'PATCH',
    path: `/api/briefs/${encodeURIComponent(id)}`,
    body: updates,
    signal,
    label: 'brief update',
    // Optimistic-concurrency guard supported by the backend (returns 409 on conflict).
    extraHeaders: expectedUpdatedAt ? { 'If-Unmodified-Since': expectedUpdatedAt } : {},
  });
}

export function deleteBrief(id, { signal } = {}) {
  return briefsRequest({ method: 'DELETE', path: `/api/briefs/${encodeURIComponent(id)}`, signal, label: 'brief deletion' });
}

export async function saveBrief({ title = '', originalRequest, analysis, signal, idempotencyKey }) {
  const saveUrl = `${APP_CONFIG.apiBaseUrl}/api/briefs`;
  const resolvedKey = idempotencyKey || createIdempotencyKey();
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, APP_CONFIG.requestTimeoutMs);

  const forwardAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      clearTimeout(timeoutId);
      throw new BriefApiError('Save request was cancelled.', 'ABORTED');
    }
    signal.addEventListener('abort', forwardAbort, { once: true });
  }

  try {
    const response = await fetch(saveUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        // Backend dedupes on this key, so a retried save cannot create a duplicate brief.
        'Idempotency-Key': resolvedKey,
      },
      body: JSON.stringify(buildSaveBriefPayload({ title, originalRequest, analysis })),
      signal: controller.signal,
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    let payload = null;
    if (isJson) {
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
    }

    if (!response.ok || !payload?.success) {
      const { serverCode, serverMessage } = extractServerErrorDetails(payload);

      if (response.status === 404 && !APP_CONFIG.apiBaseUrl) {
        throw new BriefApiError(
          `The briefs endpoint (${saveUrl}) was not found. Check that the backend is running and the Vite proxy targets its port.`,
          'HTTP_ERROR',
          response.status,
          serverCode
        );
      }

      throw new BriefApiError(
        serverMessage || `The backend returned HTTP ${response.status} while saving the brief.`,
        'HTTP_ERROR',
        response.status,
        serverCode
      );
    }

    if (!payload || typeof payload.data !== 'object' || payload.data === null) {
      throw new BriefApiError(
        'The backend API responded without the saved brief data.',
        'INVALID_RESPONSE',
        response.status
      );
    }

    return payload.data;
  } catch (error) {
    if (error instanceof BriefApiError) {
      throw error;
    }

    if (error?.name === 'AbortError') {
      if (timedOut) {
        throw new BriefApiError(
          `The save request timed out after ${Math.round(APP_CONFIG.requestTimeoutMs / 1000)} seconds. Please verify the backend service is running.`,
          'TIMEOUT'
        );
      }
      throw new BriefApiError('Save request was cancelled.', 'ABORTED');
    }

    throw new BriefApiError(
      `Unable to reach the BriefReady backend API at ${saveUrl} while saving the brief.`,
      'NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', forwardAbort);
    }
  }
}
