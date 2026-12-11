import { useEffect, useState } from 'react';
import Icon from './Icon';
import { createRehearsalEntries, nextRehearsalTurn } from '../utils/rehearsal';
import { useGame } from '../context/GameContext';

const SCENE_CUES = [
  'Presentar la escena',
  'Dar entrada a los PNJ',
  'Revelar una pista',
  'Cerrar con una decisión o consecuencia',
];

export default function DmRehearsalModal({ scenario, characters, onClose }) {
  const { requestDiceRoll } = useGame();
  const [entries, setEntries] = useState([]);
  const [round, setRound] = useState(1);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [completedCues, setCompletedCues] = useState(() => SCENE_CUES.map(() => false));
  const isScene = scenario.type === 'scene';

  useEffect(() => {
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  const startEncounter = async () => {
    const nextEntries = createRehearsalEntries(characters, scenario.monsters, () => 0);
    if (!nextEntries.length) return;
    const roll = await requestDiceRoll({
      title: 'Iniciativa del ensayo',
      dice: nextEntries.map(() => 20),
    });
    if (!roll) return;
    const orderedEntries = nextEntries.map((entry, index) => ({
      ...entry,
      initiative: roll.rolls[index] + entry.initiativeBonus,
    })).sort((left, right) =>
      right.initiative - left.initiative || left.name.localeCompare(right.name, 'es'),
    );
    setEntries(orderedEntries);
    setRound(1);
    setActiveIndex(orderedEntries.length ? 0 : -1);
  };

  const advanceTurn = () => {
    const next = nextRehearsalTurn(round, activeIndex, entries.length);
    setRound(next.round);
    setActiveIndex(next.activeIndex);
  };

  const changePracticeHp = (entryId, delta) => {
    setEntries((current) => current.map((entry) => entry.id === entryId
      ? { ...entry, hp: Math.max(0, Math.min(entry.maxHp, entry.hp + delta)) }
      : entry));
  };

  const resetScene = () => setCompletedCues(SCENE_CUES.map(() => false));

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/75 p-sm sm:p-lg"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="rehearsal-title"
        className="my-auto w-full max-w-3xl rounded-xl border-ornate bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start justify-between gap-sm">
          <div>
            <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-magic">
              Ensayo aislado · nada se guardará
            </p>
            <h2 id="rehearsal-title" className="mt-xs epic-heading text-title-lg text-accent-gold">
              {scenario.title || 'Ensayo de sesión'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ensayo y descartar cambios"
            className="min-h-11 min-w-11 rounded bg-surface-2 text-text-secondary"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        {isScene ? (
          <div className="mt-md flex flex-col gap-md">
            {scenario.description && (
              <article className="rounded-lg bg-surface-2 p-md">
                <h3 className="text-label-lg font-semibold text-text-primary">Descripción pública</h3>
                <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{scenario.description}</p>
              </article>
            )}
            <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
              {[
                ['PNJ y facciones', scenario.npcs],
                ['Pistas', scenario.clues],
                ['Encuentro', scenario.encounter],
                ['Notas privadas', scenario.notes],
              ].filter(([, value]) => value).map(([label, value]) => (
                <article key={label} className="rounded-lg bg-surface-2 p-sm">
                  <h3 className="text-label-sm font-semibold text-accent-gold">{label}</h3>
                  <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{value}</p>
                </article>
              ))}
            </div>
            <div className="rounded-lg border-subtle bg-surface-2 p-sm">
              <div className="flex items-center justify-between gap-sm">
                <h3 className="text-label-lg font-semibold text-text-primary">Guion de ensayo</h3>
                <button type="button" onClick={resetScene} className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-text-secondary">
                  Reiniciar
                </button>
              </div>
              <ul className="mt-xs flex flex-col gap-xs">
                {SCENE_CUES.map((cue, index) => (
                  <li key={cue}>
                    <label className="flex min-h-11 items-center gap-sm rounded bg-surface-1 px-sm text-body-sm text-text-primary">
                      <input
                        type="checkbox"
                        checked={Boolean(completedCues[index])}
                        onChange={(event) => setCompletedCues((current) => current.map((value, cueIndex) =>
                          cueIndex === index ? event.target.checked : value))}
                      />
                      {cue}
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="mt-md flex flex-col gap-sm">
            <p className="text-body-sm text-text-secondary">
              Practica iniciativa, orden y ritmo de turnos con una copia temporal de la party y del borrador.
            </p>
            <div className="flex flex-wrap gap-xs">
              <button type="button" onClick={startEncounter} className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold">
                Tirar iniciativa de ensayo
              </button>
              <button type="button" onClick={advanceTurn} disabled={!entries.length} className="min-h-11 rounded bg-surface-2 px-md text-label-sm text-text-primary disabled:opacity-40">
                Siguiente turno · Ronda {round}
              </button>
              <button type="button" onClick={() => { setEntries([]); setActiveIndex(-1); setRound(1); }} className="min-h-11 rounded bg-surface-2 px-md text-label-sm text-text-secondary">
                Reiniciar ensayo
              </button>
            </div>
            {entries.length > 0 ? (
              <ol className="flex flex-col gap-xs">
                {entries.map((entry, index) => (
                  <li key={entry.id} className={`flex flex-wrap items-center gap-sm rounded p-sm ${
                    index === activeIndex ? 'border border-accent-gold/50 bg-accent-gold/10' : 'bg-surface-2'
                  }`}>
                    <span className="min-w-0 flex-1 text-body-sm font-semibold text-text-primary">
                      {entry.name}
                      <span className="ml-xs text-label-sm font-normal text-text-muted">
                        {entry.kind === 'hero' ? 'Héroe' : 'Criatura'}
                      </span>
                    </span>
                    <span className="text-label-sm text-accent-gold tabular-data">Inic. {entry.initiative}</span>
                    <span className="text-label-sm text-text-secondary tabular-data">{entry.hp}/{entry.maxHp} PG</span>
                    <div className="flex gap-xs">
                      <button type="button" onClick={() => changePracticeHp(entry.id, -1)} aria-label={`Restar 1 PG a ${entry.name}`} className="min-h-11 min-w-11 rounded bg-surface-1 text-text-primary">−</button>
                      <button type="button" onClick={() => changePracticeHp(entry.id, 1)} aria-label={`Sumar 1 PG a ${entry.name}`} className="min-h-11 min-w-11 rounded bg-surface-1 text-text-primary">+</button>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="rounded bg-surface-2 p-md text-body-sm text-text-muted">
                Inicia el ensayo para crear un orden temporal. Al cerrar, se descarta.
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
