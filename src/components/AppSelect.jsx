import Icon from './Icon';

/** Selector visual compartido. Sustituye los <select> nativos en formularios de la app. */
export default function AppSelect({ value, options, onChange, ariaLabel, className = '', disabled = false }) {
  const normalized = options.map((option) => (
    typeof option === 'string' || typeof option === 'number'
      ? { value: String(option), label: String(option) }
      : { value: String(option.value), label: option.label }
  ));
  const selected = normalized.find((option) => option.value === String(value)) || normalized[0];

  return (
    <details className={`group relative ${className}`}>
      <summary
        aria-label={ariaLabel}
        aria-disabled={disabled}
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm rounded border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary transition-colors hover:border-accent-gold/50 [&::-webkit-details-marker]:hidden ${disabled ? 'pointer-events-none opacity-50' : ''}`}
      >
        <span className="truncate">{selected?.label || 'Seleccionar'}</span>
        <Icon name="expand_more" size={18} className="shrink-0 text-accent-gold transition-transform group-open:rotate-180" />
      </summary>
      {!disabled && (
        <div className="absolute z-50 mt-xs max-h-72 w-full overflow-y-auto rounded-lg border border-outline/60 bg-surface-1 p-xxs shadow-xl">
          {normalized.map((option) => {
            const isSelected = option.value === String(value);
            return (
              <button
                key={option.value}
                type="button"
                onClick={(event) => {
                  onChange(option.value);
                  event.currentTarget.closest('details')?.removeAttribute('open');
                }}
                className={`flex min-h-10 w-full items-center justify-between gap-sm rounded px-sm text-left text-body-sm transition-colors ${isSelected ? 'bg-accent-gold/15 text-accent-gold' : 'text-text-primary hover:bg-surface-2'}`}
              >
                <span>{option.label}</span>
                {isSelected && <Icon name="check" size={16} className="shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </details>
  );
}
