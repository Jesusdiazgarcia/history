import Icon from './Icon';

export default function SetupChecklist({ steps, title = 'Primeros pasos' }) {
  const done = steps.filter((step) => step.done).length;
  if (!steps.length || done === steps.length) return null;

  return (
    <div className="mt-md rounded-lg border border-outline/40 bg-surface-2/60 p-sm">
      <div className="flex items-center justify-between gap-sm">
        <p className="text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">{title}</p>
        <span className="text-label-sm tabular-data text-text-secondary">
          {done} de {steps.length}
        </span>
      </div>
      <ol className="mt-xs flex flex-col gap-xs">
        {steps.map((step) => (
          <li key={step.id}>
            <button
              type="button"
              disabled={step.done}
              onClick={step.onClick}
              className="flex min-h-11 w-full items-center gap-sm rounded px-xs text-left text-body-sm hover:bg-surface-hover disabled:cursor-default disabled:hover:bg-transparent"
            >
              <Icon
                name={step.done ? 'check_circle' : 'radio_button_unchecked'}
                size={18}
                className={`shrink-0 ${step.done ? 'text-semantic-hp' : 'text-accent-gold'}`}
              />
              <span className={step.done ? 'text-text-secondary line-through' : 'text-text-primary'}>
                {step.label}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
