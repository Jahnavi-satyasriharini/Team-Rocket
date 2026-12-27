const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const rawEndpoint = (import.meta.env.VITE_ANALYZE_ENDPOINT || '/api/analyze').trim();
const normalizedEndpoint = rawEndpoint.startsWith('/') ? rawEndpoint : `/${rawEndpoint}`;

const parsedTimeout = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS);

export const APP_CONFIG = Object.freeze({
  appName: 'BriefReady',
  apiBaseUrl: rawBaseUrl,
  analyzeEndpoint: normalizedEndpoint,
  analyzeUrl: `${rawBaseUrl}${normalizedEndpoint}`,
  // Must stay above the backend request budget (default ~91s, capped at 120s)
  // so the browser does not abort before the backend can return its error/response.
  requestTimeoutMs:
    Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 150000,
  minRequirementsLength: 20,
  maxRequirementsLength: 20000,
});
