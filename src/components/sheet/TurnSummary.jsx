/** Lo que se consulta en cada turno: PG, ataques y recursos. */
export default function TurnSummary({ char, attacks = [] }) {
  const resources = (char.resources || []).filter(resource => resource.max > 0);
  return (
    <section aria-label="Resumen del turno" className="rounded-lg border border-accent-gold/40 bg-surface-1 p-sm">
      <p className="flex items-baseline justify-between gap-sm">
        <span className="text-label-sm text-text-secondary">Puntos de golpe</span>
        <strong className="text-title-md tabular-data text-semantic-hp">{char.hp?.current} / {char.hp?.max}</strong>
      </p>
      {attacks.length > 0 && (
        <ul className="mt-xs border-t border-outline/30 pt-xs text-body-sm">
          {attacks.map((attack, index) => (
            <li key={attack.name + index} className="flex justify-between gap-sm">
              <span className="min-w-0 truncate text-text-primary">{attack.name}</span>
              <span className="shrink-0 tabular-data text-accent-gold">
                {attack.displayBonus >= 0 ? '+' : ''}{attack.displayBonus} · {attack.dmg}
              </span>
            </li>
          ))}
        </ul>
      )}
      {resources.length > 0 && (
        <ul className="mt-xs flex flex-wrap gap-xs border-t border-outline/30 pt-xs">
          {resources.map(resource => (
            <li key={resource.name} className="rounded-full bg-surface-2 px-sm py-1 text-label-sm text-text-secondary">
              {resource.name} <strong className="tabular-data text-text-primary">{resource.current}/{resource.max}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
