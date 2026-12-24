import { useRef, useState } from 'react';
import Icon from '../Icon';
import { FEAT_DETAILS } from '../../data/featDetails';
import AppSelect from '../AppSelect';

const arrowClass = 'min-h-11 min-w-11 rounded-full border border-accent-gold/40 text-title-md text-accent-gold disabled:opacity-30';

export default function FeatPicker({ feats, value, ability, stats, onChange, onAbilityChange }) {
  const track = useRef(null);
  const [current, setCurrent] = useState(() => Math.max(0, feats.findIndex((feat) => feat.id === value)));
  const offset = (index) => {
    const list = track.current;
    return list.children[index].offsetLeft - list.children[0].offsetLeft;
  };
  const goTo = (index) => {
    setCurrent(index);
    track.current.scrollTo({ left: offset(index), behavior: 'smooth' });
  };
  // Al deslizar con el dedo, el contador sigue a la tarjeta más cercana.
  const syncCurrent = () => {
    const list = track.current;
    if (list.scrollLeft + list.clientWidth >= list.scrollWidth - 2) return setCurrent(feats.length - 1);
    const distances = feats.map((_, i) => Math.abs(offset(i) - list.scrollLeft));
    setCurrent(distances.indexOf(Math.min(...distances)));
  };

  return (
    <div role="group" aria-label="Nueva dote" className="mt-sm min-w-0">
      <div ref={track} onScroll={syncCurrent} className="flex snap-x snap-mandatory items-stretch gap-sm overflow-x-auto pb-xs">
        {feats.map((feat) => {
          const info = FEAT_DETAILS[feat.id];
          const selected = value === feat.id;
          const abilityOptions = feat.abilities?.[0] === 'any'
            ? ['fue','des','con','int','sab','car']
            : feat.abilities || [];
          const availableAbilities = abilityOptions.filter(key => Number(stats?.[key]) < 20);
          return (
            <article key={feat.id} aria-label={feat.name}
              className={`flex w-[88%] shrink-0 snap-start flex-col rounded-lg border-2 bg-surface-2 ${selected ? 'border-accent-gold' : 'border-outline/30'}`}>
              <header className="flex flex-col items-center gap-xs border-b border-accent-gold/30 p-md text-center">
                <span className={`flex h-14 w-14 items-center justify-center rounded-full border-2 border-accent-gold ${selected ? 'bg-accent-gold text-on-accent-gold' : 'text-accent-gold'}`}>
                  <Icon name={info?.icon || 'auto_awesome'} size={30} />
                </span>
                <h3 className="epic-heading text-title-md text-accent-gold">{feat.name}</h3>
                <p className="text-label-sm text-text-secondary">
                  Dote {feat.category === 'origin' ? 'de origen' : 'general'}. {info?.tag}
                </p>
              </header>
              <div className="flex flex-1 flex-col gap-sm p-md text-body-sm">
                {info?.req && <p className="text-semantic-warning">Requisito: {info.req}</p>}
                <dl className="flex flex-col gap-sm">
                  {(info?.b || [['Beneficio', feat.desc]]).map(([title, text]) => (
                    <div key={title} className="border-l-2 border-accent-gold/60 pl-sm">
                      <dt className="font-semibold text-accent-gold">{title}</dt>
                      <dd className="text-text-primary">{text}</dd>
                    </div>
                  ))}
                </dl>
                {feat.category === 'general' && feat.abilities?.length > 0 && feat.abilities[0] !== 'asi' && (
                  <p className="rounded bg-surface-1 p-sm text-text-secondary">
                    Mejora +1 en {feat.abilities.includes('any') ? 'una característica a tu elección' :
                      feat.abilities.map(key => ({fue:'Fuerza',des:'Destreza',con:'Constitución',int:'Inteligencia',sab:'Sabiduría',car:'Carisma'}[key])).join(' o ')}.
                  </p>
                )}
                {info?.asi && (
                  <p className="rounded bg-surface-1 p-sm text-semantic-warning">
                    También da +1 a {info.asi} (máximo 20). La app no lo suma sola: anótalo en tu ficha.
                  </p>
                )}
              </div>
              <div className="p-sm">
                {selected && feat.abilities?.[0] !== 'asi' && (
                  <AppSelect ariaLabel={'Característica que mejora con ' + feat.name}
                    value={ability || ''} options={[{value:'',label:availableAbilities.length ? 'Elige la característica +1' : 'No queda característica disponible'},
                      ...availableAbilities.map(key => ({value:key,label:{fue:'Fuerza',des:'Destreza',con:'Constitución',int:'Inteligencia',sab:'Sabiduría',car:'Carisma'}[key]}))]}
                    onChange={onAbilityChange} />
                )}
                <button type="button" aria-pressed={selected} onClick={() => onChange(feat.id)}
                  className={`min-h-11 w-full rounded font-semibold ${selected ? 'bg-accent-gold text-on-accent-gold' : 'border border-accent-gold text-accent-gold'}`}>
                  {selected ? 'Elegida' : 'Elegir ' + feat.name}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      <div className="mt-xs flex items-center justify-between">
        <button type="button" aria-label="Dote anterior" className={arrowClass} disabled={current <= 0} onClick={() => goTo(current - 1)}>‹</button>
        <span aria-live="polite" className="text-label-sm tabular-data text-text-secondary">{current + 1} de {feats.length}</span>
        <button type="button" aria-label="Dote siguiente" className={arrowClass} disabled={current >= feats.length - 1} onClick={() => goTo(current + 1)}>›</button>
      </div>
    </div>
  );
}
