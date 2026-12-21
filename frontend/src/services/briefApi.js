import { APP_CONFIG } from '../config/env.js';
import { normalizeAnalysisResponse } from '../types/briefContract.js';

export class BriefApiError extends Error {
  /**
   * @param {string} message
   * @param {'NETWORK_ERROR' | 'TIMEOUT' | 'HTTP_ERROR' | 'INVALID_RESPONSE' | 'ABORTED'} code
   * @param {number | null} [status]
   */
  constructor(message, code, status = null) {
    super(message);
    this.name = 'BriefApiError';
    this.code = code;
    this.status = status;
  }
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
      let serverMessage = '';
      if (isJson) {
        try {
          const errorBody = await response.json();
          serverMessage = errorBody?.message || errorBody?.detail || errorBody?.error || '';
        } catch {
          serverMessage = '';
        }
      }

      if (response.status === 404 && !APP_CONFIG.apiBaseUrl) {
        throw new BriefApiError(
          `The analysis endpoint (${APP_CONFIG.analyzeUrl}) is not connected yet. Configure VITE_API_BASE_URL in .env or enable the Vite proxy once the backend server is ready.`,
          'HTTP_ERROR',
          response.status
        );
      }

      throw new BriefApiError(
        serverMessage ||
          `The backend returned HTTP ${response.status} while processing your request.`,
        'HTTP_ERROR',
        response.status
      );
    }

    if (!isJson) {
      throw new BriefApiError(
        'The backend API responded with a non-JSON payload. Expected structured JSON analysis data.',
        'INVALID_RESPONSE',
        response.status
      );
    }

    const rawPayload = await response.json();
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
