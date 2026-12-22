import { useId } from 'react';
import { SUBCLASSES } from '../../data/dndData';
import { subclassIntro } from '../../data/classAdvances';

export default function SubclassOptions({ name, value, onChange }) {
  const group = useId();
  return (
    <fieldset className="min-w-0" data-subclass={name}>
      <legend className="mb-xs font-semibold text-text-primary">Subclase de {name}</legend>
      <div className="grid gap-xs sm:grid-cols-2">
        {SUBCLASSES[name].map(option => (
          <label key={option} className={`flex cursor-pointer items-start gap-xs rounded-lg border p-sm
            focus-within:ring-2 focus-within:ring-accent-gold ${value === option
              ? 'border-accent-gold bg-accent-gold/10'
              : 'border-outline/50 bg-surface-2 hover:border-accent-gold/60'}`}>
            <input type="radio" className="mt-1 size-4 shrink-0 accent-accent-gold" name={group}
              aria-label={option} value={option} checked={value === option} onChange={() => onChange(option)} />
            <span className="min-w-0">
              <strong className="block text-accent-gold">{option}</strong>
              <span className="block text-body-sm text-text-secondary">{subclassIntro[option]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
