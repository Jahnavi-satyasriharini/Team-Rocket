import { IconSpinner } from './Icons.jsx';

const VARIANT_CLASSES = {
  primary:
    'bg-teal-600 text-white shadow-sm hover:bg-teal-700 focus-visible:ring-teal-500/40',
  navy:
    'bg-navy-900 text-white shadow-sm hover:bg-navy-800 focus-visible:ring-navy-500/40',
  secondary:
    'border border-slate-300 bg-white text-navy-900 hover:border-navy-300 hover:bg-navy-50 focus-visible:ring-teal-500/30',
  'outline-light':
    'border border-white/25 bg-white/5 text-white hover:bg-white/15 focus-visible:ring-teal-300/40',
  ghost:
    'text-navy-700 hover:bg-navy-100/70 hover:text-navy-900 focus-visible:ring-teal-500/30',
};

const SIZE_CLASSES = {
  sm: 'px-3.5 py-2 text-xs',
  md: 'px-5 py-2.5 text-sm',
  lg: 'px-6 py-3 text-sm sm:text-base',
};

/**
 * Reusable button with BriefReady variants and built-in loading state.
 */
export function Button({
  children,
  variant = 'primary',
  size = 'md',
  type = 'button',
  isLoading = false,
  disabled = false,
  className = '',
  ...props
}) {
  const variantClass = VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary;
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  return (
    <button
      type={type}
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-all duration-150 focus:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60 ${variantClass} ${sizeClass} ${className}`}
      {...props}
    >
      {isLoading && <IconSpinner className="h-4 w-4" />}
      {children}
    </button>
  );
}
