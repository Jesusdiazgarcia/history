import Icon from './Icon';

export default function BeginnerTip({ title = 'Consejo', children, action }) {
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
