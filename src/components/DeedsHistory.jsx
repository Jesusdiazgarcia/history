import Icon from './Icon';
import { DEED_TYPES, summarizeDeeds } from '../utils/deeds';

const TONE_CLASS = {
  danger: 'text-semantic-danger',
  gold: 'text-accent-gold',
  hp: 'text-semantic-hp',
  magic: 'text-semantic-magic',
};

const formatAmount = (value) => Number(value).toLocaleString('es-ES');

export default function DeedsHistory({ deeds = [], compact = false }) {
  const list = Array.isArray(deeds) ? deeds : [];
  const summary = summarizeDeeds(list);
  const stats = [
    ['Daño', summary.damage],
    ['Curación', summary.healing],
    ['Decisivos', summary.decisive],
    ['Rescates', summary.rescues],
    ['Asistencias', summary.assists],
    ['Momentos', summary.great],
  ];

  return (
    <details className={`rounded-lg border-subtle bg-surface-1 ${compact ? 'px-sm' : 'px-md'}`}>
      <summary className="epic-heading cursor-pointer py-sm text-title-md text-accent-gold">
        <Icon name="emoji_events" size={19} /> Historial de hazañas ({list.length})
      </summary>
      <div className="flex flex-col gap-sm pb-sm">
        <p className="mt-xs text-label-sm text-text-secondary">
          Totales de las últimas 80 hazañas. El daño y las curaciones cuentan al aplicar los PG en la mesa con un autor identificado.
        </p>
      <dl className="grid grid-cols-3 gap-xs text-center">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded bg-surface-2 px-xs py-xs">
            <dt className="text-label-sm text-text-muted">{label}</dt>
            <dd className="text-body-sm font-semibold text-text-primary tabular-data">
              {label === 'Daño' || label === 'Curación' ? formatAmount(value) : value}
            </dd>
          </div>
        ))}
      </dl>
      {list.length > 0 ? (
        <ol className="flex max-h-64 flex-col gap-xs overflow-y-auto pr-1">
          {list.map((deed) => {
            const meta = DEED_TYPES[deed.type] || DEED_TYPES.great;
            return (
              <li key={deed.id} className="flex items-start gap-xs rounded bg-surface-2 px-sm py-xs">
                <Icon name={meta.icon} size={16} className={`mt-0.5 shrink-0 ${TONE_CLASS[meta.tone] || TONE_CLASS.gold}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-body-sm text-text-primary">
                    <span className="font-semibold">{meta.label}</span>
                    {deed.amount ? ` · ${formatAmount(deed.amount)}` : ''}
                    {deed.label ? ` · ${deed.label}` : ''}
                  </p>
                  <p className="text-label-sm text-text-muted">
                    {Number.isFinite(Date.parse(deed.createdAt))
                      ? new Date(deed.createdAt).toLocaleString('es-ES', {
                        day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                      })
                      : ''}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="text-label-sm text-text-muted">
          Todavía no hay hazañas registradas. Se anotan al atacar, curar, asistir o salvar a un compañero.
        </p>
      )}
      </div>
    </details>
  );
}
