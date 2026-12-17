export function isEncounterEnemy(entry) {
  return entry.kind === 'npc' && (!entry.side || entry.side === 'enemy') && !entry.companionOf && !entry.lair &&
    !/^Acción de Guarida(?: \(\d+\))?$/i.test(entry.name || '');
}

export function combatPhase(encounter) {
  const enemies = encounter.entries.filter(isEncounterEnemy);
  if (enemies.length && enemies.every(entry => entry.hp === 0)) return 'finish';
  if (encounter.activeId || encounter.round > 1) return 'turn';
  return enemies.length ? 'initiative' : 'prepare';
}

export function recentReward(results, heroId, now) {
  if (!heroId || !Array.isArray(results)) return null;
  return results.find(result => {
    const age = now - Date.parse(result?.createdAt);
    return age >= 0 && age < 86400000 && Array.isArray(result.rows) &&
      result.rows.some(row => row?.id === heroId && (row.milestone || row.xp || row.po || row.pp || row.pc));
  }) || null;
}
