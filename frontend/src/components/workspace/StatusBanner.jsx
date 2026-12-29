import {
  IconAlertCircle,
  IconAlertTriangle,
  IconCheckCircle,
  IconInfo,
  IconSpinner,
  IconX,
} from '../ui/Icons.jsx';

const TONE_CONFIG = {
  loading: {
    container: 'border-navy-200 bg-navy-50 text-navy-900',
    iconColor: 'text-teal-600',
    Icon: IconSpinner,
  },
  info: {
    container: 'border-teal-200 bg-teal-50 text-navy-900',
    iconColor: 'text-teal-700',
    Icon: IconInfo,
  },
  warning: {
    container: 'border-amber-200 bg-amber-50 text-amber-950',
    iconColor: 'text-amber-600',
    Icon: IconAlertTriangle,
  },
  error: {
    container: 'border-rose-200 bg-rose-50 text-rose-950',
    iconColor: 'text-rose-600',
    Icon: IconAlertCircle,
  },
  success: {
    container: 'border-teal-300 bg-teal-50 text-teal-950',
    iconColor: 'text-teal-700',
    Icon: IconCheckCircle,
  },
};

/**
 * Reusable accessible status banner for API connectivity, loading, validation, and results feedback.
 */
export function StatusBanner({
  tone = 'info',
  title,
  message,
  onDismiss,
  actionLabel = '',
  onAction = null,
}) {
  const config = TONE_CONFIG[tone] || TONE_CONFIG.info;
  const { Icon } = config;

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      aria-live="polite"
      className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm ${config.container}`}
    >
      <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${config.iconColor}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold leading-snug">{title}</p>}
        {message && (
          <p className={`${title ? 'mt-1' : ''} leading-relaxed opacity-90`}>
            {message}
          </p>
        )}
        {actionLabel && onAction && tone !== 'loading' && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={onAction}
              className="inline-flex items-center rounded-md border border-current/25 bg-white/80 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500/40"
            >
              {actionLabel}
            </button>
          </div>
        )}
      </div>
      {onDismiss && tone !== 'loading' && (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-md p-1 opacity-70 transition-opacity hover:opacity-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-navy-500/40"
          aria-label="Dismiss notification"
        >
          <IconX className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
