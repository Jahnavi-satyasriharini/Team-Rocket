const SIZE_CLASSES = {
  sm: 'h-10',
  md: 'h-12',
  lg: 'h-16 sm:h-20',
};

/**
 * Displays the official BriefReady logo image while preserving its native
 * aspect ratio (678x538) with no cropping, stretching, or distortion.
 *
 * @param {{ variant?: 'dark' | 'light', size?: 'sm' | 'md' | 'lg', showWordmark?: boolean, className?: string }} props
 */
export function BrandLogo({
  variant = 'dark',
  size = 'md',
  showWordmark = false,
  className = '',
}) {
  const isLight = variant === 'light';
  const heightClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const frameClass = isLight
    ? 'border border-white/15 bg-navy-950 shadow-md'
    : 'border border-navy-200/80 bg-navy-950 shadow-sm';

  return (
    <span className={`inline-flex items-center gap-3 select-none ${className}`}>
      <span className={`inline-flex shrink-0 items-center justify-center rounded-md p-0.5 ${frameClass}`}>
        <img
          src="/briefready-logo.jpeg"
          alt="BriefReady Logo"
          width="678"
          height="538"
          className={`${heightClass} w-auto max-w-full object-contain`}
        />
      </span>

      {showWordmark && (
        <span
          className={`font-display text-lg font-extrabold tracking-tight sm:text-xl ${
            isLight ? 'text-white' : 'text-navy-900'
          }`}
        >
          Brief<span className={isLight ? 'text-teal-300' : 'text-teal-600'}>Ready</span>
        </span>
      )}
    </span>
  );
}
