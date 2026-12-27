import { useEffect, useRef, useState } from 'react';
import { SectionHeader } from '../ui/SectionHeader.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { RequirementColumn } from './RequirementColumn.jsx';
import {
  IconCheck,
  IconCheckCircle,
  IconAlertTriangle,
  IconAlertCircle,
  IconCopy,
  IconPlus,
  IconClipboardCheck,
} from '../ui/Icons.jsx';

function formatSection(heading, items, formatItem) {
  const lines = items.length ? items.map((item) => `- ${formatItem(item)}`) : ['- None'];
  return `${heading}\n${lines.join('\n')}`;
}

function formatBriefForCopy(briefTitle, result) {
  const parts = [briefTitle];

  if (result.summary) {
    parts.push(result.summary);
  }

  parts.push(
    '',
    formatSection('CONFIRMED REQUIREMENTS', result.confirmed, (item) => {
      const details = item.details ? ` — ${item.details}` : '';
      return `${item.title}${details} (Evidence: ${item.evidence})`;
    }),
    '',
    formatSection('UNCLEAR REQUIREMENTS', result.unclear, (item) => {
      const details = item.details ? ` — ${item.details}` : '';
      const reason = item.reason ? ` | Why it's unclear: ${item.reason}` : '';
      return `${item.title}${details} (Evidence: ${item.evidence}${reason})`;
    }),
    '',
    formatSection('MISSING REQUIREMENTS', result.missing, (item) => {
      const details = item.details ? ` — ${item.details}` : '';
      const reason = item.reason ? ` (Why it's missing: ${item.reason})` : '';
      return `${item.title}${details}${reason}`;
    }),
    '',
    formatSection('CLARIFICATION QUESTIONS', result.clarificationQuestions, (item) => {
      const meta = [
        item.priority ? `Priority: ${item.priority}` : '',
        item.relatedRequirementId ? `Ref: ${item.relatedRequirementId}` : '',
      ]
        .filter(Boolean)
        .join(', ');
      const context = item.context ? ` — ${item.context}` : '';
      return `${item.question}${context}${meta ? ` [${meta}]` : ''}`;
    }),
    '',
    formatSection('DELIVERABLES CHECKLIST', result.deliverables, (item) => {
      const mark = item.completed ? '[x]' : '[ ]';
      const phase = item.phase ? ` [${item.phase}]` : '';
      const description = item.description ? ` — ${item.description}` : '';
      return `${mark} ${item.title}${phase}${description}`;
    })
  );

  return parts.join('\n');
}

export function RequirementsBoard({
  result,
  isLoading,
  projectTitle = '',
  onNewBrief,
  onSaveBrief,
  isSaving = false,
  saveFeedback = null,
  savedBriefId = null,
  isEditingTitle = false,
  onStartTitleEdit,
  onCancelTitleEdit,
}) {
  const hasAnalysis = Boolean(result);
  const isSaved = Boolean(savedBriefId);
  const [activeFilter, setActiveFilter] = useState('all');
  const [copyState, setCopyState] = useState(null); // { tone: 'success' | 'error', message: string } | null
  const copyTimerRef = useRef(null);

  useEffect(() => {
    setActiveFilter('all');
    setCopyState(null);
  }, [result]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const confirmedCount = result?.confirmed?.length ?? 0;
  const unclearCount = result?.unclear?.length ?? 0;
  const missingCount = result?.missing?.length ?? 0;
  const totalItems = hasAnalysis ? confirmedCount + unclearCount + missingCount : 0;

  const displayTitle = projectTitle.trim() || 'Project Brief';

  const columns = [
    {
      key: 'confirmed',
      variant: 'confirmed',
      title: 'Confirmed',
      subtitle: 'Clearly specified & ready',
      icon: IconCheckCircle,
      items: result?.confirmed ?? [],
      meterClass: 'bg-teal-600',
      dotClass: 'bg-teal-600',
      emptyTitle: 'Awaiting confirmed requirements',
      emptyDescription:
        'Unambiguous scope items, goals, and constraints returned by the AI API will appear here.',
    },
    {
      key: 'unclear',
      variant: 'unclear',
      title: 'Unclear',
      subtitle: 'Vague or ambiguous details',
      icon: IconAlertTriangle,
      items: result?.unclear ?? [],
      meterClass: 'bg-amber-500',
      dotClass: 'bg-amber-500',
      emptyTitle: 'Awaiting unclear items',
      emptyDescription:
        'Statements that need sharper definition, metrics, or stakeholder alignment will be listed here.',
    },
    {
      key: 'missing',
      variant: 'missing',
      title: 'Missing',
      subtitle: 'Key details not yet provided',
      icon: IconAlertCircle,
      items: result?.missing ?? [],
      meterClass: 'bg-rose-500',
      dotClass: 'bg-rose-500',
      emptyTitle: 'Awaiting missing requirements',
      emptyDescription:
        'Gaps such as timelines, target users, or success criteria detected by the backend will appear here.',
    },
  ];

  const filterTabs = [
    { key: 'all', label: 'All', count: totalItems },
    { key: 'confirmed', label: 'Confirmed', count: confirmedCount },
    { key: 'unclear', label: 'Unclear', count: unclearCount },
    { key: 'missing', label: 'Missing', count: missingCount },
  ];

  const visibleColumns =
    activeFilter === 'all'
      ? columns
      : columns.filter((column) => column.key === activeFilter);

  const scheduleCopyClear = () => {
    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = setTimeout(() => {
      setCopyState(null);
    }, 2800);
  };

  const handleCopyBrief = async () => {
    if (!result) return;
    const text = formatBriefForCopy(displayTitle, result);

    try {
      if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(text);
      setCopyState({ tone: 'success', message: 'Brief copied to clipboard.' });
    } catch {
      setCopyState({
        tone: 'error',
        message: 'Copy failed. Please select and copy the brief text manually.',
      });
    }
    scheduleCopyClear();
  };

  return (
    <section
      id="requirements"
      className="scroll-mt-20 border-y border-navy-100 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Requirements Breakdown"
          title="Confirmed, Unclear & Missing"
          description="Structured triage view designed to classify every part of an incoming project request once connected to the BriefReady analysis backend."
          action={
            <Badge variant={hasAnalysis ? 'teal' : 'slate'} className="px-3 py-1 tabular-nums">
              {hasAnalysis
                ? `${totalItems} ${totalItems === 1 ? 'item' : 'items'} classified`
                : 'Ready for API data'}
            </Badge>
          }
        />

        {/* Results Overview Card (shown when real API analysis data is available) */}
        {hasAnalysis && (
          <div className="mt-8 rounded-2xl border border-slate-200 bg-navy-50/45 p-5 shadow-card sm:p-6">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal-700">
                  Analysis Overview
                </p>
                <h3 className="mt-1 font-display text-xl font-bold tracking-tight text-navy-900 sm:text-2xl">
                  {displayTitle}
                </h3>
                {result.summary && (
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600">
                    {result.summary}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center lg:shrink-0">
                {onSaveBrief &&
                  (isSaved ? (
                    <>
                      <span
                        role="status"
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800 sm:w-auto"
                      >
                        <IconCheck className="h-4 w-4" aria-hidden="true" />
                        Saved
                      </span>
                      {isEditingTitle ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={onSaveBrief}
                          disabled={isSaving}
                          isLoading={isSaving}
                          className="w-full sm:w-auto"
                        >
                          {isSaving ? 'Saving update…' : 'Save Update'}
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={onStartTitleEdit}
                          disabled={isSaving}
                          className="w-full sm:w-auto"
                        >
                          Update
                        </Button>
                      )}
                      {isEditingTitle && onCancelTitleEdit && (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={onCancelTitleEdit}
                          disabled={isSaving}
                          className="w-full sm:w-auto"
                        >
                          Cancel
                        </Button>
                      )}
                    </>
                  ) : (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={onSaveBrief}
                      disabled={isSaving}
                      isLoading={isSaving}
                      className="w-full sm:w-auto"
                    >
                      {!isSaving && <IconClipboardCheck className="h-4 w-4" />}
                      {isSaving ? 'Saving...' : 'Save Brief'}
                    </Button>
                  ))}
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyBrief}
                  className="w-full sm:w-auto"
                >
                  {copyState?.tone === 'success' ? (
                    <IconCheck className="h-4 w-4 text-teal-700" />
                  ) : (
                    <IconCopy className="h-4 w-4" />
                  )}
                  {copyState?.tone === 'success' ? 'Copied' : 'Copy Brief'}
                </Button>
                {onNewBrief && (
                  <Button
                    type="button"
                    variant="navy"
                    size="sm"
                    onClick={onNewBrief}
                    className="w-full sm:w-auto"
                  >
                    <IconPlus className="h-4 w-4" />
                    New Brief
                  </Button>
                )}
              </div>
            </div>

            {copyState && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-3 text-xs font-medium ${
                  copyState.tone === 'success' ? 'text-teal-700' : 'text-rose-700'
                }`}
              >
                {copyState.message}
              </p>
            )}

            {saveFeedback && (
              <p
                role="status"
                aria-live="polite"
                className={`mt-2 text-xs font-medium ${
                  saveFeedback.tone === 'error'
                    ? 'text-rose-700'
                    : saveFeedback.tone === 'success'
                      ? 'text-teal-700'
                      : 'text-slate-600'
                }`}
              >
                {saveFeedback.message}
              </p>
            )}

            {/* Status Distribution Meter */}
            <div
              className="mt-5 flex h-3.5 w-full overflow-hidden rounded-full bg-slate-200/80"
              role="img"
              aria-label={`Requirements distribution: ${confirmedCount} confirmed, ${unclearCount} unclear, ${missingCount} missing out of ${totalItems} total`}
            >
              {totalItems > 0 &&
                columns.map((column) =>
                  column.items.length > 0 ? (
                    <span
                      key={column.key}
                      className={`${column.meterClass} h-full transition-all duration-300`}
                      style={{ flexGrow: column.items.length }}
                    />
                  ) : null
                )}
            </div>

            {/* Category Legend */}
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 sm:text-sm">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                {columns.map((column) => (
                  <span key={column.key} className="inline-flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${column.dotClass}`}
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold text-navy-900 tabular-nums">
                        {column.items.length}
                      </strong>{' '}
                      {column.title}
                    </span>
                  </span>
                ))}
              </div>

              <span className="font-medium text-slate-600 tabular-nums">
                {totalItems} {totalItems === 1 ? 'requirement' : 'requirements'} total
              </span>
            </div>
          </div>
        )}

        {/* Requirement Category Filters */}
        <div
          className="mt-6 flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter requirements by category"
        >
          {filterTabs.map((tab) => {
            const isActive = activeFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveFilter(tab.key)}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/25 sm:text-sm ${
                  isActive
                    ? 'border-navy-900 bg-navy-900 text-white'
                    : 'border-slate-300 bg-white text-navy-800 hover:border-teal-400 hover:bg-navy-50'
                }`}
              >
                <span>{tab.label}</span>
                {hasAnalysis && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-navy-50 text-navy-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Requirement Columns */}
        <div
          className={`mt-6 grid gap-6 ${
            activeFilter === 'all' ? 'lg:grid-cols-3' : 'grid-cols-1'
          }`}
        >
          {visibleColumns.map((column) => (
            <RequirementColumn
              key={column.key}
              variant={column.variant}
              title={column.title}
              subtitle={column.subtitle}
              icon={column.icon}
              items={column.items}
              hasAnalysis={hasAnalysis}
              isLoading={isLoading}
              emptyTitle={column.emptyTitle}
              emptyDescription={column.emptyDescription}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
