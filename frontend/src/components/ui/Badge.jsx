const VARIANT_CLASSES = {
  navy: 'bg-navy-100 text-navy-800 border-navy-200',
  teal: 'bg-teal-50 text-teal-800 border-teal-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  rose: 'bg-rose-50 text-rose-800 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
  dark: 'bg-white/10 text-teal-200 border-white/15',
};

/**
 * Reusable pill badge component.
 * @param {{ children: import('react').ReactNode, variant?: keyof typeof VARIANT_CLASSES, className?: string }} props
 */
export function Badge({ children, variant = 'teal', className = '' }) {
  const tone = VARIANT_CLASSES[variant] || VARIANT_CLASSES.teal;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-wide ${tone} ${className}`}
    >
      {children}
    </span>
  );
}
