import Icon from './Icon';

export default function EmptyState({
  icon = 'inbox',
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
  loading = false,
  tone = 'neutral',
}) {
  const isError = tone === 'error' && !loading;
  const frameTone = isError
    ? 'border-semantic-danger/35 bg-semantic-danger/5'
    : 'border-dashed border-outline/50 bg-surface-1';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      aria-busy={loading}
      aria-atomic="true"
      className={`flex flex-col gap-sm rounded-lg border ${frameTone} ${
        compact ? 'p-sm' : 'p-md sm:flex-row sm:items-center sm:justify-between sm:p-lg'
      }`}
    >
      <div className="flex min-w-0 items-start gap-sm">
        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border ${isError
          ? 'border-semantic-danger/25 bg-semantic-danger/10 text-semantic-danger'
          : 'border-accent-gold/25 bg-accent-gold/10 text-accent-gold'}`}>
          <Icon name={loading ? 'progress_activity' : isError ? 'warning' : icon} size={19} className={loading ? 'motion-safe:animate-spin' : ''} />
        </span>
        <div className="min-w-0">
          <h3 className={`text-body-md font-semibold leading-snug ${isError ? 'text-semantic-danger' : 'text-text-primary'}`}>{title}</h3>
          <p className={`mt-xs text-body-sm leading-relaxed ${isError ? 'text-text-primary' : 'text-text-secondary'}`}>{description}</p>
        </div>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-xs rounded border border-accent-gold/25 bg-surface-2 px-md text-label-sm font-semibold text-accent-gold transition-colors hover:border-accent-gold/50 hover:bg-surface-hover sm:w-auto"
        >
          {actionLabel}
          <Icon name="arrow_forward" size={17} />
        </button>
      )}
    </div>
  );
}
