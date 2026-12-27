import { APP_CONFIG } from '../../config/env.js';
import { Button } from '../ui/Button.jsx';
import { SectionHeader } from '../ui/SectionHeader.jsx';
import { StatusBanner } from './StatusBanner.jsx';
import {
  IconCheckCircle,
  IconRotateCcw,
  IconSparkles,
} from '../ui/Icons.jsx';

const TITLE_MAX_LENGTH = 120;

const REQUIREMENTS_PLACEHOLDER =
  'Example: "We need a web app for our local clinic where patients can book appointments online and doctors can view their daily schedule. It should look modern, work well on mobile, and maybe send reminders. We hope to launch sometime next quarter."';

export function RequirementInputForm({
  title,
  onTitleChange,
  requirements,
  onRequirementsChange,
  isLoading,
  validationError,
  feedback,
  canReset,
  onDismissFeedback,
  onSubmit,
  onReset,
  titleInputRef,
  isEditingTitle = false,
}) {
  const trimmed = requirements.trim();
  const charCount = requirements.length;
  const trimmedLength = trimmed.length;
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const remainingChars = Math.max(0, APP_CONFIG.minRequirementsLength - trimmedLength);
  const exceedsMaximum = charCount > APP_CONFIG.maxRequirementsLength;
  const nearMaximum = charCount >= APP_CONFIG.maxRequirementsLength * 0.9;
  const meetsMinimum = trimmedLength >= APP_CONFIG.minRequirementsLength && !exceedsMaximum;
  const hasValidationError = Boolean(validationError);
  const showRetryAction = Boolean(
    feedback &&
      feedback.tone !== 'loading' &&
      feedback.tone !== 'success' &&
      feedback.tone !== 'warning' &&
      !hasValidationError &&
      !isLoading
  );

  const handleFormSubmit = (event) => {
    event.preventDefault();
    if (isLoading) return;
    onSubmit();
  };

  const handleKeyDown = (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      if (!isLoading) {
        onSubmit();
      }
    }
  };

  return (
    <section id="analyze" className="scroll-mt-24 py-14 sm:py-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Input Workspace"
          title="Paste your project requirements"
          description="Provide rough notes, emails, or client messages below. BriefReady sends your text directly to the configured analysis API to build a structured project brief."
        />

        <form
          onSubmit={handleFormSubmit}
          aria-busy={isLoading}
          className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card"
          noValidate
        >
          {/* Optional Project Title */}
          <div
            className={`border-b border-slate-100 bg-navy-50/50 px-5 py-4 transition-shadow sm:px-6 sm:py-5 ${
              isEditingTitle ? 'ring-4 ring-inset ring-teal-500/25' : ''
            }`}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="project-title"
                className="text-xs font-semibold uppercase tracking-[0.1em] text-navy-800"
              >
                Project Title{' '}
                <span className="font-normal normal-case tracking-normal text-slate-500">
                  (optional)
                </span>
              </label>
              {title.length > 0 && (
                <span className="text-[11px] tabular-nums text-slate-500">
                  {title.length}/{TITLE_MAX_LENGTH}
                </span>
              )}
            </div>

            <input
              ref={titleInputRef}
              id="project-title"
              type="text"
              value={title}
              onChange={(event) => onTitleChange(event.target.value)}
              disabled={isLoading}
              maxLength={TITLE_MAX_LENGTH}
              placeholder="e.g., Clinic Appointment Booking Portal"
              aria-describedby="project-title-hint"
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 placeholder:text-slate-400 transition-colors focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
            />
            <p id="project-title-hint" className="mt-1.5 text-xs text-slate-500">
              {isEditingTitle
                ? 'Editing the saved title — click Save Update on the brief above to PATCH the existing brief.'
                : 'Add a short name to identify this request when your brief is generated.'}
            </p>
          </div>

          {/* Main Requirements Input */}
          <div className="px-5 py-5 sm:px-6 sm:py-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor="project-requirements"
                className="text-sm font-semibold text-navy-900"
              >
                Project Requirements
              </label>
              <span className="hidden text-xs text-slate-500 sm:inline">
                Press{' '}
                <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy-700">
                  Ctrl
                </kbd>{' '}
                +{' '}
                <kbd className="rounded border border-slate-300 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy-700">
                  Enter
                </kbd>{' '}
                to analyze
              </span>
            </div>

            <p id="requirements-hint" className="mt-1 text-xs leading-relaxed text-slate-500">
              Include any goals, users, must-have features, timelines, or constraints you
              currently have. Rough or incomplete text is fine.
            </p>

            <textarea
              id="project-requirements"
              rows={10}
              value={requirements}
              onChange={(event) => onRequirementsChange(event.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isLoading}
              maxLength={APP_CONFIG.maxRequirementsLength}
              aria-invalid={hasValidationError}
              aria-describedby={
                hasValidationError
                  ? 'requirements-hint requirements-error requirements-meta'
                  : 'requirements-hint requirements-meta'
              }
              placeholder={REQUIREMENTS_PLACEHOLDER}
              className={`mt-3 min-h-[240px] w-full resize-y rounded-xl border bg-white px-4 py-3.5 text-sm leading-relaxed text-navy-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 sm:min-h-[280px] sm:px-5 sm:py-4 sm:text-[15px] ${
                hasValidationError
                  ? 'border-amber-400 focus:border-amber-500 focus:ring-amber-500/20'
                  : 'border-slate-300 focus:border-teal-500 focus:ring-teal-500/15'
              }`}
            />

            {hasValidationError && (
              <p
                id="requirements-error"
                className="mt-2 text-xs font-medium text-amber-800"
              >
                {validationError}
              </p>
            )}

            {/* Live Counters & Readiness Status */}
            <div
              id="requirements-meta"
              className="mt-3 flex flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-600 tabular-nums">
                <span>
                  <strong className="font-semibold text-navy-900">{wordCount}</strong>{' '}
                  {wordCount === 1 ? 'word' : 'words'}
                </span>
                <span className="text-slate-300" aria-hidden="true">
                  |
                </span>
                <span>
                  <strong
                    className={`font-semibold ${
                      exceedsMaximum
                        ? 'text-rose-700'
                        : nearMaximum
                          ? 'text-amber-700'
                          : 'text-navy-900'
                    }`}
                  >
                    {charCount.toLocaleString()}
                  </strong>
                  /{APP_CONFIG.maxRequirementsLength.toLocaleString()} characters
                </span>
              </div>

              {meetsMinimum ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-teal-700">
                  <IconCheckCircle className="h-3.5 w-3.5" />
                  Ready to analyze
                </span>
              ) : (
                <span className="font-medium text-slate-500 tabular-nums">
                  {trimmedLength === 0
                    ? `Minimum ${APP_CONFIG.minRequirementsLength} characters required`
                    : `${remainingChars} more ${
                        remainingChars === 1 ? 'character' : 'characters'
                      } needed`}
                </span>
              )}
            </div>

            {feedback && (
              <div className="mt-5">
                <StatusBanner
                  tone={feedback.tone}
                  title={feedback.title}
                  message={feedback.message}
                  onDismiss={onDismissFeedback}
                  actionLabel={showRetryAction ? 'Try Again' : ''}
                  onAction={showRetryAction ? onSubmit : null}
                />
              </div>
            )}

            {/* Form Actions */}
            <div className="mt-6 flex flex-col gap-4 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-slate-500 sm:max-w-sm">
                Results load strictly from the connected backend API. No mock or
                fabricated AI output is shown.
              </p>

              <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={onReset}
                  disabled={isLoading || !canReset}
                  className="w-full sm:w-auto"
                >
                  <IconRotateCcw className="h-4 w-4" />
                  Clear
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  isLoading={isLoading}
                  className="w-full shadow-md shadow-teal-900/10 hover:shadow-lg hover:shadow-teal-900/15 sm:w-auto sm:min-w-[228px]"
                >
                  {!isLoading && <IconSparkles className="h-4 w-4" />}
                  {isLoading ? 'Analyzing Requirements...' : 'Analyze Requirements'}
                </Button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
