import { describe, expect, it } from 'vitest';
import {
  isCombatantTurnEligible,
  inTurnOrder,
  targetsMissingCondition,
  validTargets,
  syncHeroEntry,
  isCriticalHit,
  resolveAttackRoll,
  resetEncounterEntries,
} from './combatRules';

describe('combat turn eligibility', () => {
  it('mantiene al héroe a cero PG en el orden hasta que muere', () => {
    const entry = { kind: 'hero', charId: 'a' };
    expect(inTurnOrder(entry, [entry], { hp: { current: 0 } })).toBe(true);
    expect(inTurnOrder(entry, [entry], { dead: true })).toBe(false);
    expect(inTurnOrder(entry, [entry], { deathSaves: { dead: true } })).toBe(false);
  });

  it('excluye a ausentes, duplicados y guaridas y conserva los estados ya aplicados', () => {
    const entries = [{ id: 'a', conditions: ['Derribado'] }, { id: 'b' }, { id: 'c', lair: true }];
    const ids = ['a', 'b', 'c', 'b', 'ausente'];
    expect(validTargets(entries, ids)).toEqual(['a', 'b']);
    expect(targetsMissingCondition(entries, ids, 'Derribado')).toEqual([entries[1]]);
    expect(targetsMissingCondition(entries, ['a'], 'Derribado')).toEqual([]);
  });

  it('refleja los estados de la ficha y elimina salvaciones de concentración caducadas', () => {
    const entry = { conditions: ['Concentración'], pendingSaves: [{ id: 'a', dc: 12 }] };
    expect(syncHeroEntry(entry, {})).toBe(entry);
    const next = syncHeroEntry(entry, { conditions: ['Cegado'] });
    expect(next).toEqual({ conditions: ['Cegado'], pendingSaves: [] });
    expect(syncHeroEntry(next, { conditions: ['Cegado'] })).toBe(next);
    expect(syncHeroEntry(next, { conditions: [] }).conditions).toEqual([]);
    const casting = syncHeroEntry(next, { conditions: ['Cegado'], concentration: 'Luz' });
    expect(casting.conditions).toEqual(['Cegado', 'Concentración']);
    expect(syncHeroEntry(casting, { conditions: casting.conditions, concentration: 'Luz' })).toBe(casting);
  });
  it('skips defeated NPCs while retaining living enemies and heroes', () => {
    expect(isCombatantTurnEligible({ kind: 'npc', hp: 0 })).toBe(false);
    expect(isCombatantTurnEligible({ kind: 'npc', hp: 1 })).toBe(true);
    expect(isCombatantTurnEligible({ kind: 'hero', charId: 'hero-1' })).toBe(true);
  });
});

describe('resolveAttackRoll', () => {
  it('hits when the attack total meets the target armor class', () => {
    expect(resolveAttackRoll(12, 4, 16)).toEqual({
      total: 16,
      hit: true,
      critical: false,
    });
  });

  describe('isCriticalHit', () => {
    it('treats a hit against a paralyzed or unconscious target within five feet as critical', () => {
      expect(isCriticalHit(12, ['Paralizado'], true)).toBe(true);
      expect(isCriticalHit(12, ['Inconsciente'], true)).toBe(true);
      expect(isCriticalHit(12, ['Paralizado'], false)).toBe(false);
      expect(isCriticalHit(12, ['Aturdido'], true)).toBe(false);
    });

    it('keeps a natural twenty critical regardless of target conditions', () => {
      expect(isCriticalHit(20)).toBe(true);
    });
  });

  it('misses on a natural one even when the total meets the armor class', () => {
    expect(resolveAttackRoll(1, 20, 10)).toEqual({
      total: 21,
      hit: false,
      critical: false,
    });
  });

  it('hits critically on a natural twenty regardless of armor class', () => {
    expect(resolveAttackRoll(20, 1, 30)).toEqual({
      total: 21,
      hit: true,
      critical: true,
    });
  });

  it('adds target cover to armor class', () => {
    expect(resolveAttackRoll(12, 4, 15, 2)).toEqual({
      total: 16,
      hit: false,
      critical: false,
    });
  });

});

describe('resetEncounterEntries', () => {
  it('resets encounter state and restores NPCs without changing hero health or conditions', () => {
    const entries = resetEncounterEntries([
      {
        id: 'hero-1',
        kind: 'hero',
        init: 18,
        hp: 4,
        conditions: ['Envenenado'],
        actionUsed: true,
        bonusActionUsed: true,
        movementUsed: true,
        reactionUsed: true,
      },
      {
        id: 'npc-1',
        kind: 'npc',
        init: 12,
        hp: 2,
        maxHp: 10,
        conditions: ['Derribado'],
        effects: ['Marca del cazador'],
        actionUsed: true,
        bonusActionUsed: true,
        movementUsed: true,
        reactionUsed: true,
      },
    ]);

    expect(entries[0]).toMatchObject({
      init: 0,
      hp: 4,
      conditions: ['Envenenado'],
      actionUsed: false,
      bonusActionUsed: false,
      movementUsed: false,
      reactionUsed: false,
    });
    expect(entries[1]).toMatchObject({
      init: 0,
      hp: 10,
      conditions: [],
      effects: [],
      actionUsed: false,
      bonusActionUsed: false,
      movementUsed: false,
      reactionUsed: false,
    });
  });
});
