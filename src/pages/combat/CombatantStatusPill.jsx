const TONES = {
  active: 'bg-accent-gold text-on-accent-gold',
  next: 'bg-semantic-hp/15 text-semantic-hp',
  idle: 'bg-surface-2 text-text-muted',
};

export default function CombatantStatusPill({ active, isNext, fallen }) {
  const tone = active ? 'active' : isNext ? 'next' : 'idle';
  return (
    <>
      <span className={`rounded-full px-sm py-0.5 text-label-sm font-semibold ${TONES[tone]}`}>
        {active ? 'Actuando' : isNext ? 'Siguiente' : 'Esperando'}
      </span>
      {fallen && (
        <span className="rounded-full bg-semantic-danger px-sm py-0.5 text-label-sm font-bold text-on-semantic-danger">
          Caído
        </span>
      )}
    </>
  );
}
