import { useState } from 'react';

export default function HealthAdjustment({ name, onChange }) {
  const [value, setValue] = useState('');
  const amount = Number(value);
  const valid = /^\d+$/.test(value) && Number.isSafeInteger(amount) && amount > 0;
  const apply = sign => {
    if (!valid) return;
    setValue('');
    onChange(sign * amount);
  };
  return <div role="group" aria-label={`Ajustar PG de ${name}`} className="mt-sm">
    <div className="flex flex-wrap items-center gap-xs">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-xs rounded border border-outline/50 bg-surface-1 px-sm text-label-sm text-text-secondary focus-within:border-accent-gold">
        PG
        <input type="text" inputMode="numeric" autoComplete="off" placeholder="0"
          aria-label={`Cantidad de PG para ${name}`} aria-invalid={!!value && !valid}
          className="min-w-0 w-full bg-transparent text-right text-text-primary tabular-data"
          value={value} onChange={e => setValue(e.target.value)} />
      </label>
      <button type="button" disabled={!valid} onClick={() => apply(-1)}
        className="min-h-11 rounded bg-semantic-danger/10 px-sm text-label-sm font-semibold text-semantic-danger disabled:opacity-60">
        Dañar
      </button>
      <button type="button" disabled={!valid} onClick={() => apply(1)}
        className="min-h-11 rounded bg-semantic-hp/10 px-sm text-label-sm font-semibold text-semantic-hp disabled:opacity-60">
        Curar
      </button>
    </div>
    {value && !valid && <p role="alert" className="mt-xs text-label-sm text-semantic-danger">Usa un número entero mayor que cero.</p>}
  </div>;
}
