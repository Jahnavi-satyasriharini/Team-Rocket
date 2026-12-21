/**
 * Lightweight constant-memory in-process observability counters.
 * Never stores raw user payloads, prompts, or credentials.
 */

function createDurationTracker() {
  return {
    count: 0,
    totalMs: 0,
    maxMs: 0,
  };
}

function recordDuration(tracker, ms) {
  const safeMs = Number.isFinite(ms) && ms >= 0 ? ms : 0;
  tracker.count += 1;
  tracker.totalMs += safeMs;
  if (safeMs > tracker.maxMs) {
    tracker.maxMs = safeMs;
  }
}

function snapshotDuration(tracker) {
  return {
    count: tracker.count,
    avgMs: tracker.count > 0 ? Number((tracker.totalMs / tracker.count).toFixed(2)) : 0,
    maxMs: Number(tracker.maxMs.toFixed(2)),
  };
}

const state = {
  httpRequests: 0,
  httpErrors: 0,
  httpDuration: createDurationTracker(),
  aiCalls: 0,
  aiErrors: 0,
  aiTimeouts: 0,
  aiRetries: 0,
  aiProviderDuration: createDurationTracker(),
  aiValidationDuration: createDurationTracker(),
  aiTotalDuration: createDurationTracker(),
};

export const metrics = {
  recordHttpRequest(durationMs, statusCode) {
    state.httpRequests += 1;
    if (statusCode >= 500) {
      state.httpErrors += 1;
    }
    recordDuration(state.httpDuration, durationMs);
  },

  recordAiAttempt() {
    state.aiCalls += 1;
  },

  recordAiProviderDuration(durationMs) {
    recordDuration(state.aiProviderDuration, durationMs);
  },

  recordAiValidationDuration(durationMs) {
    recordDuration(state.aiValidationDuration, durationMs);
  },

  recordAiTotalDuration(durationMs) {
    recordDuration(state.aiTotalDuration, durationMs);
  },

  recordAiRetry() {
    state.aiRetries += 1;
  },

  recordAiTimeout() {
    state.aiTimeouts += 1;
  },

  recordAiError() {
    state.aiErrors += 1;
  },

  getSnapshot() {
    const errorRate =
      state.aiCalls > 0 ? Number(((state.aiErrors / state.aiCalls) * 100).toFixed(1)) : 0;
    const timeoutRate =
      state.aiCalls > 0 ? Number(((state.aiTimeouts / state.aiCalls) * 100).toFixed(1)) : 0;
    const retryRate =
      state.aiCalls > 0 ? Number(((state.aiRetries / state.aiCalls) * 100).toFixed(1)) : 0;

    return {
      http: {
        requests: state.httpRequests,
        serverErrors: state.httpErrors,
        duration: snapshotDuration(state.httpDuration),
      },
      ai: {
        attempts: state.aiCalls,
        errors: state.aiErrors,
        timeouts: state.aiTimeouts,
        retries: state.aiRetries,
        errorRatePct: errorRate,
        timeoutRatePct: timeoutRate,
        retryRatePct: retryRate,
        providerDuration: snapshotDuration(state.aiProviderDuration),
        validationDuration: snapshotDuration(state.aiValidationDuration),
        totalDuration: snapshotDuration(state.aiTotalDuration),
      },
    };
  },

  reset() {
    state.httpRequests = 0;
    state.httpErrors = 0;
    state.httpDuration = createDurationTracker();
    state.aiCalls = 0;
    state.aiErrors = 0;
    state.aiTimeouts = 0;
    state.aiRetries = 0;
    state.aiProviderDuration = createDurationTracker();
    state.aiValidationDuration = createDurationTracker();
    state.aiTotalDuration = createDurationTracker();
  },
};
