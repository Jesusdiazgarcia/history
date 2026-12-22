import { useState } from 'react';
import { chooseSubclass, subclassChoices } from '../../utils/levelUp';
import SubclassOptions from './SubclassOptions';

function PendingChoice({ char, entry, update }) {
  const [choice, setChoice] = useState('');
  const [applyBonus, setApplyBonus] = useState(false);
  const { name, subclass } = entry;
  const preview = choice && chooseSubclass(char, name, choice, applyBonus);
  return (
    <details id={'subclase-' + name} open={!subclass} className="mb-md scroll-mt-[16rem] rounded-lg border border-accent-gold/40 bg-surface-1 p-md">
      <summary className="cursor-pointer font-semibold text-accent-gold">
        {subclass ? 'Revisar subclase' : 'Elegir subclase'} · {name} {entry.level}
      </summary>
      <p className="my-sm text-body-sm text-text-secondary">
        {subclass && 'La ficha tiene ' + subclass + '. Si se asignó por defecto, puedes corregirla aquí. '}
        Esta elección no consume PX ni hitos. Una vez guardada quedará fijada.
      </p>
      <SubclassOptions name={name} value={choice} onChange={value => {
        setChoice(value);
        setApplyBonus(false);
      }} />
      {subclass === 'Linaje Dracónido' && choice === subclass && (
        <label className="mt-sm flex min-h-11 cursor-pointer items-center gap-xs text-body-sm">
          <input type="checkbox" checked={applyBonus} onChange={e => setApplyBonus(e.target.checked)} />
          Aplicar los 3 PG y calcular la CA sin armadura. Marca esta opción solo si falta la bonificación en tu ficha.
        </label>
      )}
      {preview && <p aria-live="polite" className="mt-xs text-body-sm">
        {preview.hp.max !== char.hp.max && 'PG máximos ' + char.hp.max + ' → ' + preview.hp.max + '. '}
        {preview.ac !== char.ac && 'CA ' + char.ac + ' → ' + preview.ac + '. '}
        {preview.slots !== char.slots && 'Se actualizarán los espacios de conjuro.'}
      </p>}
      <div className="mt-sm flex flex-wrap gap-xs">
        <button type="button" disabled={!choice} className="min-h-11 rounded bg-accent-gold px-sm font-semibold text-on-accent-gold disabled:opacity-50"
          onClick={() => update(current => current.classLine === char.classLine && current.level === char.level
            ? chooseSubclass(current, name, choice, applyBonus) : current)}>
          Guardar subclase
        </button>
        <button type="button" className="min-h-11 px-sm text-text-secondary" onClick={event => {
          setChoice('');
          setApplyBonus(false);
          const panel = event.currentTarget.closest('details');
          panel.open = false;
          panel.querySelector('summary').focus();
        }}>Cancelar</button>
      </div>
    </details>
  );
}

export default function SubclassRecovery({ char, update }) {
  return subclassChoices(char).map(entry => (
    <PendingChoice key={char.id + char.classLine + entry.name} char={char} entry={entry} update={update} />
  ));
}
