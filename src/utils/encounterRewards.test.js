import { describe, expect, it } from 'vitest';
import { applyReward, closeEncounter, pendingXp, rewardProgress, splitRewards } from './encounterRewards';
import { resetEncounterEntries } from './combatRules';
import { combatSnapshot, reverseCombatOperation } from './combatIntegrity';

const heroes = [{ id: 'a', xp: 280, level: 1, coins: { po: 4, pe: 2 } }, { id: 'b' }, { id: 'c' }];
const ogre = { kind: 'npc', id: 'ogre', hp: 0, maxHp: 59, xp: 450 };
describe('recompensas del encuentro', () => {
  it('reparte todos los sobrantes de cada moneda y PX', () => {
    const totals = { xp: 100, po: 1, pp: 8, pc: 2 };
    const rows = splitRewards(heroes, totals);
    for (const key of Object.keys(totals)) {
      const amounts = rows.map(r => r[key]);
      expect(amounts.reduce((a,b) => a+b)).toBe(totals[key]);
      expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
    }
    expect(rows[0].xp).toBe(34);
    expect(rows[1].po).toBe(1);
  });
  it('no cuenta héroes, enemigos vivos ni premios cobrados', () => {
    const paid = { ...ogre, xpClaimed: true };
    expect(pendingXp([paid, { ...ogre, hp: 1 }, { ...ogre, kind: 'hero' }, ogre])).toBe(450);
    const [reset] = resetEncounterEntries([paid]);
    expect(reset.hp).toBe(59);
    expect(pendingXp([{ ...reset, hp: 0 }])).toBe(450);
  });
  it('conserva monedas y experiencia anteriores y avisa del nivel', () => {
    const updated = applyReward(heroes[0], { xp: 20, po: 2 });
    expect(updated).toMatchObject({ level: 1, exp: 300, coins: { po: 6, pe: 2 } });
    expect(rewardProgress(heroes[0], 20).ready).toBe(true);
    expect(rewardProgress({ level: 20 }, 400000).ready).toBe(false);
  });
  it('rechaza cantidades inválidas o un grupo vacío', () => {
    for (const xp of [-1, 1.5, Infinity, 'abc']) expect(splitRewards(heroes, { xp })).toEqual([]);
    expect(splitRewards([], { po: 1 })).toEqual([]);
  });
  it('permite deshacer el cierre y recuperar la iniciativa y las fichas', () => {
    const before = { entries: [ogre, { id: 'hero-a', kind: 'hero', init: 15, conditions: ['fatiga'] }], round: 4, log: [], activeId: 'hero-a' };
    const after = closeEncounter(before);
    expect(after.entries).toMatchObject([{ init: 0, conditions: ['fatiga'] }]);
    const updated = heroes.map(h => applyReward(h, { xp: 150, pc: 2 }));
    const result = reverseCombatOperation({ before: combatSnapshot(before, heroes), after: combatSnapshot(after, updated) }, after, updated);
    expect(result.conflicts).toEqual([]);
    expect(result.encounter).toEqual(before);
    expect(result.updates).toEqual(heroes);
  });
});
