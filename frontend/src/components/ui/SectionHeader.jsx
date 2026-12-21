/**
 * Reusable section header with eyebrow label, heading, and description.
 */
export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'left',
  action = null,
}) {
  const isCentered = align === 'center';

  return (
    <div
      className={`flex flex-col gap-4 ${
        isCentered
          ? 'items-center text-center'
          : 'sm:flex-row sm:items-end sm:justify-between'
      }`}
    >
      <div className={isCentered ? 'max-w-2xl' : 'max-w-2xl'}>
        {eyebrow && (
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal-700">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-3xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
