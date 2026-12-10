export function decrementActorEffects(entries, actorId) {
  const expired = [];
  const updatedEntries = entries.map((entry) => {
    if (entry.id !== actorId || !Array.isArray(entry.effects)) return entry;
    const effects = entry.effects.flatMap((effect) => {
      const remainingTurns = Math.max(0, Number(effect.remainingTurns) - 1);
      if (remainingTurns === 0) {
        expired.push(`${effect.name} en ${entry.name || 'el héroe'}`);
        return [];
      }
      return [{ ...effect, remainingTurns }];
    });
    return { ...entry, effects };
  });
  return { entries: updatedEntries, expired };
}
