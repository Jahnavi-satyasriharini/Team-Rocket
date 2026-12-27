import { Badge } from '../ui/Badge.jsx';
import { IconHelpCircle } from '../ui/Icons.jsx';

// Priority tone: High needs attention (rose), Medium is advisory (amber),
// Low is informational (slate) — so a judge can scan urgency at a glance
// instead of reading every badge. Unknown values fall back to slate.
function priorityVariant(priority) {
  const key = String(priority || '').trim().toLowerCase();
  if (key === 'high') return 'rose';
  if (key === 'medium' || key === 'med') return 'amber';
  return 'slate';
}

function priorityLabel(priority) {
  const key = String(priority || '').trim().toLowerCase();
  if (key === 'high') return 'High priority';
  if (key === 'medium' || key === 'med') return 'Medium priority';
  if (key === 'low') return 'Low priority';
  return `${priority} priority`;
}

export function ClarificationQuestions({
  questions = [],
  hasAnalysis = false,
  isLoading = false,
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 bg-navy-50/50 px-5 py-4 sm:px-6">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-teal-300">
            <IconHelpCircle className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-base font-bold text-navy-900 sm:text-lg">
              Clarification Questions
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Follow-up questions to resolve unclear or missing scope
            </p>
          </div>
        </div>
        <Badge variant={hasAnalysis ? 'navy' : 'slate'} className="shrink-0 tabular-nums">
          {hasAnalysis ? questions.length : '—'}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        {isLoading ? (
          <div className="space-y-3" role="status" aria-label="Loading clarification questions">
            <span className="sr-only">Loading clarification questions…</span>
            <div className="h-16 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
            <div className="h-16 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
            <div className="h-16 animate-pulse rounded-xl bg-navy-50" aria-hidden="true" />
          </div>
        ) : hasAnalysis && questions.length > 0 ? (
          <ol className="space-y-3">
            {questions.map((item, index) => (
              <li
                key={item.id}
                className="flex items-start gap-3.5 rounded-xl border border-slate-200/80 bg-navy-50/30 p-4 transition-colors hover:border-teal-200 hover:bg-white"
              >
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-xs font-bold text-white tabular-nums">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug text-navy-900">
                    {item.question}
                  </p>
                  {item.context && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {item.context}
                    </p>
                  )}
                  {(item.priority || item.relatedRequirementId) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {item.priority && (
                        <Badge
                          variant={priorityVariant(item.priority)}
                          className="text-[11px] font-medium"
                        >
                          {priorityLabel(item.priority)}
                        </Badge>
                      )}
                      {item.relatedRequirementId && (
                        <Badge variant="navy" className="text-[11px] font-medium">
                          Ref: {item.relatedRequirementId}
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-navy-200 bg-navy-50/40 px-5 py-10 text-center">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-navy-700 shadow-sm">
              <IconHelpCircle className="h-5 w-5" />
            </span>
            <p className="mt-4 text-sm font-semibold text-navy-900">
              {hasAnalysis
                ? 'No clarification questions returned'
                : 'No questions generated yet'}
            </p>
            <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500">
              {hasAnalysis
                ? 'The backend analysis completed without additional follow-up questions.'
                : 'Once the backend AI endpoint is connected and analyzes a request, prioritized stakeholder questions will display here.'}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
