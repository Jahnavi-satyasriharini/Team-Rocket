import { Badge } from '../ui/Badge.jsx';
import { IconCheck, IconClipboardCheck } from '../ui/Icons.jsx';

export function DeliverablesChecklist({
  deliverables = [],
  hasAnalysis = false,
  isLoading = false,
  onToggleDeliverable,
}) {
  const totalCount = deliverables.length;
  const completedCount = deliverables.filter((item) => item.completed).length;
  const progressPercent =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-teal-50/50 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white">
            <IconClipboardCheck className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-base font-bold text-navy-900 sm:text-lg">
              Deliverables Checklist
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Actionable outputs extracted from the structured brief
            </p>
          </div>
        </div>
        <Badge variant={hasAnalysis ? 'teal' : 'slate'} className="shrink-0 tabular-nums">
          {hasAnalysis ? `${completedCount}/${totalCount}` : '—'}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {isLoading ? (
          <div className="space-y-3" role="status" aria-label="Loading deliverables checklist">
            <span className="sr-only">Loading deliverables checklist…</span>
            <div className="h-14 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
            <div className="h-14 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
            <div className="h-14 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
          </div>
        ) : hasAnalysis && totalCount > 0 ? (
          <>
            <div className="mb-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-600">
                <span>
                  {completedCount} of {totalCount} done
                </span>
                <span className="tabular-nums text-navy-900">{progressPercent}%</span>
              </div>
              <div
                className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-valuenow={progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`${completedCount} of ${totalCount} deliverables complete`}
              >
                <div
                  className="h-full rounded-full bg-teal-600 transition-all duration-200"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <ul className="space-y-2.5">
              {deliverables.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onToggleDeliverable?.(item.id)}
                    aria-pressed={item.completed}
                    aria-label={`${item.completed ? 'Mark as incomplete' : 'Mark as complete'}: ${item.title}`}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-teal-500/20 ${
                      item.completed
                        ? 'border-teal-200 bg-teal-50/50'
                        : 'border-slate-200 bg-white hover:border-teal-200 hover:bg-navy-50/30'
                    }`}
                  >
                    <span
                      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        item.completed
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <IconCheck className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium leading-snug ${
                          item.completed
                            ? 'text-slate-500 line-through'
                            : 'text-navy-900'
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.description && (
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                          {item.description}
                        </p>
                      )}
                      {item.phase && (
                        <div className="mt-2">
                          <Badge variant="navy" className="text-[11px] font-medium">
                            {item.phase}
                          </Badge>
                        </div>
                      )}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-teal-200 bg-teal-50/35 px-5 py-10 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-teal-700 shadow-sm">
              <IconClipboardCheck className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-navy-900">
              {hasAnalysis
                ? 'No deliverables returned'
                : 'No deliverables listed yet'}
            </p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
              {hasAnalysis
                ? 'The backend analysis did not include deliverable items for this project request.'
                : 'Once connected to the backend API, trackable project deliverables will appear here as an interactive checklist.'}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
