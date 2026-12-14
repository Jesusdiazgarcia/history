export function resolveAttackRoll(naturalRoll, bonus, targetArmorClass, cover = 0) {
  const natural = Number(naturalRoll);
  const total = natural + (Number(bonus) || 0);
  const effectiveArmorClass = (Number(targetArmorClass) || 0) + (Number(cover) || 0);

  return {
    total,
    hit: natural === 20 || (natural !== 1 && total >= effectiveArmorClass),
    critical: natural === 20,
  };
}

export function isCriticalHit(naturalRoll, targetConditions = [], withinFiveFeet = false) {
  return Number(naturalRoll) === 20 ||
    (withinFiveFeet &&
      Array.isArray(targetConditions) &&
      ['Paralizado', 'Inconsciente'].some((condition) => targetConditions.includes(condition)));
}

export function isCombatantTurnEligible(entry) {
  return entry?.kind !== 'npc' || Number(entry.hp) > 0;
}

export function resetEncounterEntries(entries) {
  return entries.map((entry) => ({
    ...entry,
    init: 0,
    actionUsed: false,
    bonusActionUsed: false,
    movementUsed: false,
    reactionUsed: false,
    lastHit: null,
    ...(entry.kind === 'npc'
      ? {
          hp: entry.maxHp,
          conditions: [],
          effects: [],
        }
      : {}),
  }));
}
