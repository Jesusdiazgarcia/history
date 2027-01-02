import { hasFeat } from './featRules';
import { activeCharacterConditions } from './character.js';
import { initialForm } from './monsterRules.js';

// Older saves have no cast ID. They can only match an older, untagged cast.
export function matchesConcentration(entry, hero, check) {
  if (!entry || !check) return false;
  if (!check.spell) return !hero?.concentration && !!entry.conditions?.includes('Concentración');
  return hero?.concentration === check.spell &&
    (hero.concentrationId ?? null) === (check.castId ?? null);
}

export function pendingConcentration(entry, hero, dc) {
  return entry?.pendingSaves?.find(check=>check.dc===dc && matchesConcentration(entry,hero,check));
}

export function resolveConcentration(entry, id, passed) {
  if (id && !entry.pendingSaves?.some(s=>s.id===id)) return entry;
  return {...entry,
    pendingSaves: passed ? (entry.pendingSaves || []).filter(s=>s.id!==id) : [],
    conditions: passed ? entry.conditions : (entry.conditions || []).filter(c=>c!=='Concentración'),
  };
}

export function resolveAttackRoll(naturalRoll, bonus, targetArmorClass, cover = 0, criticalMin = 20) {
  const natural = Number(naturalRoll);
  const total = natural + (Number(bonus) || 0);
  const effectiveArmorClass = (Number(targetArmorClass) || 0) + (Number(cover) || 0);

  return {
    total,
    hit: natural >= criticalMin || (natural !== 1 && total >= effectiveArmorClass),
    critical: natural >= criticalMin,
  };
}

export function isCriticalHit(naturalRoll, targetConditions = [], withinFiveFeet = false) {
  return Number(naturalRoll) === 20 ||
    (withinFiveFeet &&
      Array.isArray(targetConditions) &&
      ['Paralizado', 'Inconsciente'].some((condition) => targetConditions.includes(condition)));
}

export function isLairAction(entry) {
  return entry?.lair===true || !!entry?.lairOwner ||
    (entry?.kind==='npc' && /^Acción de Guarida(?: \(\d+\))?$/i.test(entry.name || ''));
}

export function canChangeHp(entry) {
  return !!entry && !isLairAction(entry);
}

export function validTargets(entries, ids) {
  const available = new Set(entries.filter(canChangeHp).map(entry => entry.id));
  return [...new Set(ids.filter(id => available.has(id)))];
}

export function targetsMissingCondition(entries, ids, condition) {
  const selected = new Set(validTargets(entries, ids));
  return entries.filter(entry => selected.has(entry.id) && !entry.conditions?.includes(condition));
}

// La ficha conserva los estados entre encuentros. Mantén los de partidas
// antiguas que solo los guardaban en la mesa hasta que se editen en la ficha.
export function syncHeroEntry(entry, hero) {
  const conditions = activeCharacterConditions(hero, entry.conditions || []);
  const same = conditions.length === (entry.conditions?.length ?? 0) &&
    conditions.every((condition, index) => entry.conditions[index] === condition);
  const next = same ? entry : { ...entry, conditions };
  if (!next.pendingSaves?.length) return next;
  const pendingSaves = next.pendingSaves.filter(check => matchesConcentration(next, hero, check));
  return pendingSaves.length === next.pendingSaves.length ? next : { ...next, pendingSaves };
}

export function isCombatantTurnEligible(entry) {
  return isLairAction(entry) || entry?.kind !== 'npc' || (entry.side !== 'scenery' && Number(entry.hp) > 0);
}

export function inTurnOrder(entry, entries, hero) {
  if (entry.kind === 'hero' && (hero?.dead || hero?.deathSaves?.dead)) return false;
  return isCombatantTurnEligible(entry) && (!entry.lairOwner ||
    entries.some(owner=>owner.id===entry.lairOwner && owner.hp>0));
}

export function resetEncounterEntries(entries) {
  return entries.filter(entry=>!entry.reinforcementOf).map(initialForm).map((entry) => ({
    ...entry,
    init: entry.lair ? 20 : 0,
    ...(entry.tile!=null ? {tile:undefined} : {}),
    actionUsed: false,
    ...(entry.attacksUsed ? {attacksUsed:0} : {}),
    ...(entry.lastMoveRoute ? {lastMoveRoute:[]} : {}),
    bonusActionUsed: false,
    movementUsed: false,
    ...(entry.movedMeters ? { movedMeters: 0 } : {}),
    ...(entry.shieldActive ? { shieldActive: false } : {}),
    ...(entry.sneakUsed ? { sneakUsed: false } : {}),
    reactionUsed: false,
    lastHit: null,
    ...(entry.pendingSaves ? {pendingSaves:[]} : {}),
    ...(entry.kind === 'npc'
      ? {
          hp: entry.maxHp,
          ...(entry.abilityState ? {abilityState:{}} : {}),
          ...(entry.profile || entry.strikesUsed || entry.skillUsed || entry.spentSkill || entry.legendaryUsed ?
            {strikesUsed:0,legendaryUsed:0,rechargeRolled:false,skillUsed:false,spentSkill:false,lastLegendaryTurn:null} : {}),
          ...(entry.xpClaimed ? { xpClaimed: false } : {}),
          conditions: [],
          effects: [],
        }
      : {}),
  }));
}

// Tirador de primera y Lanzador preciso ignoran cobertura media y 3/4.
export const featCover = (hero, attack, cover = 0) => {
  const spell = attack?.bonusSource === 'spell';
  const ignores = spell ? hasFeat(hero, 'lanzador-preciso') : attack?.ranged && hasFeat(hero, 'tirador-certero');
  return ignores && Number(cover) <= 5 ? 0 : cover;
};
