import { describe, expect, it } from 'vitest';
import {
  XP_TABLE,
  xpForLevel,
  nextLevelXpFor,
  getCharExp,
  mod,
  profBonus,
  effectiveMaxHp,
  effectiveSpeed,
  toMetricCharacter,
  toMetricDistanceText,
  carryingCapacity,
  jumpDistances,
  computeArmorAc,
  coinsWeight,
  inventoryWeight,
  evaluateEncounter,
  buildClassSlots,
  nextSlotsForLevel,
  rollDamageFormula,
  parseAndRollFormula,
  applyRest,
} from './character';

describe('D&D 5e XP & progression helpers', () => {
  it('follows official PHB cumulative XP table', () => {
    expect(XP_TABLE).toHaveLength(20);
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(7)).toBe(23000);
    expect(xpForLevel(20)).toBe(355000);
    expect(nextLevelXpFor(1)).toBe(300);
    expect(nextLevelXpFor(7)).toBe(34000);
    expect(nextLevelXpFor(20)).toBe(355000);
  });

  it('normalizes legacy xp and exp fields', () => {
    expect(getCharExp({ exp: 23000 })).toBe(23000);
    expect(getCharExp({ xp: 900 })).toBe(900);
    expect(getCharExp({})).toBe(0);
  });

  it('calculates ability modifiers and proficiency bonus accurately', () => {
    expect(mod(8)).toBe(-1);
    expect(mod(10)).toBe(0);
    expect(mod(18)).toBe(4);
    expect(profBonus(1)).toBe(2);
    expect(profBonus(5)).toBe(3);
    expect(profBonus(9)).toBe(4);
    expect(profBonus(17)).toBe(6);
  });
});

describe('D&D 5e Exhaustion, Armor AC, and Encumbrance', () => {
  it('applies exhaustion penalties to speed and max HP', () => {
    const base = { speed: 9, measurementSystem: 'metric', hp: { max: 40, current: 40 }, exhaustion: 0 };
    expect(effectiveSpeed(base)).toBe(9);
    expect(effectiveMaxHp(base)).toBe(40);
    expect(effectiveSpeed({ ...base, exhaustion: 2 })).toBe(4.5);
    expect(effectiveMaxHp({ ...base, exhaustion: 4 })).toBe(20);
    expect(effectiveSpeed({ ...base, exhaustion: 5 })).toBe(0);
  });

  it('migrates saved and imported legacy speeds to meters once', () => {
    expect(toMetricCharacter({ speed: 30 })).toEqual({
      speed: 9,
      inventory: undefined,
      attacks: undefined,
      traits: undefined,
      notes: undefined,
      measurementSystem: 'metric',
    });
    const migrated = toMetricCharacter({
      speed: 30,
      inventory: [{ name: 'Armadura de Placas (Equipada)', weight: 65 }],
      attacks: [{ type: 'Perforante (30/120)' }],
    });
    expect(migrated.inventory[0].weight).toBe(29.5);
    expect(migrated.attacks[0].type).toBe('Perforante (9/36 m)');
    expect(toMetricDistanceText('Visión en la Oscuridad 60 ft')).toBe(
      'Visión en la Oscuridad 18 m',
    );
    const metric = { speed: 10.5, measurementSystem: 'metric' };
    expect(toMetricCharacter(metric)).toBe(metric);
  });

  it('calculates carrying capacity and jumps using metric units', () => {
    const char = { stats: { fue: 10 } };
    expect(carryingCapacity(char)).toBe(68);
    expect(jumpDistances(char)).toEqual({ longJump: 3, highJump: 0.9, pushDragKg: 136 });
  });

  it('computes AC for light, medium, heavy armor and shields', () => {
    expect(
      computeArmorAc({
        stats: { des: 16 },
        inventory: [{ name: 'Armadura de Cuero Tachonado', equipped: true }],
      }),
    ).toBe(15);
    expect(
      computeArmorAc({
        stats: { des: 18 },
        inventory: [{ name: 'Coraza', equipped: true }, { name: 'Escudo', equipped: true }],
      }),
    ).toBe(18);
    expect(
      computeArmorAc({
        stats: { des: 18 },
        inventory: [{ name: 'Armadura de Placas', equipped: true }, { name: 'Escudo', equipped: true }],
      }),
    ).toBe(20);
  });

  it('tracks coin weight at 50 coins per 0.45 kg when enabled', () => {
    const char = {
      coins: { pc: 50, pp: 50, pe: 0, po: 0, ppt: 0 },
      inventory: [{ name: 'Daga', weight: 1 }],
      trackCoinWeight: true,
    };
    expect(coinsWeight(char)).toBe(0.9);
    expect(inventoryWeight(char)).toBe(1.9);
    expect(inventoryWeight({ ...char, trackCoinWeight: false })).toBe(1);
  });
});

describe('D&D 5e Encounter, Slots, Dice & Rests', () => {
  it('evaluates encounter difficulty using DMG thresholds and count multipliers', () => {
    const party = [{ level: 5 }, { level: 5 }, { level: 5 }, { level: 5 }];
    expect(evaluateEncounter(party, [{ xp: 100 }]).difficulty).toBe('Trivial');
    expect(evaluateEncounter(party, [{ xp: 2000 }]).difficulty).toBe('Medio');
    expect(evaluateEncounter(party, [{ xp: 4500 }]).difficulty).toBe('Mortal');
  });

  it('builds spell slots for full, half, and pact casters across levels 1-20', () => {
    expect(buildClassSlots('full', 20).slots[9]).toHaveLength(1);
    expect(buildClassSlots('half', 1).slots).toEqual({});
    expect(buildClassSlots('half', 5).slots[2]).toHaveLength(2);
    expect(buildClassSlots('pact', 7)).toEqual({ slots: { 3: [true, true] }, pactLevel: 4 });
    expect(buildClassSlots('pact', 11)).toEqual({ slots: { 3: [true, true, true] }, pactLevel: 5 });
    expect(nextSlotsForLevel({ slots: { 1: [true, true] } }, 2)[1]).toHaveLength(3);
  });

  it('doubles dice count without doubling modifier on critical damage rolls', () => {
    const normal = rollDamageFormula('2d6+4', false);
    expect(normal.diceExpr).toBe('2d6+4');
    expect(normal.rolls).toHaveLength(2);
    expect(normal.total).toBeGreaterThanOrEqual(6);
    expect(normal.total).toBeLessThanOrEqual(16);

    const crit = rollDamageFormula('2d6+4', true);
    expect(crit.diceExpr).toBe('4d6+4');
    expect(crit.rolls).toHaveLength(4);
    expect(crit.total).toBeGreaterThanOrEqual(8);
    expect(crit.total).toBeLessThanOrEqual(28);
  });

  it('parses multi-term dice formulas cleanly', () => {
    const res = parseAndRollFormula('1d4+2d6+3');
    expect(res).not.toBeNull();
    expect(res.total).toBeGreaterThanOrEqual(6);
    expect(res.total).toBeLessThanOrEqual(19);
    expect(parseAndRollFormula('invalid')).toBeNull();
  });

  it('restores resources, traits, slots, and reduces exhaustion on rests', () => {
    const hero = {
      exhaustion: 2,
      hp: { current: 10, max: 40 },
      hitDiceSpent: 5,
      pactLevel: 2,
      concentration: 'Bendición',
      slots: { 1: [false, true], 3: [false, false] },
      traits: [{ name: 'Suerte', maxUses: 3, uses: 1, resetOn: 'long' }],
      resources: [
        { name: 'Ki', max: 5, current: 1, resetOn: 'short' },
        { name: 'Furia', max: 3, current: 0, resetOn: 'long' },
      ],
    };
    const afterShort = applyRest(hero, 'short');
    expect(afterShort.slots[3]).toEqual([true, true]);
    expect(afterShort.resources[0].current).toBe(5);
    expect(afterShort.resources[1].current).toBe(0);

    const afterLong = applyRest(hero, 'long');
    expect(afterLong.exhaustion).toBe(1);
    expect(afterLong.hp.current).toBe(40);
    expect(afterLong.hitDiceSpent).toBe(2);
    expect(afterLong.concentration).toBeNull();
    expect(afterLong.traits[0].uses).toBe(3);
    expect(afterLong.resources[1].current).toBe(3);
  });
});
