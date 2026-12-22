import { useMemo, useState } from 'react';
import Icon from './Icon';
import AppSelect from './AppSelect';
import BeginnerTip from './BeginnerTip';
import {
  JOURNAL_CATEGORIES,
  filterJournalEntries,
  matchJournalEntryReferences,
} from '../utils/personalJournal';

const TONE_CLASS = {
  gold: 'text-accent-gold',
  magic: 'text-semantic-magic',
  hp: 'text-semantic-hp',
};

export default function PersonalJournalPanel({
  entries = [],
  title = 'Diario personal',
  references = null,
}) {
  const list = useMemo(() => (Array.isArray(entries) ? entries : []), [entries]);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [selectedRef, setSelectedRef] = useState('');

  const referenceOptions = useMemo(() => {
    if (!references || typeof references !== 'object') return [];
    const options = [];
    const pushGroup = (label, values) => {
      for (const value of Array.isArray(values) ? values : []) {
        if (value) options.push({ value, label: `${label}: ${value}` });
      }
    };
    pushGroup('Sesión', references.sessions);
    pushGroup('Misión', references.quests);
    pushGroup('PNJ', references.characters);
    pushGroup('Lugar', references.places);
    return options;
  }, [references]);

  const visible = useMemo(
    () => filterJournalEntries(list, { category: filter, query, reference: selectedRef }),
    [list, filter, query, selectedRef],
  );

  const counts = list.reduce((acc, entry) => {
    if (JOURNAL_CATEGORIES[entry.category]) acc[entry.category] = (acc[entry.category] || 0) + 1;
    return acc;
  }, {});

  return (
    <details className="rounded-lg border-subtle bg-surface-1 px-md">
      <summary className="flex min-h-11 cursor-pointer list-none flex-wrap items-center gap-xs py-sm epic-heading text-title-md text-accent-gold">
        <span className="flex min-w-0 flex-1 items-center gap-xs">
          <Icon name="auto_stories" size={19} className="shrink-0" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{title} ({list.length})</span>
        </span>
        <span className="shrink-0 rounded-full bg-surface-2 px-xs py-0.5 text-label-sm font-sans font-semibold text-text-secondary">
          Registro de personaje
        </span>
      </summary>
      <div className="flex flex-col gap-sm pb-sm">
        <div className="flex items-start justify-between gap-sm">
          <p className="mt-xs text-label-sm text-text-secondary">
            Últimos 100 eventos presenciados mientras este personaje estaba presente. Se diferencia del «Diario del grupo», que permite escribir notas compartidas manualmente.
          </p>
          <BeginnerTip compact title="Diario personal vs diario del grupo">
            <p>Este registro guarda automáticamente escenas, pistas y relaciones públicas ocurridas en tu presencia. No incluye notas privadas del DM ni publica nada automáticamente.</p>
          </BeginnerTip>
        </div>
        <div className="grid grid-cols-1 gap-xs sm:grid-cols-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar en el diario…"
            aria-label="Buscar en el diario del personaje"
            className="min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
          />
          {referenceOptions.length > 0 && (
            <AppSelect
              ariaLabel="Filtrar por sesión, misión, personaje o lugar conocido"
              value={selectedRef}
              onChange={setSelectedRef}
              options={[{ value: '', label: 'Todas las referencias conocidas' }, ...referenceOptions]}
            />
          )}
        </div>
        <div className="flex flex-wrap gap-xs" role="group" aria-label="Filtrar diario personal">
          <button
            type="button"
            onClick={() => setFilter('all')}
            aria-pressed={filter === 'all'}
            className={`min-h-11 rounded-full border px-sm text-label-sm font-semibold ${
              filter === 'all'
                ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                : 'border-outline/40 bg-surface-2 text-text-secondary'
            }`}
          >
            Todo ({list.length})
          </button>
          {Object.entries(JOURNAL_CATEGORIES).map(([id, meta]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              aria-pressed={filter === id}
              className={`min-h-11 rounded-full border px-sm text-label-sm font-semibold ${
                filter === id
                  ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                  : 'border-outline/40 bg-surface-2 text-text-secondary'
              }`}
            >
              {meta.label} ({counts[id] || 0})
            </button>
          ))}
        </div>
        {visible.length > 0 ? (
          <ol className="flex max-h-72 flex-col gap-xs overflow-y-auto pr-1">
            {visible.map((entry) => {
              const meta = JOURNAL_CATEGORIES[entry.category] || JOURNAL_CATEGORIES.discovery;
              const matches = references ? matchJournalEntryReferences(entry, references) : [];
              return (
                <li key={entry.id} className="rounded bg-surface-2 px-sm py-xs [overflow-wrap:anywhere]">
                  <div className="flex flex-wrap items-center gap-xs">
                    <Icon name={meta.icon} size={15} className={TONE_CLASS[meta.tone] || TONE_CLASS.gold} />
                    <span className="text-label-sm font-semibold text-text-primary">{entry.title || meta.label}</span>
                    <span className="ml-auto text-label-sm text-text-muted">
                      {Number.isFinite(Date.parse(entry.createdAt))
                        ? new Date(entry.createdAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })
                        : ''}
                    </span>
                  </div>
                  <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{entry.text}</p>
                  {matches.length > 0 && (
                    <div className="mt-xs flex flex-wrap gap-1">
                      {matches.map((match) => (
                        <span
                          key={`${match.kind}-${match.value}`}
                          className="rounded-full bg-surface-1 px-xs py-0.5 text-label-sm text-accent-gold"
                        >
                          {match.label}: {match.value}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-label-sm text-text-muted">
            {list.length
              ? 'No hay entradas que coincidan con los filtros actuales.'
              : 'El diario se llenará con las pistas, escenas y relaciones públicas que descubra el grupo.'}
          </p>
        )}
      </div>
    </details>
  );
}
