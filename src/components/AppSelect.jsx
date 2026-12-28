import Icon from './Icon';

/** Selector visual compartido. Sustituye los <select> nativos en formularios de la app. */
export default function AppSelect({ value, options, onChange, ariaLabel, className = '', disabled = false, placeholder }) {
  const normalized = options.map((option) => (
    typeof option === 'string' || typeof option === 'number'
      ? { value: String(option), label: String(option) }
      : { ...option, value: String(option.value), label: option.label }
  ));
  const selected = normalized.find((option) => option.value === String(value)) || (placeholder ? { label: placeholder } : normalized[0]);

  return (
    <details name="app-select" className={`group relative min-w-0 ${className}`}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary').focus();
      }}>
      <summary
        aria-label={ariaLabel}
        aria-disabled={disabled}
        onClick={event => { if (disabled) event.preventDefault(); }}
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm rounded border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary transition-colors hover:border-accent-gold/50 [&::-webkit-details-marker]:hidden ${disabled ? 'pointer-events-none opacity-50' : ''}`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-xs">
            {selected?.color && <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border border-black/20" style={{ backgroundColor: selected.color }} />}
            <span className="block truncate">{selected?.label || 'Seleccionar'}</span>
          </span>
          {selected?.description && <small className="block truncate text-label-sm text-text-secondary">{selected.description}</small>}
        </span>
        <Icon name="expand_more" size={18} className="shrink-0 text-accent-gold transition-transform group-open:rotate-180" />
      </summary>
      {!disabled && (
        <div className="relative z-40 mt-xs max-h-[min(18rem,42dvh)] w-full overflow-y-auto overscroll-contain rounded-lg border border-outline/60 bg-surface-1 p-xxs shadow-xl sm:absolute">
          {normalized.map((option) => {
            const isSelected = option.value === String(value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={(event) => {
                  const menu = event.currentTarget.closest('details');
                  menu.open = false;
                  menu.querySelector('summary').focus();
                  onChange(option.value);
                }}
                className={`flex min-h-11 w-full items-center justify-between gap-sm rounded px-sm py-xs text-left text-body-sm [overflow-wrap:anywhere] transition-colors ${isSelected ? 'bg-accent-gold/15 text-accent-gold' : 'text-text-primary hover:bg-surface-2'}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-xs">
                    {option.color && <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full border border-black/20" style={{ backgroundColor: option.color }} />}
                    <span className="block">{option.label}</span>
                  </span>
                  {option.description && <small className="block text-label-sm text-text-secondary">{option.description}</small>}
                </span>
                {isSelected && <Icon name="check" size={16} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </details>
  );
}
