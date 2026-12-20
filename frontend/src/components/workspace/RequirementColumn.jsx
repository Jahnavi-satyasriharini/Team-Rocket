import { Badge } from '../ui/Badge.jsx';

const COLUMN_THEMES = {
  confirmed: {
    topBar: 'bg-teal-600',
    iconWrap: 'bg-teal-50 text-teal-700 border-teal-200',
    badge: 'teal',
    itemBorder: 'border-teal-100 hover:border-teal-200',
    emptyBorder: 'border-teal-200/70 bg-teal-50/35',
    evidenceBox: 'border-teal-300 bg-navy-50/70 text-navy-900',
    evidenceLabel: 'text-teal-800',
  },
  unclear: {
    topBar: 'bg-amber-500',
    iconWrap: 'bg-amber-50 text-amber-700 border-amber-200',
    badge: 'amber',
    itemBorder: 'border-amber-100 hover:border-amber-200',
    emptyBorder: 'border-amber-200/70 bg-amber-50/35',
    evidenceBox: 'border-navy-300 bg-navy-50/70 text-navy-900',
    evidenceLabel: 'text-navy-700',
    reasonBox: 'border-amber-300 bg-amber-50/60 text-amber-950',
    reasonLabel: 'text-amber-800',
  },
  missing: {
    topBar: 'bg-rose-500',
    iconWrap: 'bg-rose-50 text-rose-700 border-rose-200',
    badge: 'rose',
    itemBorder: 'border-rose-100 hover:border-rose-200',
    emptyBorder: 'border-rose-200/70 bg-rose-50/35',
    reasonBox: 'border-rose-300 bg-rose-50/60 text-rose-950',
    reasonLabel: 'text-rose-800',
  },
};

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Reusable card column for Confirmed, Unclear, or Missing requirements.
 */
export function RequirementColumn({
  variant = 'confirmed',
  title,
  subtitle,
  icon: Icon,
  items = [],
  hasAnalysis = false,
  isLoading = false,
  emptyTitle,
  emptyDescription,
}) {
  const theme = COLUMN_THEMES[variant] || COLUMN_THEMES.confirmed;

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-card">
      <div className={`h-1.5 w-full ${theme.topBar}`} aria-hidden="true" />

      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${theme.iconWrap}`}
          >
            <Icon className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-display text-base font-bold text-navy-900">{title}</h3>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        <Badge variant={hasAnalysis ? theme.badge : 'slate'} className="shrink-0 tabular-nums">
          {hasAnalysis ? items.length : '—'}
        </Badge>
      </div>

      <div className="flex flex-1 flex-col p-5">
        {isLoading ? (
          <div className="space-y-3" aria-label={`Loading ${title} requirements`}>
            <div className="h-16 animate-pulse rounded-xl bg-navy-50" />
            <div className="h-16 animate-pulse rounded-xl bg-navy-50" />
          </div>
        ) : hasAnalysis && items.length > 0 ? (
          <ul className="space-y-3.5">
            {items.map((item) => {
              const showEvidence =
                (variant === 'confirmed' || variant === 'unclear') &&
                hasText(item.evidence);
              const showReason =
                (variant === 'unclear' || variant === 'missing') &&
                hasText(item.reason);
              const reasonHeading =
                variant === 'missing' ? "Why it's missing" : "Why it's unclear";

              return (
                <li
                  key={item.id}
                  className={`rounded-xl border bg-white p-4 transition-colors ${theme.itemBorder}`}
                >
                  <p className="text-sm font-semibold leading-snug text-navy-900">
                    {item.title}
                  </p>

                  {hasText(item.details) && (
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                      {item.details}
                    </p>
                  )}

                  {showEvidence && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <p
                        className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${theme.evidenceLabel}`}
                      >
                        Original Request Evidence
                      </p>
                      <blockquote
                        className={`mt-1.5 rounded-r-lg border-l-2 px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${theme.evidenceBox}`}
                      >
                        {item.evidence}
                      </blockquote>
                    </div>
                  )}

                  {showReason && (
                    <div
                      className={
                        showEvidence
                          ? 'mt-3'
                          : 'mt-3 border-t border-slate-100 pt-3'
                      }
                    >
                      <p
                        className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${theme.reasonLabel}`}
                      >
                        {reasonHeading}
                      </p>
                      <p
                        className={`mt-1.5 rounded-r-lg border-l-2 px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${theme.reasonBox}`}
                      >
                        {item.reason}
                      </p>
                    </div>
                  )}

                  {hasText(item.category) && (
                    <div className="mt-3">
                      <Badge variant="slate" className="text-[11px] font-medium">
                        {item.category}
                      </Badge>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div
            className={`flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-8 text-center ${theme.emptyBorder}`}
          >
            <p className="text-sm font-semibold text-navy-900">
              {hasAnalysis ? `No ${title.toLowerCase()} items` : emptyTitle}
            </p>
            <p className="mt-1.5 max-w-[26ch] text-xs leading-relaxed text-slate-500">
              {hasAnalysis
                ? `The backend analysis did not return any ${title.toLowerCase()} requirements for this request.`
                : emptyDescription}
            </p>
          </div>
        )}
      </div>
    </article>
  );
}
