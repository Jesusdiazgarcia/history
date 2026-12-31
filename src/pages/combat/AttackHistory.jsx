function AttackLine({ record }) {
  return <div className="min-w-0 break-words text-label-sm">
    <p className="font-semibold text-text-primary">{record.title}</p>
    <p className="text-text-secondary">{record.impact} · {record.outcome}</p>
    {record.detail && <p className="text-text-secondary">{record.detail}</p>}
    {record.hp && <strong className="text-accent-gold tabular-data">{record.hp}</strong>}
  </div>;
}

export function LastAttack({ record }) {
  if (!record) return null;
  return <section aria-label="Último ataque del encuentro" className="mb-sm rounded-lg border-subtle bg-surface-1 p-sm">
    <div className="flex flex-wrap items-center gap-x-md gap-y-xs" role="status">
      <span className="text-accent-gold text-label-sm">Último ataque · R{record.round}</span>
      <AttackLine record={record} />
    </div>
  </section>;
}

export default function AttackHistory({ records }) {
  if (!records?.length) return null;
  return <details>
      <summary className="cursor-pointer py-sm text-label-sm text-accent-gold">Ataques y dados ({records.length})</summary>
      <ol className="max-h-64 overflow-auto">{records.map(item =>
        <li className="flex gap-sm border-t border-outline/30 py-sm" key={item.id}>
          <span className="text-label-sm text-accent-gold">R{item.round}</span>
          <AttackLine record={item} />
        </li>)}</ol>
    </details>;
}
