import { describe, expect, it } from 'vitest';
import {
  XP_TABLE,
  xpForLevel,
  nextLevelXpFor,
  getCharExp,
  mod,
  profBonus,
  effectiveMaxHp,
  effectiveCurrentHp,
  effectiveSpeed,
  effectiveRollMode,
  effectiveD20Total,
  canStartRest,
  toMetricCharacter,
  toMetricDistanceText,
  carryingCapacity,
  jumpDistances,
  computeArmorAc,
  armorRuleEffects,
  coinsWeight,
  coinTotalPc,
  consolidateToGold,
  spendCoins,
  inventoryWeight,
  evaluateEncounter,
  buildClassSlots,
  nextSlotsForLevel,
  rollDamageFormula,
  parseAndRollFormula,
  diceSidesForFormula,
  damagePool,
  applyRest,
  applyCharacterDamage,
  healCharacter,
  undoHpChange,
  setCurrentHp,
  needsDeathSave,
  resolveDeathSave,
  hitDiceCounts,
  hitDiceSpentByType,
  parseClassLevels,
  incrementClassLevel,
  setClassSubclass,
  classSpellSlots,
  asiLevelsForClass,
  getAttackBonus,
  formatCharacterSummary,
} from './character';

describe('Bolsa de monedas', () => {
  const empty = { pc: 0, pp: 0, pe: 0, po: 0, ppt: 0 };

  it('descuenta oro sin convertir el saldo en platino ni modificar la bolsa original', () => {
    const coins = Object.freeze({ ...empty, po: 150 });
    expect(spendCoins(coins, '10')).toEqual({ ...empty, po: 140 });
    expect(spendCoins(coins, 1)).toEqual({ ...empty, po: 149 });
    expect(spendCoins(coins, 150)).toEqual(empty);
    expect(spendCoins(coins, 151)).toBeNull();
  });

  it('prioriza la moneda pedida y respeta las demás aunque sean convertibles', () => {
    const coins = { pc: 120, pp: 30, pe: 2, po: 150, ppt: 4 };
    expect(spendCoins(coins, 12, 'pp')).toEqual({ ...coins, pp: 18 });
    expect(spendCoins(coins, 80, 'pc')).toEqual({ ...coins, pc: 40 });
    expect(spendCoins(coins, 10)).toEqual({ ...coins, po: 140 });
  });

  it('da cambio de una sola pieza cuando no hay suficientes monedas pequeñas', () => {
    expect(spendCoins({ po: 150 }, 1, 'pp')).toEqual({ ...empty, po: 149, pp: 9 });
    expect(spendCoins({ po: 2, pp: 2 }, 4, 'pc')).toEqual({ ...empty, po: 2, pp: 1, pc: 6 });
    expect(spendCoins({ ppt: 14 }, 1)).toEqual({ ...empty, ppt: 13, po: 9 });
    expect(spendCoins({ ppt: 1, pe: 1, pp: 5 }, 1)).toEqual({ ...empty, ppt: 1 });
  });

  it('recupera saldos convertidos a platino y conserva el resto exacto', () => {
    expect(consolidateToGold({ ppt: 14 })).toEqual({ ...empty, po: 140 });
    expect(consolidateToGold({ ppt: 1, pe: 3, pp: 6, pc: 23 })).toEqual({ ...empty, po: 12, pp: 3, pc: 3 });
  });

  it('rechaza importes vacíos, fraccionarios, inválidos o fuera del rango seguro', () => {
    for (const value of ['', 'abc', 0, -1, 1.5, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(spendCoins({ po: 100 }, value)).toBeNull();
    }
    expect(spendCoins({ po: 10 }, 1, 'otro')).toBeNull();
    expect(spendCoins({ po: -1, pp: 100 }, 1)).toBeNull();
  });

  it('conserva el valor hasta el último cobre en pagos sucesivos', () => {
    let coins = { ppt: 2, po: 10, pe: 3, pp: 7, pc: 8 };
    let balance = 3228;
    for (const [unit, amount, cost] of [['po', 12, 1200], ['pp', 13, 130], ['pc', 98, 98], ['po', 18, 1800]]) {
      coins = spendCoins(coins, amount, unit);
      balance -= cost;
      expect(coinTotalPc(coins)).toBe(balance);
    }
    expect(coins).toEqual(empty);
  });
});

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

  describe('dynamic spell attack bonuses', () => {
    const character = {
      name: 'Iria',
      classLine: 'Mago 3',
      level: 3,
      casting: 'int',
      stats: { fue: 8, des: 14, con: 12, int: 9, sab: 10, car: 10 },
      hp: { current: 12, max: 12 },
      ac: 12,
      speed: 9,
      attacks: [
        { name: 'Rayo de Escarcha', bonus: 5, bonusSource: 'spell', dmg: '1d8', type: 'Frío' },
        { name: 'Daga', bonus: 4, dmg: '1d4+2', type: 'Perforante' },
      ],
    };

    it('uses the character spell attack bonus only for spell-derived attacks', () => {
      expect(getAttackBonus(character, character.attacks[0])).toBe(1);
      expect(getAttackBonus(character, character.attacks[1])).toBe(4);
      expect(formatCharacterSummary(character)).toContain('Rayo de Escarcha: +1 al impacto');
    });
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

describe('D&D 5e 2024 Exhaustion, Armor AC, and Encumbrance', () => {
  it('applies the 2024 exhaustion penalty to speed and d20 tests without changing max HP', () => {
    const base = { speed: 9, measurementSystem: 'metric', hp: { max: 40, current: 40 }, exhaustion: 0 };
    expect(effectiveSpeed(base)).toBe(9);
    expect(effectiveMaxHp(base)).toBe(40);
    expect(effectiveSpeed({ ...base, exhaustion: 2 })).toBe(6);
    expect(effectiveSpeed({ ...base, exhaustion: 4 })).toBe(3);
    expect(effectiveSpeed({ ...base, exhaustion: 5 })).toBe(1.5);
    expect(effectiveSpeed({ ...base, exhaustion: 6 })).toBe(0);
    expect(effectiveMaxHp({ ...base, exhaustion: 4 })).toBe(40);
    expect(effectiveD20Total({ ...base, exhaustion: 2 }, 14 + 5)).toBe(15);
    expect(effectiveD20Total({ ...base, exhaustion: 4 }, 14 + 5)).toBe(11);
    expect(effectiveRollMode({ ...base, exhaustion: 4 }, 'ability').mode).toBe('normal');
    expect(effectiveRollMode({ ...base, exhaustion: 4 }, 'attack').mode).toBe('normal');
    expect(effectiveRollMode({ ...base, exhaustion: 4 }, 'save').mode).toBe('normal');
    expect(effectiveRollMode({ ...base, exhaustion: 4 }, 'ability', 'adv').mode).toBe('adv');
  });

  it('preserves current HP because exhaustion does not lower the maximum', () => {
    const hero = { hp: { current: 35, max: 40 }, exhaustion: 4 };
    expect(effectiveMaxHp(hero)).toBe(40);
    expect(effectiveCurrentHp(hero)).toBe(35);
  });

  it('calculates unarmored defense and armor restrictions', () => {
    expect(computeArmorAc({
      classLine: 'Enano · Bárbaro 1',
      stats: { des: 14, con: 16 },
      inventory: [],
    })).toBe(15);
    expect(computeArmorAc({
      classLine: 'Elfo · Monje 1',
      stats: { des: 16, sab: 14 },
      inventory: [],
    })).toBe(15);
    expect(computeArmorAc({
      classLine: 'Humano · Guerrero 1',
      stats: { des: 8 },
      inventory: [{ name: 'Armadura de Placas +1', equipped: true }],
    })).toBe(19);
    const untrained = armorRuleEffects({
      classLine: 'Mago 1',
      stats: { fue: 8 },
      inventory: [{ name: 'Armadura de Placas', equipped: true }],
    });
    expect(untrained.nonProficient).toBe(true);
    expect(untrained.speedPenalty).toBe(3);
    expect(untrained.stealthDisadvantage).toBe(true);
    expect(effectiveRollMode(
      { ...untrained, classLine: 'Mago 1', inventory: [{ name: 'Armadura de Placas', equipped: true }] },
      'save',
      'normal',
      'fue',
    ).mode).toBe('dis');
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

  it('adjusts encounter multipliers for unusually small and large parties', () => {
    const singleMonster = [{ xp: 100 }];
    expect(evaluateEncounter([{ level: 1 }, { level: 1 }], singleMonster).adjustedXp).toBe(150);
    expect(evaluateEncounter(Array.from({ length: 4 }, () => ({ level: 1 })), singleMonster).adjustedXp).toBe(100);
    expect(evaluateEncounter(Array.from({ length: 6 }, () => ({ level: 1 })), [{ xp: 50 }, { xp: 50 }]).adjustedXp).toBe(100);
  });

  it('builds spell slots for full, half, and pact casters across levels 1-20', () => {
    expect(buildClassSlots('full', 20).slots[9]).toHaveLength(1);
    // Paladín y explorador tienen lanzamiento de conjuros desde nivel 1 en 2024.
    expect(buildClassSlots('half', 1).slots[1]).toHaveLength(2);
    expect(buildClassSlots('half', 2).slots[1]).toHaveLength(2);
    expect(buildClassSlots('half', 5).slots[2]).toHaveLength(2);
    expect(buildClassSlots('half', 3).slots[1]).toHaveLength(3);
    expect(buildClassSlots('pact', 7)).toEqual({ slots: {}, pactSlots: [true, true], pactLevel: 4 });
    expect(buildClassSlots('pact', 11)).toEqual({ slots: {}, pactSlots: [true, true, true], pactLevel: 5 });
    expect(nextSlotsForLevel({ slots: { 1: [true, true] } }, 2)[1]).toHaveLength(3);
  });

  it('recalculates class-level ASIs and multiclass caster slots', () => {
    const defs = [{ name: 'Paladín', caster: 'half' }, { name: 'Mago', caster: 'full' }];
    const paladin = { name: 'Paladín', level: 3 };
    expect(classSpellSlots([paladin, { name: 'Guerrero', level: 1 }], defs).slots[1]).toHaveLength(3);
    expect(classSpellSlots([paladin, { name: 'Mago', level: 1 }], defs).slots[2]).toHaveLength(2);
    const knight = { name: 'Guerrero', subclass: 'Caballero Arcano', level: 4 };
    expect(classSpellSlots([knight, { name: 'Bárbaro', level: 1 }], defs).slots[1]).toHaveLength(3);
    expect(buildClassSlots('third', 20).slots[4]).toHaveLength(1);
    const classNames = ['Bárbaro', 'Bardo', 'Brujo', 'Guerrero', 'Paladín', 'Pícaro'];
    const parsed = parseClassLevels('Humano · Bardo (Lore) 3 / Brujo 2', classNames);
    expect(parsed).toEqual([
      { name: 'Bardo', subclass: 'Lore', level: 3 },
      { name: 'Brujo', level: 2 },
    ]);
    expect(incrementClassLevel('Humano · Bardo (Lore) 3 / Brujo 2', 'Brujo', classNames))
      .toBe('Humano · Bardo (Lore) 3 / Brujo 3');
    expect(setClassSubclass('Humano · Guerrero 3 / Brujo 2', 'Guerrero', 'Caballero Arcano'))
      .toBe('Humano · Guerrero (Caballero Arcano) 3 / Brujo 2');
    expect(classSpellSlots(parsed, [
      { name: 'Bardo', caster: 'full' },
      { name: 'Brujo', caster: 'pact' },
    ])).toEqual({
      slots: { 1: [true, true, true, true], 2: [true, true] },
      pactSlots: [true, true],
      pactLevel: 1,
    });
    expect(asiLevelsForClass('Guerrero')).toContain(6);
    expect(asiLevelsForClass('Pícaro')).toContain(10);
    expect(asiLevelsForClass('Bardo')).not.toContain(6);
  });

  it('grants subclass caster slots on creation and level-up without breaking multiclass rounding', () => {
    const definitions = [
      { name: 'Guerrero', caster: undefined },
      { name: 'Pícaro', caster: undefined },
      { name: 'Paladín', caster: 'half' },
    ];
    const eldritchKnight = parseClassLevels(
      'Humano · Guerrero (Caballero Arcano) 3',
      definitions.map(({ name }) => name),
    );
    expect(buildClassSlots('third', 2).slots).toEqual({});
    expect(classSpellSlots(eldritchKnight, definitions).slots[1]).toHaveLength(2);
    expect(classSpellSlots(
      parseClassLevels('Humano · Guerrero (Caballero Arcano) 4', definitions.map(({ name }) => name)),
      definitions,
    ).slots[1]).toHaveLength(3);
    expect(classSpellSlots(
      parseClassLevels('Humano · Pícaro (Bribón Arcano) 3', definitions.map(({ name }) => name)),
      definitions,
    ).slots[1]).toHaveLength(2);
    expect(classSpellSlots(
      parseClassLevels('Humano · Paladín 3', definitions.map(({ name }) => name)),
      definitions,
    ).slots[1]).toHaveLength(3);
    expect(classSpellSlots([
      { name: 'Bardo', level: 3 },
      { name: 'Guerrero', subclass: 'Caballero Arcano', level: 3 },
    ], [{ name: 'Bardo', caster: 'full' }, ...definitions]).slots[2]).toHaveLength(3);
  });

  it('prevents numeric-HP combatants at zero HP from attacking', () => {
    expect(effectiveRollMode({ hp: 0 }, 'attack').cannotAct).toBe(true);
    expect(effectiveRollMode({ hp: 1 }, 'attack').cannotAct).toBe(false);
  });

  it('muestra todos los dados de daño en el mismo orden que la tirada física', () => {
    expect(damagePool('2d6 + d4 + 3')).toEqual({
      dice: [6, 6, 4], notation: '2d6 + 1d4 + 3', critical: false,
    });
    expect(damagePool('2d6 + d4 + 3', true)).toEqual({
      dice: [6, 6, 6, 6, 4, 4], notation: '4d6 + 2d4 + 3', critical: true,
    });
    expect(parseAndRollFormula('2d6 + d4 + 3', true, [1, 2, 3, 4, 1, 2]).total).toBe(16);
  });

  it('distingue daño fijo, modificadores negativos y fórmulas inválidas', () => {
    expect(damagePool('5', true)).toMatchObject({ dice: [], notation: '5' });
    expect(damagePool('1D8-2', true)).toMatchObject({ dice: [8, 8], notation: '2d8 − 2' });
    expect(damagePool('1d6+')).toBeNull();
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

  it('evaluates valid physical die results without rerolling them', () => {
    expect(diceSidesForFormula('2d6+1d4')).toEqual([6, 6, 4]);
    expect(parseAndRollFormula('2d6+1d4+3', false, [2, 5, 4])).toMatchObject({
      total: 14,
      detail: '[2+5]+[4]+3',
      rolls: [2, 5, 4],
    });
    expect(parseAndRollFormula('2d6', false, [2])).toBeNull();
    expect(parseAndRollFormula('1d4', false, [5])).toBeNull();
    expect(rollDamageFormula('1d8+2', false, [7])).toMatchObject({
      total: 9,
      rolls: [7],
    });
  });

  it('doubles every damage die in compound critical formulas, not flat modifiers', () => {
    const result = parseAndRollFormula('1d4+2d6+3', true);
    const diceTerms = result.detail.match(/\[[^\]]+\]/g);
    expect(diceTerms).toHaveLength(2);
    expect(diceTerms.map((term) => term.slice(1, -1).split('+').length)).toEqual([2, 4]);
    expect(result.detail.endsWith('+3')).toBe(true);
  });

  it('applies temporary HP first, handles massive damage, and rolls death saves', () => {
    const withTemp = applyCharacterDamage({
      hp: { current: 8, max: 20, temp: 5 },
      concentration: 'Bendición',
    }, 7);
    expect(withTemp.character.hp).toEqual({ current: 6, max: 20, temp: 0 });
    expect(withTemp.character.concentration).toBe('Bendición');

    const atZero = applyCharacterDamage({
      hp: { current: 0, max: 20, temp: 0 },
      deathSaves: { fail: 0, ok: 0 },
    }, 4, true);
    expect(atZero.character.deathSaves.fail).toBe(2);

    const massive = applyCharacterDamage({ hp: { current: 5, max: 20, temp: 0 } }, 25);
    expect(massive.character.dead).toBe(true);

    const naturalOne = resolveDeathSave({
      hp: { current: 0, max: 20 },
      deathSaves: { fail: 1, ok: 0 },
    }, 1);
    expect(naturalOne.result).toBe('dead');
    expect(naturalOne.character.dead).toBe(true);

    const naturalTwenty = resolveDeathSave({
      hp: { current: 0, max: 20 },
      deathSaves: { fail: 2, ok: 1 },
    }, 20);
    expect(naturalTwenty.character.hp.current).toBe(1);
    expect(naturalTwenty.character.deathSaves.fail).toBe(0);
  });

  it('limita la curación a los PG que faltan y respeta los temporales', () => {
    const hero = { hp: { current: 8, max: 10, temp: 4 } };
    const full = healCharacter(hero, 10);
    expect(full.hp).toEqual({ current: 10, max: 10, temp: 4 });
    expect(healCharacter(full, 5)).toBe(full);
    expect(healCharacter(hero, -5)).toBe(hero);
    expect(healCharacter(hero, 0.5)).toBe(hero);
    expect(healCharacter({ ...hero, dead: true, hp: { current: 0, max: 10 } }, 10).hp.current).toBe(0);
  });

  it('al deshacer una curación desde cero recupera las salvaciones y respeta cambios posteriores', () => {
    const before = { hp: { current: 0, max: 10 }, deathSaves: { ok: 2, fail: 1 } };
    const healed = healCharacter(before, 4);
    expect(healed.deathSaves).toMatchObject({ ok: 0, fail: 0 });
    expect(undoHpChange({ ...healed, name: 'Ada' }, before, healed)).toMatchObject({ ...before, name: 'Ada' });
    const later = applyCharacterDamage(healed, 1).character;
    expect(undoHpChange(later, before, healed)).toBe(later);
  });

  it('limpia la concentración por daño, edición manual a cero y descanso largo', () => {
    const hero = { hp: { current: 7, max: 10, temp: 1 }, concentration: 'Luz', concentrationId: 'a',
      conditions: ['Derribado', 'Concentración'] };
    const manual = setCurrentHp(hero, 0);
    expect(manual.hp.temp).toBe(1);
    for (const result of [manual, applyCharacterDamage(hero, 8).character, applyRest(hero, 'long')]) {
      expect(result).toMatchObject({ concentration: null, concentrationId: null, conditions: ['Derribado'] });
    }
    expect(setCurrentHp({ ...manual, deathSaves: { ok: 3, stable: true } }, 1).deathSaves.stable).toBe(false);
  });

  it('al estabilizarse deja de pedir tiradas y descarta fallos anteriores si vuelve a caer', () => {
    const hero = { hp: { current: 0, max: 10 }, deathSaves: { ok: 2, fail: 2 } };
    expect(needsDeathSave(hero)).toBe(true);
    expect(needsDeathSave(null)).toBe(false);
    expect(needsDeathSave({ ...hero, dead: true })).toBe(false);
    const stable = resolveDeathSave(hero, 15).character;
    expect(needsDeathSave(stable)).toBe(false);
    expect(stable.deathSaves.fail).toBe(0);
    expect(resolveDeathSave(stable, 1).result).toBe('ignored');
    const legacy = { ...stable, deathSaves: { ...stable.deathSaves, fail: 2 } };
    const hurt = applyCharacterDamage(legacy, 1).character;
    expect(hurt.deathSaves).toMatchObject({ ok: 0, fail: 1, stable: false });
    expect(needsDeathSave(hurt)).toBe(true);
  });

  it('el descanso respeta a un personaje fallecido aunque la ficha solo conserve la marca de sus salvaciones', () => {
    const hero = { hp: { current: 0, max: 10 }, deathSaves: { dead: true, fail: 3 } };
    expect(applyRest(hero, 'long')).toBe(hero);
    expect(healCharacter(hero, 5)).toBe(hero);
  });

  it('tracks spent hit dice by die type and restores all of them on a valid long rest', () => {
    const hero = {
      hitDice: '2d10 + 5d8',
      hitDiceSpent: 4,
      hp: { current: 10, max: 40, temp: 6 },
    };
    expect(hitDiceCounts(hero.hitDice)).toEqual({ 10: 2, 8: 5 });
    expect(hitDiceSpentByType(hero)).toEqual({ 10: 2, 8: 2 });
    const rested = applyRest(hero, 'long');
    expect(rested.hitDiceSpent).toBe(0);
    expect(rested.hitDiceSpentByType).toEqual({ 10: 0, 8: 0 });
    expect(rested.hp.temp).toBe(0);
    expect(applyRest({ ...hero, hitDiceSpent: 2 }, 'long').hitDiceSpent).toBe(0);
  });

  it('restores resources, traits, slots, and reduces exhaustion on rests', () => {
    const hero = {
      exhaustion: 2,
      hp: { current: 10, max: 40, temp: 3 },
      hitDice: '7d8',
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
    expect(afterShort.pactSlots).toEqual([true, true]);
    expect(afterShort.slots[3]).toBeUndefined();
    expect(afterShort.resources[0].current).toBe(5);
    expect(afterShort.resources[1].current).toBe(0);

    const afterLong = applyRest(hero, 'long');
    expect(afterLong.exhaustion).toBe(1);
    expect(afterLong.hp.current).toBe(40);
    expect(afterLong.hp.temp).toBe(0);
    expect(afterLong.hitDiceSpent).toBe(0);
    expect(afterLong.concentration).toBeNull();
    expect(afterLong.traits[0].uses).toBe(3);
    expect(afterLong.resources[1].current).toBe(3);
  });

  it('requires at least 1 real HP to start either rest and leaves a blocked sheet unchanged', () => {
    const stable = { name: 'Ada', hp: { current: 0, max: 44, temp: 8 }, deathSaves: { ok: 3, stable: true },
      exhaustion: 2, hitDice: '5d10', hitDiceSpent: 5, slots: { 1: [false] }, concentration: 'Luz',
      conditions: ['Derribado', 'Concentración'], traits: [{ maxUses: 2, uses: 0 }] };
    expect(canStartRest({ hp: { current: 1, max: 44 } })).toBe(true);
    expect(canStartRest(stable)).toBe(false);
    expect(canStartRest({ ...stable, hp: { ...stable.hp, current: 1 }, deathSaves: { dead: true } })).toBe(false);
    expect(applyRest(stable, 'short')).toBe(stable);
    expect(applyRest(stable, 'long')).toBe(stable);
  });

  it('restores all typed and legacy hit dice on a long rest without changing short-rest dice', () => {
    const mixed = { hp: { current: 1, max: 44 }, hitDice: '2d10 + 3d8', hitDiceSpent: 4,
      hitDiceSpentByType: { 10: 2, 8: 2 }, slots: { 1: [false] }, pactLevel: 2, pactSlots: [false],
      exhaustion: 5, concentration: 'Luz', conditions: ['Concentración'] };
    const short = applyRest(mixed, 'short');
    expect(short.hitDiceSpent).toBe(4);
    expect(short.hitDiceSpentByType).toEqual({ 10: 2, 8: 2 });
    const long = applyRest(mixed, 'long');
    expect(long.hitDiceSpent).toBe(0);
    expect(long.hitDiceSpentByType).toEqual({ 10: 0, 8: 0 });
    expect(long.exhaustion).toBe(4);
    expect(long.hp).toMatchObject({ current: 44, max: 44 });
    expect(long.pactSlots).toEqual([true]);
    expect(long.slots[1]).toEqual([true]);
    expect(long.concentration).toBeNull();

    const legacy = applyRest({ hp: { current: 1, max: 40 }, hitDice: '2d10 + 5d8', hitDiceSpent: 4 }, 'long');
    expect(legacy.hitDiceSpent).toBe(0);
    expect(legacy.hitDiceSpentByType).toEqual({ 10: 0, 8: 0 });
  });

  it('applies exhaustion to the death-save total while preserving natural 1 and 20', () => {
    const hero = { hp: { current: 0, max: 10 }, exhaustion: 2, deathSaves: { ok: 0, fail: 0 } };
    expect(resolveDeathSave(hero, 12).result).toBe('failure');
    expect(resolveDeathSave(hero, 20).result).toBe('revived');
    expect(resolveDeathSave(hero, 1).result).toBe('critical-failure');
  });
});
