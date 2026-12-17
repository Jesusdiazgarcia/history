import { getCharExp, MAX_LEVEL, xpForLevel } from './character';
import { resetEncounterEntries } from './combatRules';
import { isEncounterEnemy } from './combatNavigation';

export const currencies = ['po', 'pp', 'pc'];
export const emptyLoot = { po: 0, pp: 0, pc: 0 };
export const pendingXp = entries => entries.reduce((total, e) =>
  total + (isEncounterEnemy(e) && e.hp === 0 && !e.xpClaimed ? Math.max(0, Math.floor(Number(e.xp) || 0)) : 0), 0);

export function combineRewards(previous = [], rows = []) {
  const totals = new Map();
  for (const row of [...previous, ...rows]) {
    const old = totals.get(row.id);
    const next = { ...old, ...row };
    for (const key of ['xp', ...currencies]) next[key] = (old?.[key] || 0) + (row[key] || 0);
    totals.set(row.id, next);
  }
  return [...totals.values()];
}

export function trackParticipation(encounter, ids, id) {
  return {
    encounterId: encounter.encounterId || id,
    participants: [...new Set([...(encounter.participants || []), ...ids])],
  };
}

export function splitRewards(heroes, amounts) {
  if (!heroes.length) return [];
  const keys = ['xp', ...currencies];
  if (keys.some(key => !Number.isSafeInteger(Number(amounts[key] ?? 0)) || Number(amounts[key]) < 0)) return [];
  // Los sobrantes rotan entre los participantes en el orden de la vista previa.
  const rows = heroes.map(hero => ({ id: hero.id }));
  let start = 0;
  for (const key of keys) {
    const total = Number(amounts[key] || 0);
    rows.forEach((row, i) => {
      const offset = (i + rows.length - start) % rows.length;
      row[key] = Math.floor(total / rows.length) + Number(offset < total % rows.length);
    });
    start = (start + total % rows.length) % rows.length;
  }
  return rows;
}

export function applyReward(hero, row) {
  const next = { ...hero };
  if (row.milestone) next.milestones = (hero.milestones || 0) + 1;
  if (row.xp) next.exp = getCharExp(hero) + row.xp;
  for (const key of currencies) {
    if (row[key]) next.coins = { ...next.coins, [key]: (Number(hero.coins?.[key]) || 0) + row[key] };
  }
  return next;
}

export function rewardProgress(hero, amount) {
  const level = Number(hero.level) || 1;
  const exp = getCharExp(hero) + amount;
  const floor = xpForLevel(level);
  const goal = xpForLevel(level + 1);
  const max = level >= MAX_LEVEL;
  return {
    exp, goal, max, ready: !max && exp >= goal,
    percent: max ? 100 : Math.min(100, Math.max(0, (exp - floor) * 100 / (goal - floor))),
  };
}

export function closeEncounter(encounter) {
  return {
    entries: resetEncounterEntries(encounter.entries.filter(e => e.kind === 'hero')),
    round: 1, activeId: null, log: [],
  };
}
