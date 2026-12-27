import { useCallback, useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../config/env.js';
import {
  analyzeProjectRequest,
  saveBrief,
  updateBrief,
  listBriefs,
  getBrief,
  deleteBrief,
  createIdempotencyKey,
  BriefApiError,
} from '../services/briefApi.js';
import { normalizeAnalysisResponse } from '../types/briefContract.js';

/**
 * Identity of a saved analysis, for duplicate-save protection. Deliberately
 * excludes the editable project title and deliverable completion flags:
 * changing either after saving must PATCH the existing brief (preserving its
 * id and immutable originalRequest), never POST a duplicate. A genuinely new
 * analysis has a different signature and is saved with a fresh POST.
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

// Maps in-memory deliverables to the backend's update payload shape.
function toUpdateDeliverables(deliverables = []) {
  return deliverables.map((item) => ({
    id: item.id,
    title: item.title,
    description: item.description || '',
    phase: item.phase || '',
    completed: Boolean(item.completed),
  }));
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
  // Title-editing mode: entered via the board's Update button, exited only
  // after a successful PATCH (Save Update) or a fresh analysis/reset.
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [savedTitle, setSavedTitle] = useState(null); // last title confirmed persisted
  const savedTitleRef = useRef(null); // synchronous mirror for cancelTitleEdit
  const isEditingTitleRef = useRef(false);
  const [formResetKey, setFormResetKey] = useState(0);
  const [savedBriefs, setSavedBriefs] = useState([]);
  const [savedBriefsTotal, setSavedBriefsTotal] = useState(0);
  const [savedBriefsLoading, setSavedBriefsLoading] = useState(false);
  const [savedBriefsError, setSavedBriefsError] = useState(null);
  const [savedBriefsSearch, setSavedBriefsSearch] = useState('');
  const savedBriefsSearchRef = useRef('');

  const abortControllerRef = useRef(null);
  const isSubmittingRef = useRef(false);
  const isSavingRef = useRef(false);
  const savedSignatureRef = useRef(null);
  // Idempotency key for the current UNSAVED analysis. Generated once before
  // its first POST and retained across retries (incl. lost-response/network
  // failures) so the backend dedupes instead of creating a duplicate brief.
  // Cleared on successful save, replaced on a genuinely new analysis, and
  // cleared on form reset — never reused for a different analysis.
  const idempotencyKeyRef = useRef(null);
  const idempotencySigRef = useRef(null); // analysis signature the key belongs to
  const savedUpdatedAtRef = useRef(null);
  const savedBriefIdRef = useRef(null);
  const saveContextRef = useRef(0);
  // Latest result mirrored synchronously in a ref, so toggleDeliverable never
  // has to rely on a React state updater running synchronously to learn the
  // new deliverables. Every toggle derives from this ref and writes back to it.
  const resultRef = useRef(null);
  // Serialized PATCH queue for reviewable fields (title + deliverables).
  // Invariant: at most one PATCH in flight; savedUpdatedAtRef is only advanced
  // by the queue drainer after a successful response, so each request uses the
  // freshest If-Unmodified-Since value and rapid toggles cannot go stale (409).
  // There is no explicit job list: pendingTitleRef/pendingDeliverablesRef hold
  // the latest coalesced state, and drainUpdateQueue (below) is the only
  // sender. Awaiters (Save Update) wait on inFlightPromiseRef's promise.
  const updateInFlightRef = useRef(false);
  const pendingTitleRef = useRef(undefined); // string | null | undefined = nothing pending
  const pendingDeliverablesRef = useRef(null); // latest full array, coalesced
  const inFlightDrainRef = useRef(null); // ownership token of the running drain, or null
  const inFlightPromiseRef = useRef(null); // promise of the running drain (for joiners/awaiters)

  // Drain the update queue one PATCH at a time. Coalescing: while a PATCH is
  // in flight, newer toggles/title edits only update the pending refs; the
  // drainer re-reads them after each response, so the final DB state always
  // matches the latest UI state. On network/transient failure the pending
  // (unsynced) state is kept and retried on the next change/Save — never
  // silently dropped. On 409 we surface the conflict and stop, keeping the
  // pending state visible so the user can reload/retry.
  // Awaits the queue reaching quiescence (no PATCH in flight and no pending
  // changes left to send after a success, or a failure that stopped draining).
  // If a drain is already running, join it instead of returning early — this
  // is what makes Save Update race-safe. Resolves in all cases; callers check
  // pendingTitleRef to distinguish success from a retained-pending failure.
  const awaitDrainComplete = useCallback(async () => {
    // Loop until quiescent: each iteration awaits the currently running
    // drain's promise (inFlightPromiseRef). A success-continue drain may
    // start before this awaiter resumes, so the loop re-checks after every
    // wake-up. When the queue stops (drained, or failed with pending
    // retained) the promise ref is null and we return — deliberately WITHOUT
    // kicking off another drain, so a failure never auto-retries. Callers
    // that want a (re)try call drainUpdateQueue() explicitly first
    // (Save Update does), which registers the in-flight promise synchronously
    // before this loop observes it.
    while (inFlightPromiseRef.current) {
      await inFlightPromiseRef.current;
    }
  }, []);

  // NOTE: intentionally NOT an async function. An async wrapper would wrap
  // every return value in a fresh promise, breaking promise identity for
  // joiners (and for the ownership-token pattern below). Callers await the
  // returned drain promise directly; early-return paths return undefined.
  const drainUpdateQueue = useCallback(() => {
    if (updateInFlightRef.current) return inFlightPromiseRef.current;
    const briefId = savedBriefIdRef.current;
    if (!briefId) return;
    if (pendingTitleRef.current === undefined && pendingDeliverablesRef.current === null) return;

    updateInFlightRef.current = true;
    const context = saveContextRef.current;
    const toSendTitle = pendingTitleRef.current;
    const toSendDeliverables = pendingDeliverablesRef.current;
    const updates = {};
    if (toSendTitle !== undefined) updates.title = toSendTitle;
    if (toSendDeliverables !== null) updates.deliverables = toSendDeliverables;

    let succeeded = false;
    // Ownership token: created and registered synchronously BEFORE the async
    // body starts, so the body's finally can compare identity against
    // inFlightDrainRef reliably even if the fetch settles immediately.
    // (Comparing against the body's own promise was racy: the promise is
    // only assigned after the IIFE's synchronous prefix — including a
    // synchronously-throwing fetch — has already run.)
    const drainToken = {};
    inFlightDrainRef.current = drainToken;
    const thisDrain = (async () => {
    try {
      const updated = await updateBrief(briefId, updates, {
        expectedUpdatedAt: savedUpdatedAtRef.current || undefined,
      });
      succeeded = true;
      if (saveContextRef.current === context) {
        savedUpdatedAtRef.current = updated?.updatedAt ?? savedUpdatedAtRef.current;
        // Only clear what we actually sent; anything queued meanwhile stays pending.
        if (pendingTitleRef.current === toSendTitle) pendingTitleRef.current = undefined;
        if (pendingDeliverablesRef.current === toSendDeliverables) pendingDeliverablesRef.current = null;
        void loadSavedBriefs();
      }
    } catch (error) {
      const isConflict = error instanceof BriefApiError && error.status === 409;
      const isNotFound = error instanceof BriefApiError && error.status === 404;
      if (saveContextRef.current === context) {
        setSaveFeedback({
          tone: 'error',
          message: isConflict
            ? 'Your latest changes were not saved — this brief was modified elsewhere. Reload it before continuing.'
            : isNotFound
              ? 'Your latest changes were not saved — the saved brief could no longer be found.'
              : error instanceof Error
                ? `Could not sync your latest changes: ${error.message} Your changes are kept on screen and will be retried on the next change or Save.`
                : 'Could not sync your latest changes.',
        });
      }
      // All failure kinds (409, 404, network/transient) stop automatic
      // draining here: `succeeded` stays false, so the finally block below
      // will NOT re-enter the queue. Pending refs are retained untouched and
      // are retried only on an explicit subsequent user action (another
      // checklist toggle via enqueueBriefUpdate, or Save Update).
    } finally {
      // Identity ownership: only the drain that currently owns the in-flight
      // slot may release it. If resetSaveState ran while this PATCH was in
      // flight and a NEWER drain has since taken ownership, this stale drain
      // must touch neither flag — clearing them would let a third PATCH start
      // while the new brief's PATCH is still running.
      const isOwner = inFlightDrainRef.current === drainToken;
      if (isOwner) {
        updateInFlightRef.current = false;
        inFlightDrainRef.current = null;
        inFlightPromiseRef.current = null;
      }
      // Continue draining ONLY after a successful PATCH, and only if newer
      // edits arrived while this request was in flight. After any failure we
      // deliberately do not recurse — that was the infinite-retry loop.
      const hasPending =
        pendingTitleRef.current !== undefined || pendingDeliverablesRef.current !== null;
      // A stale (pre-reset) drain must not continue draining the NEW brief's
      // queue: ownership + context checks guard this. Awaiters are woken
      // implicitly — awaitDrainComplete awaits inFlightPromiseRef, which the
      // owner cleared above (or which a continuation drain replaces).
      if (isOwner && succeeded && saveContextRef.current === context && savedBriefIdRef.current && hasPending) {
        void drainUpdateQueue(); // registers a fresh ownership token + promise
      }
    }
    })();
    inFlightPromiseRef.current = thisDrain;
    return thisDrain;
  }, []);

  const enqueueBriefUpdate = useCallback(() => {
    void drainUpdateQueue();
  }, [drainUpdateQueue]);

  const resetSaveState = useCallback(() => {
    saveContextRef.current += 1;
    isSavingRef.current = false;
    savedSignatureRef.current = null;
    idempotencyKeyRef.current = null;
    idempotencySigRef.current = null;
    savedUpdatedAtRef.current = null;
    savedBriefIdRef.current = null;
    updateInFlightRef.current = false;
    pendingTitleRef.current = undefined;
    pendingDeliverablesRef.current = null;
    inFlightDrainRef.current = null;
    inFlightPromiseRef.current = null;
    isEditingTitleRef.current = false;
    setIsEditingTitle(false);
    savedTitleRef.current = null;
    setSavedTitle(null);
    setIsSaving(false);
    setSaveFeedback(null);
    setSavedBriefId(null);
  }, []);

  // Board "Update" button: enter title-editing mode only — no request is made.
  // App.jsx reacts to isEditingTitle by smooth-scrolling to and focusing the
  // existing title input. Save Update is handleSaveBrief below.
  const startTitleEdit = useCallback(() => {
    if (!savedBriefIdRef.current || isSavingRef.current) return;
    isEditingTitleRef.current = true;
    setIsEditingTitle(true);
    setSaveFeedback({ tone: 'info', message: 'Editing title — change it above, then click Save Update.' });
  }, []);

  const cancelTitleEdit = useCallback(() => {
    // Restore the last successfully persisted title in the existing input.
    // No PATCH is sent, and persisted checklist changes are untouched (only
    // the not-yet-sent pending title is discarded).
    isEditingTitleRef.current = false;
    setIsEditingTitle(false);
    setTitleState(savedTitleRef.current ?? '');
    pendingTitleRef.current = undefined;
    // Clear the stale "Editing title…" hint; keep any genuine error feedback
    // (e.g. a failed Save Update) visible so nothing is silently hidden.
    setSaveFeedback((prev) =>
      prev && prev.tone === 'info' && /Editing title/.test(prev.message) ? null : prev
    );
  }, []);

  const loadSavedBriefs = useCallback(async (searchOverride) => {
    const query =
      typeof searchOverride === 'string' ? searchOverride : savedBriefsSearchRef.current;
    setSavedBriefsLoading(true);
    setSavedBriefsError(null);
    try {
      const data = await listBriefs({ page: 1, limit: 12, search: query });
      setSavedBriefs(Array.isArray(data?.items) ? data.items : []);
      setSavedBriefsTotal(Number(data?.pagination?.total) || 0);
    } catch (error) {
      setSavedBriefsError(
        error instanceof Error
          ? error.message
          : 'Unable to load saved briefs right now.'
      );
    } finally {
      setSavedBriefsLoading(false);
    }
  }, []);

  const updateSavedBriefsSearch = useCallback((value) => {
    savedBriefsSearchRef.current = value;
    setSavedBriefsSearch(value);
  }, []);

  useEffect(() => {
    void loadSavedBriefs('');
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [loadSavedBriefs]);

  const setTitle = useCallback((value) => {
    setTitleState(value);
  }, []);

  const setRequirements = useCallback(
    (value) => {
      setRequirementsState(value);

      if (validationError) {
        const trimmedLength = value.trim().length;
        if (
          trimmedLength >= APP_CONFIG.minRequirementsLength &&
          value.length <= APP_CONFIG.maxRequirementsLength
        ) {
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

    if (requirements.length > APP_CONFIG.maxRequirementsLength) {
      const msg = `Please keep your project requirements within ${APP_CONFIG.maxRequirementsLength.toLocaleString()} characters so the request can be analysed reliably.`;
      setValidationError(msg);
      setStatus('error');
      setFeedback({
        tone: 'warning',
        title: 'Project requirements are too long',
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

      resultRef.current = analysis;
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
      resultRef.current = null;
      setResult(null);

      const isConnectivityIssue =
        error instanceof BriefApiError &&
        (error.code === 'NETWORK_ERROR' ||
          error.code === 'TIMEOUT' ||
          error.status === 404);

      const isTemporaryOutage =
        error instanceof BriefApiError &&
        !isConnectivityIssue &&
        (error.status === 429 || error.status === 503);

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

    // Identity of the analysis excludes the editable title and checklist
    // flags (see getAnalysisSignature), so a title-only or checklist-only
    // change after saving always PATCHes the existing brief — same id,
    // immutable originalRequest preserved — and never POSTs a duplicate.
    const signature = getAnalysisSignature(result);

    if (savedSignatureRef.current === signature && savedBriefIdRef.current) {
      isSavingRef.current = true;
      setIsSaving(true);
      pendingTitleRef.current = title.trim() || null;
      pendingDeliverablesRef.current = toUpdateDeliverables(result.deliverables);
      // Kick the queue (a no-op join if a checklist PATCH is already in
      // flight), then await FULL quiescence — never return early just because
      // the drain call found one already running.
      void drainUpdateQueue();
      try {
        await awaitDrainComplete();
        // Success only if the queue actually cleared the pending title. On a
        // transient/conflict failure the drainer keeps it pending and sets an
        // error feedback — stay in edit mode so no unsaved title is lost.
        if (pendingTitleRef.current !== undefined) {
          return false;
        }
        savedTitleRef.current = title.trim() || null;
        setSavedTitle(title.trim() || null);
        isEditingTitleRef.current = false;
        setIsEditingTitle(false);
        setSaveFeedback({ tone: 'success', message: 'Brief updated in the database.' });
        return true;
      } finally {
        isSavingRef.current = false;
        setIsSaving(false);
      }
    }

    isSavingRef.current = true;
    const context = saveContextRef.current;
    const originalRequest =
      typeof result.originalRequest === 'string' && result.originalRequest.trim()
        ? result.originalRequest
        : requirements;

    setIsSaving(true);
    setSaveFeedback({ tone: 'info', message: 'Saving brief to the database...' });

    // Retain ONE idempotency key per analysis signature: generate before the
    // first POST, reuse verbatim on every retry of this same analysis. A
    // different signature (genuinely new analysis) forces a fresh key, so a
    // key is never reused across different briefs.
    if (!idempotencyKeyRef.current || idempotencySigRef.current !== signature) {
      idempotencyKeyRef.current = createIdempotencyKey();
      idempotencySigRef.current = signature;
    }
    const idempotencyKey = idempotencyKeyRef.current;

    try {
      const saved = await saveBrief({ title, originalRequest, analysis: result, idempotencyKey });

      if (saveContextRef.current !== context) {
        return false;
      }

      savedSignatureRef.current = signature;
      // Save succeeded: the retained key has done its job. Clear it so it can
      // never be replayed for a later analysis; the next unsaved analysis
      // generates a fresh one (also enforced by signature mismatch above).
      if (idempotencySigRef.current === signature) {
        idempotencyKeyRef.current = null;
        idempotencySigRef.current = null;
      }
      savedUpdatedAtRef.current = saved?.updatedAt ?? null;
      savedBriefIdRef.current = saved?.id ?? null;
      pendingTitleRef.current = undefined;
      pendingDeliverablesRef.current = null;
      savedTitleRef.current = title.trim() || null;
      setSavedTitle(title.trim() || null);
      setSavedBriefId(saved?.id ?? null);
      setSaveFeedback({
        tone: 'success',
        message: 'Brief saved to the database.',
      });
      void loadSavedBriefs();
      return true;
    } catch (error) {
      if (saveContextRef.current !== context) {
        return false;
      }

      // Deliberately retain idempotencyKeyRef/idempotencySigRef here: the
      // POST may have reached the backend (lost response), so the next retry
      // of THIS analysis must replay the identical key for backend dedupe.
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
  }, [requirements, result, title, drainUpdateQueue, awaitDrainComplete]);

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
    resultRef.current = null;
    setResult(null);
    setLastSubmittedAt(null);
    setFormResetKey((previous) => previous + 1);
  }, [resetSaveState]);

  const toggleDeliverable = useCallback((deliverableId) => {
    // Derive the next state synchronously from resultRef (never from a React
    // state updater, which is not guaranteed to run synchronously), then
    // write it back to both the ref and React state.
    const previous = resultRef.current;
    if (!previous) return;
    const nextDeliverables = previous.deliverables.map((item) =>
      item.id === deliverableId ? { ...item, completed: !item.completed } : item
    );
    const next = { ...previous, deliverables: nextDeliverables };
    resultRef.current = next;
    setResult(next);

    // Persist through the serialized queue: rapid consecutive toggles
    // coalesce into pendingDeliverablesRef and are sent one PATCH at a time,
    // each with the freshest updatedAt. No duplicate POST is ever issued.
    if (savedBriefIdRef.current) {
      pendingDeliverablesRef.current = toUpdateDeliverables(nextDeliverables);
      enqueueBriefUpdate();
    }
  }, [enqueueBriefUpdate]);

  const openSavedBrief = useCallback(async (briefId) => {
    if (!briefId) return false;
    setSavedBriefsError(null);
    try {
      const doc = await getBrief(briefId);
      const normalized = normalizeAnalysisResponse(doc);
      if (!normalized) {
        setSavedBriefsError('The selected saved brief could not be parsed.');
        return false;
      }
      resetSaveState();
      setValidationError(null);
      setTitleState(doc.title ?? '');
      setRequirementsState(normalized.originalRequest || doc.originalRequest || '');
      resultRef.current = normalized;
      setResult(normalized);
      setStatus('success');
      setLastSubmittedAt(doc.updatedAt ? new Date(doc.updatedAt) : new Date());
      savedSignatureRef.current = getAnalysisSignature(normalized);
      savedUpdatedAtRef.current = doc.updatedAt ?? null;
      savedBriefIdRef.current = doc.id ?? briefId;
      savedTitleRef.current = doc.title ?? null;
      setSavedTitle(doc.title ?? null);
      setSavedBriefId(doc.id ?? briefId);
      setFeedback({
        tone: 'success',
        title: 'Saved brief loaded',
        message: 'Loaded from the database. Title edits and checklist toggles will sync automatically.',
      });
      setSaveFeedback({
        tone: 'success',
        message: 'Loaded from saved briefs.',
      });
      return true;
    } catch (error) {
      setSavedBriefsError(
        error instanceof Error
          ? error.message
          : 'Unable to open the selected saved brief.'
      );
      return false;
    }
  }, [resetSaveState]);

  const removeSavedBrief = useCallback(async (briefId) => {
    if (!briefId) return false;
    setSavedBriefsError(null);
    try {
      await deleteBrief(briefId);
      if (savedBriefIdRef.current === briefId) {
        resetSaveState();
      }
      await loadSavedBriefs();
      return true;
    } catch (error) {
      setSavedBriefsError(
        error instanceof Error
          ? error.message
          : 'Unable to delete the saved brief.'
      );
      return false;
    }
  }, [loadSavedBriefs, resetSaveState]);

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
    isEditingTitle,
    savedTitle,
    startTitleEdit,
    cancelTitleEdit,
    formResetKey,
    savedBriefs,
    savedBriefsTotal,
    savedBriefsLoading,
    savedBriefsError,
    savedBriefsSearch,
    setSavedBriefsSearch: updateSavedBriefsSearch,
    loadSavedBriefs,
    openSavedBrief,
    removeSavedBrief,
  };
}
