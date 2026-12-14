import Icon from './Icon';

export default function BeginnerTip({ title = 'Consejo', children, action, compact = false }) {
  if (compact) {
    return (
      <details className="group relative shrink-0">
        <summary
          aria-label={`Ver ayuda: ${title}`}
          title={`Ayuda: ${title}`}
          className="flex min-h-9 min-w-9 cursor-pointer list-none items-center justify-center rounded-full border border-accent-gold/45 bg-accent-gold/10 text-accent-gold hover:bg-accent-gold/20 [&::-webkit-details-marker]:hidden"
        >
          <Icon name="question_mark" size={16} />
        </summary>
        <aside className="absolute right-0 top-full z-50 mt-xs w-72 rounded-lg border border-accent-gold/35 bg-surface-1 p-sm shadow-xl sm:p-md">
          <div className="flex items-start gap-sm">
            <Icon name="lightbulb" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
            <div className="min-w-0 flex-1">
              <h3 className="text-label-lg font-semibold text-accent-gold">{title}</h3>
              <div className="mt-1 text-body-sm leading-relaxed text-text-secondary">{children}</div>
              {action && (
                <button
                  type="button"
                  onClick={action.onClick}
                  className="mt-xs inline-flex min-h-11 items-center gap-xs text-label-sm font-semibold text-accent-gold underline-offset-2 hover:underline"
                >
                  {action.label}
                  <Icon name="arrow_forward" size={15} />
                </button>
              )}
            </div>
          </div>
        </aside>
      </details>
    );
  }

  return (
    <aside className="rounded-lg border border-accent-gold/35 bg-accent-gold/5 p-sm sm:p-md">
      <div className="flex items-start gap-sm">
        <Icon name="lightbulb" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
        <div className="min-w-0 flex-1">
          <h3 className="text-label-lg font-semibold text-accent-gold">{title}</h3>
          <div className="mt-1 text-body-sm leading-relaxed text-text-secondary">{children}</div>
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="mt-xs inline-flex min-h-11 items-center gap-xs text-label-sm font-semibold text-accent-gold underline-offset-2 hover:underline"
            >
              {action.label}
              <Icon name="arrow_forward" size={15} />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
