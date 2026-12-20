const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const rawEndpoint = (import.meta.env.VITE_ANALYZE_ENDPOINT || '/api/analyze').trim();
const normalizedEndpoint = rawEndpoint.startsWith('/') ? rawEndpoint : `/${rawEndpoint}`;

const parsedTimeout = Number(import.meta.env.VITE_REQUEST_TIMEOUT_MS);

export const APP_CONFIG = Object.freeze({
  appName: 'BriefReady',
  apiBaseUrl: rawBaseUrl,
  analyzeEndpoint: normalizedEndpoint,
  analyzeUrl: `${rawBaseUrl}${normalizedEndpoint}`,
  requestTimeoutMs:
    Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 30000,
  minRequirementsLength: 20,
});
