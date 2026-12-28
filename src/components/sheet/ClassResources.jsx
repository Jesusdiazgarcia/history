import { addResource, resourceOptions } from '../../utils/classResources';
import { AnimatedValue } from '../GameArt';
import Icon from '../Icon';

export default function ClassResources({ char, update }) {
  const { available, eligible, unrelated, sneakDice, dice } = resourceOptions(char);
  const resources = char.resources || [];
  if (!available.length && !resources.length && !sneakDice) return null;
  const label = name => dice[name] ? name + ' · d' + dice[name] : name;
  const tracked = res => eligible.some(p => p.name === res.name || (p.legacy && p.legacy === res.name));

  const adjust = (index, delta) => update(c => ({
    ...c,
    resources: (c.resources || []).map((r, i) => i === index
      ? { ...r, current: Math.max(0, Math.min(r.max, r.current + delta)) } : r),
  }));
  const remove = index => update(c => ({ ...c, resources: (c.resources || []).filter((_, i) => i !== index) }));
  const row = (res, index) => (
    <div key={res.name + index} className="flex flex-wrap items-center justify-between gap-xs rounded bg-surface-2 border-subtle p-xs text-body-sm">
      <div className="min-w-0 flex-1 basis-40">
        <p className="font-semibold [overflow-wrap:anywhere]">{label(res.name)}</p>
        <p className="text-label-sm text-text-secondary">
          {res.recoverOne ? '+1 en descanso corto · Todo en largo'
            : res.resetOn === 'short' ? 'Descanso corto o largo' : 'Descanso largo'}
        </p>
      </div>
      <div className="flex items-center gap-1 tabular-data">
        <button type="button" aria-label={'Gastar ' + res.name} onClick={() => adjust(index, -1)}
          disabled={res.current <= 0} className="sheet-print-hide size-11 rounded bg-surface-1 disabled:opacity-50">−</button>
        <span className="px-1 font-bold text-accent-gold tabular-data">
          <AnimatedValue value={res.current}>{res.current}</AnimatedValue>/{res.max}
        </span>
        <button type="button" aria-label={'Recuperar ' + res.name} onClick={() => adjust(index, 1)}
          disabled={res.current >= res.max} className="sheet-print-hide size-11 rounded bg-surface-1 disabled:opacity-50">+</button>
        {!tracked(res) && <button type="button" onClick={() => remove(index)} aria-label={'Quitar ' + res.name}
          className="sheet-print-hide size-11 text-text-secondary hover:text-semantic-danger">×</button>}
      </div>
    </div>
  );

  return (
    <section aria-label="Recursos de clase" className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
      <h2 className="epic-heading text-title-md text-accent-gold">Recursos de clase</h2>
      {sneakDice > 0 && <p className="text-body-sm text-text-secondary">
        <strong className="text-text-primary">Ataque furtivo · {sneakDice}d6</strong>
        {' '}Una vez por turno si cumples los requisitos. No consume usos de descanso.
      </p>}
      {resources.map((r, i) => !unrelated.includes(r) && row(r, i))}
      {available.map(p => (
        <button key={p.name} type="button" onClick={() => update(c => addResource(c, p.name))}
          className="sheet-print-hide flex min-h-11 items-center gap-xs rounded border border-accent-gold/40 bg-accent-gold/5 p-xs text-left text-body-sm text-accent-gold hover:bg-accent-gold/10">
          <Icon name="add" size={18} /> Añadir {label(p.name)} ({p.max})
        </button>
      ))}
      {unrelated.length > 0 && <details>
        <summary className="cursor-pointer text-text-secondary">Otros recursos guardados ({unrelated.length})</summary>
        <p className="my-xs text-body-sm text-text-secondary">No corresponden a tus niveles de clase actuales. Puedes conservarlos o quitarlos.</p>
        {resources.map((r, i) => unrelated.includes(r) && row(r, i))}
      </details>}
    </section>
  );
}
