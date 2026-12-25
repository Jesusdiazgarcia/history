import { useRef, useState } from 'react';
import Icon from '../Icon';
import { FEAT_DETAILS } from '../../data/featDetails';

const arrowClass = 'min-h-11 min-w-11 rounded-full border border-accent-gold/40 text-title-md text-accent-gold disabled:opacity-30';
const abilities = [
  ['fue', 'Fuerza'], ['des', 'Destreza'], ['con', 'Constitución'],
  ['int', 'Inteligencia'], ['sab', 'Sabiduría'], ['car', 'Carisma'],
];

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
              </div>
              <div className="p-sm">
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
      {(() => {
        const feat = feats.find((item) => item.id === value);
        if (!feat || !feat.abilities?.length || feat.abilities[0] === 'asi') return null;
        const allowed = feat.abilities?.includes('any')
          ? abilities.map(([key]) => key)
          : feat.abilities || [];
        const choices = abilities.filter(([key]) => allowed.includes(key));
        return (
          <section aria-labelledby="feat-ability-heading" className="mt-md rounded-lg border border-accent-gold/45 bg-surface-2 p-md">
            <div className="mb-sm">
              <h3 id="feat-ability-heading" className="epic-heading text-title-md text-accent-gold">Elige la característica +1</h3>
              <p className="mt-1 text-label-sm text-text-secondary">{feat.name} permite mejorar una de estas características. El aumento se aplicará a tu ficha al subir de nivel.</p>
            </div>
            <div className="grid grid-cols-2 gap-xs sm:grid-cols-3">
              {choices.map(([key, label]) => {
                const score = Number(stats?.[key]);
                const atMaximum = score >= 20;
                const selected = ability === key;
                return (
                  <button key={key} type="button" aria-pressed={selected} disabled={atMaximum}
                    onClick={() => onAbilityChange(key)}
                    className={`flex min-h-14 items-center justify-between gap-xs rounded border px-sm py-xs text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-gold disabled:cursor-not-allowed disabled:opacity-50 ${selected ? 'border-accent-gold bg-accent-gold/15 text-accent-gold' : 'border-outline/40 bg-surface-1 text-text-primary hover:border-accent-gold/70'}`}>
                    <span className="text-body-sm font-semibold">{label}</span>
                    <span className="shrink-0 tabular-data text-body-sm text-text-secondary" aria-label={atMaximum ? `${label}, máximo 20` : `${label}, ${score} a ${score + 1}`}>
                      {Number.isFinite(score) ? atMaximum ? <>{score}<span className="pl-1 text-label-sm">máx.</span></> : <>{score}<span className="px-1 text-accent-gold">→</span>{score + 1}</> : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
            {choices.length === 0 && <p className="mt-sm text-label-sm text-semantic-warning">Esta dote no tiene una característica configurada para aumentar.</p>}
          </section>
        );
      })()}
    </div>
  );
}
