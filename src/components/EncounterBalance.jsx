import { useMemo } from 'react';
import { balanceEncounter } from '../utils/encounterBalance';

const tones = {
  Trivial: 'text-text-secondary', Fácil: 'text-semantic-hp', Medio: 'text-accent-gold',
  Difícil: 'text-semantic-warning', Mortal: 'text-semantic-danger',
};

export default function EncounterBalance({ heroes, enemies }) {
  const { party, count, available, base, current, issue, tip } = useMemo(
    () => balanceEncounter(heroes, enemies), [heroes, enemies],
  );
  return (
    <div className="min-w-0 rounded-lg border-subtle bg-surface-2 p-sm text-label-sm text-text-secondary">
      <div className="flex flex-wrap items-center justify-between gap-xs" aria-live="polite">
        <span>Dificultad actual</span>
        <strong className={issue ? 'text-semantic-warning' : tones[current.difficulty]}>{issue || current.difficulty}</strong>
      </div>
      <p className="mt-xs">{available}/{party.length} pueden actuar · {count} {count === 1 ? 'enemigo' : 'enemigos'}</p>
      {tip && <p className="mt-xs">{tip}</p>}
      {!!party.length && !!count && (
        <details className="mt-xs">
          <summary className="cursor-pointer py-xs text-accent-gold">
            {issue ? 'Revisar grupo' : 'Por nivel · ' + base.difficulty + ' · ' + base.rawXp.toLocaleString('es-ES') + ' PX base'}
          </summary>
          {!issue && <p className="my-xs">{current.adjustedXp.toLocaleString('es-ES')} PX ajustados por cantidad de enemigos e integrantes capaces de actuar.</p>}
          {party.map((hero, i) => (
            <div key={i} className="border-t border-outline/30 py-xs">
              <strong className="text-text-primary">{hero.name} · Nv. {hero.level}</strong>
              <p>{hero.info}</p>
            </div>
          ))}
          <p className="mt-xs">Estimación orientativa. Los PG, espacios de conjuro por nivel, usos disponibles y condiciones ajustan la capacidad del grupo. Cada enemigo activo cuenta completo. El terreno y los futuros refuerzos quedan fuera. Los PX de recompensa se mantienen.</p>
        </details>
      )}
    </div>
  );
}
