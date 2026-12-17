export function pendingConcentration(entry, hero, dc) {
  return entry?.pendingSaves?.find(check=>check.dc===dc && (check.spell ?
    hero?.concentration===check.spell : entry.conditions?.includes('Concentración')));
}

export function resolveConcentration(entry, id, passed) {
  if (id && !entry.pendingSaves?.some(s=>s.id===id)) return entry;
  return {...entry,
    pendingSaves: passed ? (entry.pendingSaves || []).filter(s=>s.id!==id) : [],
    conditions: passed ? entry.conditions : (entry.conditions || []).filter(c=>c!=='Concentración'),
  };
}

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
  return entry?.kind !== 'npc' || (entry.side !== 'scenery' && Number(entry.hp) > 0);
}

export function resetEncounterEntries(entries) {
  return entries.map((entry) => ({
    ...entry,
    init: entry.lair ? 20 : 0,
    ...(entry.tile!=null ? {tile:undefined} : {}),
    actionUsed: false,
    bonusActionUsed: false,
    movementUsed: false,
    reactionUsed: false,
    lastHit: null,
    ...(entry.pendingSaves ? {pendingSaves:[]} : {}),
    ...(entry.kind === 'npc'
      ? {
          hp: entry.maxHp,
          ...(entry.profile || entry.strikesUsed || entry.skillUsed || entry.spentSkill || entry.legendaryUsed ?
            {strikesUsed:0,legendaryUsed:0,rechargeRolled:false,skillUsed:false,spentSkill:false,lastLegendaryTurn:null} : {}),
          ...(entry.xpClaimed ? { xpClaimed: false } : {}),
          conditions: [],
          effects: [],
        }
      : {}),
  }));
}
