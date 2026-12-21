import { useState } from 'react';
import Icon from './Icon';
import { JOURNAL_CATEGORIES } from '../utils/personalJournal';

const TONE_CLASS = {
  gold: 'text-accent-gold',
  magic: 'text-semantic-magic',
  hp: 'text-semantic-hp',
};

export default function PersonalJournalPanel({ entries = [], title = 'Diario personal' }) {
  const list = Array.isArray(entries) ? entries : [];
  const [filter, setFilter] = useState('all');
  const visible = list.filter((entry) => filter === 'all' || entry.category === filter);

  const counts = list.reduce((acc, entry) => {
    if (JOURNAL_CATEGORIES[entry.category]) acc[entry.category] = (acc[entry.category] || 0) + 1;
    return acc;
  }, {});

  return (
    <details className="rounded-lg border-subtle bg-surface-1 px-md">
      <summary className="epic-heading cursor-pointer py-sm text-title-md text-accent-gold">
        <Icon name="auto_stories" size={19} /> {title} ({list.length})
      </summary>
      <div className="flex flex-col gap-sm pb-sm">
        <p className="mt-xs text-label-sm text-text-secondary">
          Últimos 100 eventos compartidos mientras este personaje estaba presente. El grupo puede consultar este diario.
        </p>
      <div className="flex flex-wrap gap-xs" role="group" aria-label="Filtrar diario personal">
        <button
          type="button"
          onClick={() => setFilter('all')}
          aria-pressed={filter === 'all'}
          className={`min-h-9 rounded-full border px-sm text-label-sm font-semibold ${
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
            className={`min-h-9 rounded-full border px-sm text-label-sm font-semibold ${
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
            return (
              <li key={entry.id} className="rounded bg-surface-2 px-sm py-xs">
                <div className="flex items-center gap-xs">
                  <Icon name={meta.icon} size={15} className={TONE_CLASS[meta.tone] || TONE_CLASS.gold} />
                  <span className="text-label-sm font-semibold text-text-primary">{entry.title || meta.label}</span>
                  <span className="ml-auto text-label-sm text-text-muted">
                    {Number.isFinite(Date.parse(entry.createdAt))
                      ? new Date(entry.createdAt).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })
                      : ''}
                  </span>
                </div>
                <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{entry.text}</p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-label-sm text-text-muted">
          {list.length
            ? 'No hay entradas de esta categoría.'
            : 'El diario se llenará con las pistas, escenas y relaciones que descubra el grupo.'}
        </p>
      )}
      </div>
    </details>
  );
}
