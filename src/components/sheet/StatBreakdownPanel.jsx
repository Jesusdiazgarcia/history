import Icon from '../Icon';
import BeginnerTip from '../BeginnerTip';
import { signed } from '../../utils/character';
import { buildCharacterStatBreakdown } from '../../utils/statBreakdown';

export default function StatBreakdownPanel({ char }) {
  const breakdown = buildCharacterStatBreakdown(char);
  if (!breakdown) return null;

  return (
    <details className="group rounded-lg border-subtle bg-surface-1 px-md">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm py-xs text-label-sm font-semibold text-accent-gold">
        <span className="flex items-center gap-xs">
          <Icon name="calculate" size={17} />
          Cómo se calculan mis estadísticas
        </span>
        <Icon name="expand_more" size={16} className="transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-sm pb-md text-label-sm">
        <div className="flex items-start justify-between gap-sm">
          <p className="text-text-secondary">
            Desglose real a partir de tus atributos, competencia, equipo y estados. Los valores manuales se marcan sin inventar bonificadores.
          </p>
          <BeginnerTip compact title="Valores manuales vs automáticos">
            <p>Si cambiaste la CA o los PG manualmente, la ficha respeta tu número y te avisa cuando no coincide con el cálculo automático.</p>
          </BeginnerTip>
        </div>

        <div className="grid grid-cols-1 gap-xs sm:grid-cols-2">
          <article className="rounded bg-surface-2 p-sm">
            <p className="font-semibold text-accent-gold">
              Clase de Armadura (CA): {breakdown.ac.total}
              {breakdown.ac.isManual && (
                <span className="ml-xs rounded bg-semantic-warning/15 px-1 py-0.5 text-semantic-warning">Manual</span>
              )}
            </p>
            {breakdown.ac.parts.length > 0 && (
              <p className="mt-xs text-text-primary">{breakdown.ac.parts.join(' · ')}</p>
            )}
            {breakdown.ac.notes.map((note, idx) => (
              <p key={idx} className="mt-xs text-text-secondary">{note}</p>
            ))}
          </article>

          <article className="rounded bg-surface-2 p-sm">
            <p className="font-semibold text-semantic-hp">
              Puntos de golpe máximos (PG): {breakdown.hp.total}
            </p>
            {breakdown.hp.parts.map((part, idx) => (
              <p key={idx} className="mt-xs text-text-secondary">{part}</p>
            ))}
          </article>

          {breakdown.exhaustion.level > 0 && <article className="rounded bg-surface-2 p-sm">
            <p className="font-semibold text-semantic-warning">Agotamiento {breakdown.exhaustion.level}/6</p>
            <p className="mt-xs text-text-secondary">−{breakdown.exhaustion.d20Penalty} a las pruebas de d20 · Velocidad actual {breakdown.exhaustion.speed.toLocaleString('es-ES')} m · Sin reducir los PG máximos.</p>
          </article>}

          <article className="rounded bg-surface-2 p-sm">
            <p className="font-semibold text-text-primary">
              Iniciativa: {signed(breakdown.initiative.total)}
            </p>
            <p className="mt-xs text-text-secondary">{breakdown.initiative.parts.join(' · ')}</p>
          </article>

          <article className="rounded bg-surface-2 p-sm">
            <p className="font-semibold text-text-primary">
              Bonificador de competencia: +{breakdown.proficiency.total}
            </p>
            <p className="mt-xs text-text-secondary">{breakdown.proficiency.parts.join(' · ')}</p>
          </article>
        </div>

        <details className="rounded bg-surface-2 px-sm">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between text-label-sm font-semibold text-text-primary">
            <span>Salvaciones ({breakdown.saves.length})</span>
            <Icon name="expand_more" size={16} />
          </summary>
          <ul className="grid grid-cols-1 gap-xs pb-sm sm:grid-cols-2">
            {breakdown.saves.map((save) => (
              <li key={save.key} className="rounded bg-surface-1 px-sm py-xs text-text-secondary">
                <strong className="text-text-primary">{save.name}:</strong> {save.formula}
                {save.autoFail && <span className="ml-xs text-semantic-danger">(Fallo automático)</span>}
                {!save.autoFail && save.mode === 'dis' && <span className="ml-xs text-semantic-warning">(Desventaja)</span>}
                {!save.autoFail && save.mode === 'adv' && <span className="ml-xs text-semantic-hp">(Ventaja)</span>}
              </li>
            ))}
          </ul>
        </details>

        <details className="rounded bg-surface-2 px-sm">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between text-label-sm font-semibold text-text-primary">
            <span>Habilidades ({breakdown.skills.length})</span>
            <Icon name="expand_more" size={16} />
          </summary>
          <ul className="grid grid-cols-1 gap-xs pb-sm sm:grid-cols-2">
            {breakdown.skills.map((skill) => (
              <li key={skill.key} className="rounded bg-surface-1 px-sm py-xs text-text-secondary">
                <strong className="text-text-primary">{skill.name}:</strong> {skill.formula} · Pasiva {skill.passive}
                {skill.mode === 'dis' && <span className="ml-xs text-semantic-warning">(Desventaja)</span>}
                {skill.mode === 'adv' && <span className="ml-xs text-semantic-hp">(Ventaja)</span>}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </details>
  );
}
