import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/env.js';
import { analyzeProjectRequest, saveBrief, BriefApiError } from '../services/briefApi.js';

/**
 * Identity of an analysed result for duplicate-save protection. Deliverable
 * completion flags are excluded so toggling checkboxes after saving still
 * counts as the same analysis and cannot create a second brief.
 */
function getAnalysisSignature(analysis) {
  return JSON.stringify({
    originalRequest: analysis.originalRequest ?? '',
    summary: analysis.summary ?? '',
    confirmed: analysis.confirmed ?? [],
    unclear: analysis.unclear ?? [],
    missing: analysis.missing ?? [],
    clarificationQuestions: analysis.clarificationQuestions ?? [],
    deliverables: (analysis.deliverables ?? []).map(({ completed, ...rest }) => rest),
  });
}

/**
 * Manages the lifecycle of submitting project requirements to the backend API
 * and displaying the returned structured brief.
 */
export function useBriefAnalysis() {
  const [title, setTitleState] = useState('');
  const [requirements, setRequirementsState] = useState('');
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'success' | 'error'
  const [validationError, setValidationError] = useState(null); // string | null
  const [feedback, setFeedback] = useState(null); // { tone, title, message } | null
  const [result, setResult] = useState(null);
  const [lastSubmittedAt, setLastSubmittedAt] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null); // { tone: 'success' | 'error' | 'info', message } | null
  const [savedBriefId, setSavedBriefId] = useState(null);
  const [formResetKey, setFormResetKey] = useState(0);

  const abortControllerRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const isSavingRef = useRef(false);
  const savedSignatureRef = useRef(null);
  const saveContextRef = useRef(0);

  const resetSaveState = useCallback(() => {
    saveContextRef.current += 1;
    isSavingRef.current = false;
    savedSignatureRef.current = null;
    setIsSaving(false);
    setSaveFeedback(null);
    setSavedBriefId(null);
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const setTitle = useCallback((value) => {
    setTitleState(value);
  }, []);

  const setRequirements = useCallback(
    (value) => {
      setRequirementsState(value);

      if (validationError) {
        const trimmedLength = value.trim().length;
        if (trimmedLength >= APP_CONFIG.minRequirementsLength) {
          setValidationError(null);
          setFeedback((prev) => (prev?.tone === 'warning' ? null : prev));
          setStatus((prev) => (prev === 'error' ? 'idle' : prev));
        }
      }
    },
    [validationError]
  );

  const submitAnalysis = useCallback(async () => {
    // Synchronous guard prevents accidental duplicate submits from rapid double-clicks
    // or repeated Ctrl+Enter presses before React flushes loading state.
    if (isSubmittingRef.current) {
      return false;
    }

    const trimmed = requirements.trim();

    if (!trimmed) {
      const msg =
        'Paste or type your project request before submitting it for AI analysis.';
      setValidationError(msg);
      setStatus('error');
      setFeedback({
        tone: 'warning',
        title: 'Project requirements are required',
        message: msg,
      });
      return false;
    }

    if (trimmed.length < APP_CONFIG.minRequirementsLength) {
      const remaining = APP_CONFIG.minRequirementsLength - trimmed.length;
      const msg = `Please enter at least ${APP_CONFIG.minRequirementsLength} characters (${remaining} more ${
        remaining === 1 ? 'character' : 'characters'
      } needed) so the backend can evaluate your project scope.`;
      setValidationError(msg);
      setStatus('error');
      setFeedback({
        tone: 'warning',
        title: 'Add a bit more detail',
        message: msg,
      });
      return false;
    }

    setValidationError(null);
    // A new analysis replaces the previous result, so any prior save state no longer applies.
    resetSaveState();
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    isSubmittingRef.current = true;

    setStatus('loading');
    setFeedback({
      tone: 'loading',
      title: 'Analyzing your project requirements',
      message: `Sending your request to ${APP_CONFIG.analyzeUrl}. Please wait while the backend responds.`,
    });

    try {
      const analysis = await analyzeProjectRequest({
        title,
        requirements: trimmed,
        signal: controller.signal,
      });

      setResult(analysis);
      setStatus('success');
      setLastSubmittedAt(new Date());
      setFeedback({
        tone: 'success',
        title: 'Analysis complete',
        message:
          'Your structured requirements, clarification questions, and deliverables checklist have been updated from the backend API.',
      });
      return true;
    } catch (error) {
      if (error instanceof BriefApiError && error.code === 'ABORTED') {
        return false;
      }

      setStatus('error');
      setResult(null);

      const isConnectivityIssue =
        error instanceof BriefApiError &&
        (error.code === 'NETWORK_ERROR' ||
          error.code === 'TIMEOUT' ||
          error.status === 404);

      const isTemporaryOutage =
        error instanceof BriefApiError &&
        !isConnectivityIssue &&
        (error.code === 'AI_UNAVAILABLE' ||
          error.status === 429 ||
          error.status === 503);

      setFeedback({
        tone: isConnectivityIssue || isTemporaryOutage ? 'info' : 'error',
        title: isConnectivityIssue
          ? 'Backend service unavailable'
          : isTemporaryOutage
            ? 'Analysis service temporarily unavailable'
            : 'Unable to complete analysis',
        message:
          error instanceof Error
            ? `${error.message} ${
                isConnectivityIssue
                  ? 'Your entered text has been preserved so you can try again once the backend is ready.'
                  : 'Your entered text has been preserved so you can try again.'
              }`
            : 'An unexpected error occurred while submitting your request. Your entered text has been preserved.',
      });
      return false;
    } finally {
      isSubmittingRef.current = false;
    }
  }, [requirements, title, resetSaveState]);

  const handleSaveBrief = useCallback(async () => {
    // Synchronous guards prevent rapid double-clicks from issuing duplicate POSTs.
    if (isSavingRef.current) {
      return false;
    }

    if (!result) {
      setSaveFeedback({
        tone: 'error',
        message: 'Run an analysis before saving a brief.',
      });
      return false;
    }

    const signature = getAnalysisSignature(result);
    if (savedSignatureRef.current === signature) {
      setSaveFeedback({
        tone: 'info',
        message: 'This analysis has already been saved.',
      });
      return false;
    }

    isSavingRef.current = true;
    const context = saveContextRef.current;
    const originalRequest =
      typeof result.originalRequest === 'string' && result.originalRequest.trim()
        ? result.originalRequest
        : requirements;

    setIsSaving(true);
    setSaveFeedback({ tone: 'info', message: 'Saving brief to the database...' });

    try {
      const saved = await saveBrief({ title, originalRequest, analysis: result });

      if (saveContextRef.current !== context) {
        return false;
      }

      savedSignatureRef.current = signature;
      setSavedBriefId(saved?.id ?? null);
      setSaveFeedback({
        tone: 'success',
        message: 'Brief saved to the database.',
      });
      return true;
    } catch (error) {
      if (saveContextRef.current !== context) {
        return false;
      }

      setSaveFeedback({
        tone: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Unable to save the brief. Please try again.',
      });
      return false;
    } finally {
      if (saveContextRef.current === context) {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    }
  }, [requirements, result, title]);

  const clearFeedback = useCallback(() => {
    setFeedback(null);
    setValidationError(null);
    if (status === 'error') {
      setStatus('idle');
    }
  }, [status]);

  const resetForm = useCallback(() => {
    abortControllerRef.current?.abort();
    isSubmittingRef.current = false;
    resetSaveState();
    setTitleState('');
    setRequirementsState('');
    setValidationError(null);
    setStatus('idle');
    setFeedback(null);
    setResult(null);
    setLastSubmittedAt(null);
    setFormResetKey((previous) => previous + 1);
  }, [resetSaveState]);

  const toggleDeliverable = useCallback((deliverableId) => {
    setResult((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        deliverables: previous.deliverables.map((item) =>
          item.id === deliverableId ? { ...item, completed: !item.completed } : item
        ),
      };
    });
  }, []);

  const canReset = Boolean(title || requirements || feedback || result);

  return {
    title,
    setTitle,
    requirements,
    setRequirements,
    status,
    isLoading: status === 'loading',
    validationError,
    feedback,
    clearFeedback,
    result,
    lastSubmittedAt,
    canReset,
    submitAnalysis,
    resetForm,
    toggleDeliverable,
    handleSaveBrief,
    isSaving,
    saveFeedback,
    savedBriefId,
    formResetKey,
  };
}
