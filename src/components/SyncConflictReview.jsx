import { useEffect, useRef, useState } from 'react';
import { SPELLS } from '../data/dndData';
import { PUBLIC_DM_TOPIC_KEYS } from '../utils/dmTopicState';

const fields = {
  backstory: 'Historia del personaje',
  sex: 'Sexo del personaje',
  preparedSpells: 'Conjuros preparados', favoriteSpells: 'Conjuros favoritos',
  'hp.current': 'PG actuales', 'hp.max': 'PG máximos', 'hp.temp': 'PG temporales',
  'coins.po': 'Oro', 'coins.pp': 'Plata', 'coins.pc': 'Cobre', 'coins.ppt': 'Platino',
  'coins.pe': 'Electro', conditions: 'Estados', inventory: 'Inventario', name: 'Nombre',
  exp: 'Experiencia', level: 'Nivel', notes: 'Notas', sharedNotes: 'Notas compartidas',
  sharedJournal: 'Diario', dmTopics: 'Notas del DM', playerInfo: 'Mesa', concentration: 'Concentración',
  slots: 'Ranuras', pactSlots: 'Ranuras de pacto', portrait: 'Retrato', characters: 'Personajes',
  director: 'Director', note: 'Nota', playerBoard: 'Tablero', sceneText: 'Texto de la escena',
  sceneTitle: 'Título de la escena', playerRecap: 'Resumen', sessionPrep: 'Preparación',
  summary: 'Resumen', session: 'Sesión', quests: 'Misiones', npcs: 'PNJ', title: 'Título',
};

function describePath(path, heroes) {
  const match = path.match(/^characters\[([^\]]+)\]\.?/);
  const name = match && heroes.find(hero => String(hero.id) === match[1])?.name;
  const field = path.replace(/^state\./, '').replace(/^characters\[[^\]]+\]\.?/, '');
  const label = Object.hasOwn(fields, field) ? fields[field] : field.split('.')
    .map(part => Object.hasOwn(fields, part) ? fields[part] : part).join(' › ');
  return [name || match?.[1], label || 'Ficha completa'].filter(Boolean).join(' · ');
}

function displayValue(value, path) {
  if (value === undefined) return 'Eliminado o ausente';
  if (value === null || value === '') return 'Vacío';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (Array.isArray(value) && /(?:preparedSpells|favoriteSpells)$/.test(path)) {
    return value.map(id => SPELLS.find(spell => spell.id === id)?.name ?? id).join(', ') || 'Ninguno';
  }
  if (typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,/i.test(value)) {
    return <img src={value} alt="Retrato de la ficha" className="max-h-28 max-w-full object-contain" />;
  }
  return typeof value === 'object' ? JSON.stringify(value, null, 2) : String(value);
}

export default function SyncConflictReview({ review, characters, onApply, onDismiss }) {
  const dialog = useRef(null);
  const [choices, setChoices] = useState([]);
  const { differences, scope } = review;
  const heroes = scope === 'campaign' ? [...characters, ...review.remote.characters] : [];
  const remaining = differences.length - choices.filter(Boolean).length;
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="sync-review-title" onCancel={onDismiss}
      className="m-auto w-[min(42rem,calc(100vw-1rem))] max-h-[90dvh] overflow-hidden rounded-lg border border-accent-gold/40 bg-surface-1 p-0 text-text-primary shadow-xl backdrop:bg-black/75">
      <div className="flex max-h-[88dvh] flex-col gap-sm p-md">
        <header>
          <h2 id="sync-review-title" className="epic-heading text-title-md text-accent-gold">
            {scope === 'private' ? 'Revisar notas privadas' : scope === 'topics' ? 'Revisar cambios de la mesa' : 'Revisar cambios de campaña'}
          </h2>
          <p className="mt-xs text-body-sm text-text-secondary">
            Elige qué valor conservar en cada cambio. Los demás se combinan automáticamente.
          </p>
        </header>
        <div className="min-h-0 space-y-md overflow-y-auto overscroll-contain p-1">
          {differences.map((item, index) => (
            <fieldset className="min-w-0" key={index}>
              <legend className="mb-xs text-label-lg font-semibold [overflow-wrap:anywhere]">
                {scope === 'topics' && (PUBLIC_DM_TOPIC_KEYS.includes(item.path.split('.')[0].split('[')[0]) ? 'Compartido · ' : 'Privado · ')}
                {describePath(item.path, heroes)}
              </legend>
              <div className="grid gap-xs sm:grid-cols-2">
                {['local', 'remote'].map(side => (
                  <label key={side} className={`min-w-0 cursor-pointer rounded border p-sm ${choices[index] === side
                    ? 'border-accent-gold bg-accent-gold/10' : 'border-outline/40 bg-surface-2'}`}>
                    <span className="flex items-center gap-xs text-label-sm font-semibold">
                      <input type="radio" name={`change-${index}`} checked={choices[index] === side}
                        onChange={() => setChoices(previous => {
                          const next = [...previous];
                          next[index] = side;
                          return next;
                        })} />
                      {side === 'local' ? 'Este dispositivo' : 'Servidor'}
                    </span>
                    <span className="mt-xs block max-h-40 overflow-auto whitespace-pre-wrap text-body-sm [overflow-wrap:anywhere]">
                      {displayValue(item[side], item.path)}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-xs border-t border-outline/40 pt-sm">
          <button type="button" className="min-h-11 px-sm text-body-sm" onClick={onDismiss}>Más tarde</button>
          <button type="button" disabled={remaining > 0}
            className="min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold disabled:opacity-60"
            onClick={() => onApply(review, choices)}>
            {remaining ? `Por elegir · ${remaining}` : 'Guardar y sincronizar'}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
