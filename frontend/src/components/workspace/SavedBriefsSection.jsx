import { useState } from 'react';
import { Badge } from '../ui/Badge.jsx';
import { Button } from '../ui/Button.jsx';
import { SectionHeader } from '../ui/SectionHeader.jsx';
import { IconFolderOpen, IconRotateCcw, IconTrash } from '../ui/Icons.jsx';

function formatSavedDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Displays previously saved project briefs fetched from GET /api/briefs,
 * allowing users to reopen them after page refresh or delete them with inline confirmation.
 */
export function SavedBriefsSection({
  briefs = [],
  total = 0,
  isLoading = false,
  error = null,
  activeBriefId = null,
  search = '',
  onSearchChange,
  onRefresh,
  onOpenBrief,
  onDeleteBrief,
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    onRefresh?.(search);
  };

  const handleOpen = async (id) => {
    setBusyId(id);
    try {
      await onOpenBrief?.(id);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (id) => {
    setBusyId(id);
    try {
      await onDeleteBrief?.(id);
    } finally {
      setBusyId(null);
      setConfirmDeleteId(null);
    }
  };

  return (
    <section
      id="saved-briefs"
      className="scroll-mt-20 border-t border-navy-100 bg-white py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Persistence"
          title="Saved Briefs"
          description="Reopen previously analyzed briefs from the database after refreshing, track deliverable progress, or remove briefs you no longer need."
          action={
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge variant={total > 0 ? 'teal' : 'slate'} className="px-3 py-1 tabular-nums">
                {total} {total === 1 ? 'saved brief' : 'saved briefs'}
              </Badge>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onRefresh?.(search)}
                disabled={isLoading}
                isLoading={isLoading}
              >
                {!isLoading && <IconRotateCcw className="h-3.5 w-3.5" />}
                {isLoading ? 'Refreshing…' : 'Refresh'}
              </Button>
            </div>
          }
        />

        <form
          onSubmit={handleSearchSubmit}
          className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center"
        >
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange?.(event.target.value)}
            placeholder="Search saved briefs by title..."
            aria-label="Search saved briefs by title"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-navy-900 placeholder:text-slate-400 transition-colors focus:border-teal-500 focus:outline-none focus:ring-4 focus:ring-teal-500/15 sm:max-w-sm"
          />
          <Button type="submit" variant="navy" size="sm" disabled={isLoading}>
            Search
          </Button>
          {search && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onSearchChange?.('');
                onRefresh?.('');
              }}
              disabled={isLoading}
            >
              Clear search
            </Button>
          )}
        </form>

        <div className="mt-6">
          {error ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-5 py-4 text-sm text-amber-950">
              <p className="font-semibold">Saved briefs are currently unavailable</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/90">{error}</p>
            </div>
          ) : isLoading && briefs.length === 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading saved briefs">
              <div className="h-36 animate-pulse rounded-2xl bg-navy-50" />
              <div className="h-36 animate-pulse rounded-2xl bg-navy-50" />
              <div className="h-36 animate-pulse rounded-2xl bg-navy-50" />
            </div>
          ) : briefs.length > 0 ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {briefs.map((brief) => {
                const isActive = activeBriefId && brief.id === activeBriefId;
                const isConfirming = confirmDeleteId === brief.id;
                const isBusy = busyId === brief.id;
                const confirmedCount = brief.confirmed?.length ?? 0;
                const unclearCount = brief.unclear?.length ?? 0;
                const missingCount = brief.missing?.length ?? 0;
                const deliverables = brief.deliverables ?? [];
                const completedCount = deliverables.filter((d) => d.completed).length;

                return (
                  <li
                    key={brief.id}
                    className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-card transition-colors ${
                      isActive ? 'border-teal-400 ring-2 ring-teal-500/15' : 'border-slate-200 hover:border-teal-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold leading-snug text-navy-900 line-clamp-2">
                          {brief.title || 'Untitled Brief'}
                        </h3>
                        {isActive && (
                          <Badge variant="teal" className="shrink-0 text-[11px]">
                            Open
                          </Badge>
                        )}
                      </div>

                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-2">
                        {brief.summary || brief.originalRequest}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                        <Badge variant="teal">{confirmedCount} confirmed</Badge>
                        <Badge variant="amber">{unclearCount} unclear</Badge>
                        <Badge variant="rose">{missingCount} missing</Badge>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-100 pt-3">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                        <span>
                          {deliverables.length > 0
                            ? `${completedCount}/${deliverables.length} deliverables done`
                            : 'No deliverables'}
                        </span>
                        <span>{formatSavedDate(brief.updatedAt || brief.createdAt)}</span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => handleOpen(brief.id)}
                          disabled={isBusy}
                          isLoading={isBusy && !isConfirming}
                          className="flex-1"
                        >
                          {isActive ? 'Reload' : 'Open Brief'}
                        </Button>

                        {isConfirming ? (
                          <>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              onClick={() => handleConfirmDelete(brief.id)}
                              disabled={isBusy}
                              isLoading={isBusy}
                              className="border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            >
                              Delete
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isBusy}
                            >
                              Cancel
                            </Button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(brief.id)}
                            disabled={isBusy}
                            aria-label={`Delete brief ${brief.title || 'Untitled Brief'}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-500/20 disabled:opacity-50"
                          >
                            <IconTrash className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-navy-200 bg-navy-50/40 px-5 py-12 text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-navy-700 shadow-sm">
                <IconFolderOpen className="h-6 w-6" />
              </span>
              <p className="mt-4 text-sm font-semibold text-navy-900">
                {search ? 'No saved briefs match your search' : 'No saved briefs yet'}
              </p>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                {search
                  ? 'Try a different keyword or clear the search to view all saved briefs.'
                  : 'Analyze a project request above and click Save Brief to persist it here for later review.'}
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
