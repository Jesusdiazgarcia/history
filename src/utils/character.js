import { STARTING_ITEM_PARTS, splitStartingItem } from '../data/startingItems.js';
import { SKILLS } from '../data/skills.js';
import { classifyItem } from './inventoryVisual.js';
import { hasFeat, featChoicesFor } from './featRules.js';

export const mod = (score) => Math.floor((score - 10) / 2);

export const profBonus = (level) => Math.floor((level - 1) / 4) + 2;

export const MAX_LEVEL = 20;

export const isThirdCasterSubclass = (className, subclass) =>
  (className === 'Guerrero' && subclass === 'Caballero Arcano') ||
  (className === 'Pícaro' && subclass === 'Bribón Arcano');

export const XP_TABLE = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
];

export const xpForLevel = (level) => {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  return XP_TABLE[clamped - 1];
};

export const classSpellSlots = (classLevels, classDefinitions) => {
  let full = 0;
  let half = 0;
  let third = 0;
  let pactLevel = 0;
  const casterFor = ({ name, subclass }) =>
    isThirdCasterSubclass(name, subclass)
      ? 'third'
      : classDefinitions.find((definition) => definition.name === name)?.caster || 'none';

  // La magia de pacto y las clases sin magia no activan la tabla combinada.
  const spellcasters = classLevels.filter(entry => ['full', 'half', 'third'].includes(casterFor(entry)));
  for (const classEntry of classLevels) {
    const { level } = classEntry;
    const caster = casterFor(classEntry);
    if (caster === 'pact') pactLevel += level;
    else if (caster === 'full') full += level;
    else if (caster === 'half') half += level;
    else if (caster === 'third') third += level;
  }
  const pact = pactLevel ? buildClassSlots('pact', pactLevel) : { pactSlots: [], pactLevel: 0 };
  return {
    slots: spellcasters.length === 1
      ? buildClassSlots(casterFor(spellcasters[0]), spellcasters[0].level).slots
      : multiclassCasterSlots({ full, half, third }),
    pactSlots: pact.pactSlots,
    pactLevel: pact.pactLevel,
  };
};

export const characterSpellSlots = (char) => {
  const slots = char?.slots || {};
  if (!char?.pactLevel || Array.isArray(char.pactSlots)) return slots;
  return Object.fromEntries(Object.entries(slots).filter(([level]) => level !== '3'));
};

export const characterPactSlots = (char) =>
  Array.isArray(char?.pactSlots)
    ? char.pactSlots
    : char?.pactLevel
      ? char.slots?.[3] || []
      : [];

export const nextLevelXpFor = (level) => {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  if (clamped >= MAX_LEVEL) return XP_TABLE[MAX_LEVEL - 1];
  return XP_TABLE[clamped];
};

export const getCharExp = (char) => Math.max(0, Number(char?.exp ?? char?.xp ?? 0) || 0);

// DMG D&D 5e encounter XP thresholds per character level: [easy, medium, hard, deadly]
export const ENCOUNTER_THRESHOLDS = [
  [25, 50, 75, 100],
  [50, 100, 150, 200],
  [75, 150, 225, 400],
  [125, 250, 375, 500],
  [250, 500, 750, 1100],
  [300, 600, 900, 1400],
  [350, 750, 1100, 1700],
  [450, 900, 1400, 2100],
  [550, 1100, 1600, 2400],
  [600, 1200, 1900, 2800],
  [800, 1600, 2400, 3600],
  [1000, 2000, 3000, 4500],
  [1100, 2200, 3400, 5100],
  [1250, 2500, 3800, 5700],
  [1400, 2800, 4300, 6400],
  [1600, 3200, 4800, 7200],
  [2000, 3900, 5900, 8800],
  [2100, 4200, 6300, 9500],
  [2400, 4900, 7300, 10900],
  [2800, 5700, 8500, 12700],
];

export const evaluateEncounter = (heroes, npcs, capacity = () => 1) => {
  const rawXp = npcs.reduce((sum, n) => sum + (Number(n.xp) || 0), 0);
  if (!heroes.length || !npcs.length || rawXp === 0) {
    return { rawXp, adjustedXp: 0, difficulty: 'Trivial' };
  }
  const count = npcs.length;
  const multipliers = [1, 1.5, 2, 2.5, 3, 4];
  const multiplierIndex = count === 1 ? 0 : count === 2 ? 1 : count <= 6 ? 2 : count <= 10 ? 3 : count <= 14 ? 4 : 5;
  const partyAdjustment = heroes.length <= 2 ? 1 : heroes.length >= 6 ? -1 : 0;
  const mult = multipliers[Math.max(0, Math.min(multipliers.length - 1, multiplierIndex + partyAdjustment))];
  const adjustedXp = Math.round(rawXp * mult);
  const totals = heroes.reduce(
    (acc, h) => {
      const idx = Math.max(0, Math.min(19, Math.trunc(Number(h.level) || 1) - 1));
      const t = ENCOUNTER_THRESHOLDS[idx];
      const factor = capacity(h);
      return acc.map((value, i) => value + t[i] * factor);
    },
    [0, 0, 0, 0],
  );
  const difficulty =
    adjustedXp >= totals[3]
      ? 'Mortal'
      : adjustedXp >= totals[2]
        ? 'Difícil'
        : adjustedXp >= totals[1]
          ? 'Medio'
          : adjustedXp >= totals[0]
            ? 'Fácil'
            : 'Trivial';
  return { rawXp, adjustedXp, difficulty };
};

const FULL_CASTER_SLOTS = {
  1: { 1: 2 },
  2: { 1: 3 },
  3: { 1: 4, 2: 2 },
  4: { 1: 4, 2: 3 },
  5: { 1: 4, 2: 3, 3: 2 },
  6: { 1: 4, 2: 3, 3: 3 },
  7: { 1: 4, 2: 3, 3: 3, 4: 1 },
  8: { 1: 4, 2: 3, 3: 3, 4: 2 },
  9: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 1 },
  10: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2 },
  11: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  12: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1 },
  13: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  14: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1 },
  15: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  16: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1 },
  17: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 2, 6: 1, 7: 1, 8: 1, 9: 1 },
  18: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 1, 7: 1, 8: 1, 9: 1 },
  19: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 1, 8: 1, 9: 1 },
  20: { 1: 4, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2, 7: 2, 8: 1, 9: 1 },
};

export const buildClassSlots = (casterType, lvl) => {
  const level = Math.max(1, Math.min(MAX_LEVEL, Number(lvl) || 1));
  if (!casterType || casterType === 'none') return { slots: {} };
  if (casterType === 'pact') {
    const pactCount = level >= 17 ? 4 : level >= 11 ? 3 : level >= 2 ? 2 : 1;
    const pactLvl = Math.min(5, Math.ceil(level / 2));
    return { slots: {}, pactSlots: Array(pactCount).fill(true), pactLevel: pactLvl };
  }
  if (casterType === 'third') {
    const effectiveLvl = [
      0, 0, 0, 1, 2, 2, 2, 3, 3, 3, 4,
      4, 4, 5, 5, 5, 6, 6, 6, 7, 7,
    ][level];
    const target = FULL_CASTER_SLOTS[effectiveLvl] || {};
    return {
      slots: Object.fromEntries(
        Object.entries(target).map(([slotLvl, count]) => [slotLvl, Array(count).fill(true)]),
      ),
    };
  }
  const effectiveLvl = casterType === 'half' ? Math.ceil(level / 2) : level;
  if (effectiveLvl === 0) return { slots: {} };
  const target = FULL_CASTER_SLOTS[effectiveLvl] || {};
  return {
    slots: Object.fromEntries(
      Object.entries(target).map(([slotLvl, count]) => [slotLvl, Array(count).fill(true)]),
    ),
  };
};

export const nextSlotsForLevel = (char, nextLvl) => {
  const existing = char?.slots || {};
  if (!Object.keys(existing).length) return existing;
  if (char?.pactLevel) {
    const pactCount = nextLvl >= 17 ? 4 : nextLvl >= 11 ? 3 : nextLvl >= 2 ? 2 : 1;
    const prev = existing[3] || [];
    const nextArr = Array.from({ length: pactCount }, (_, i) => (i < prev.length ? prev[i] : true));
    return { ...existing, 3: nextArr };
  }
  const target = FULL_CASTER_SLOTS[Math.max(1, Math.min(20, nextLvl))] || {};
  const next = { ...existing };
  Object.entries(target).forEach(([lvl, count]) => {
    const prev = next[lvl] || [];
    if (count > prev.length) {
      next[lvl] = [...prev, ...Array(count - prev.length).fill(true)];
    }
  });
  return next;
};

export const damagePool = (raw, critical = false) => {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return null;
  const tokens = clean.match(/[+-]?(?:\d*d\d+|\d+)/gi);
  if (!tokens || tokens.join('') !== clean) return null;
  const dice = [];
  const parts = [];
  for (const token of tokens) {
    const sign = token.startsWith('-') ? '−' : parts.length ? '+' : '';
    const body = token.replace(/^[+-]/, '');
    const diceMatch = body.match(/^(\d*)d(\d+)$/i);
    if (!diceMatch) {
      parts.push(sign, body);
      continue;
    }
    const baseCount = Math.min(100, Math.max(1, parseInt(diceMatch[1] || '1', 10)));
    const count = critical ? baseCount * 2 : baseCount;
    const dieSides = Math.min(1000, Math.max(2, parseInt(diceMatch[2], 10)));
    dice.push(...Array(count).fill(dieSides));
    parts.push(sign, `${count}d${dieSides}`);
  }
  return { dice, notation: parts.filter(Boolean).join(' '), critical };
};

export const diceSidesForFormula = (raw, critical = false) => damagePool(raw, critical)?.dice ?? null;

export const rollDamageFormula = (formula, critical = false, suppliedRolls = null) => {
  const match = String(formula || '').trim().match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!match) return null;
  const baseCount = Math.max(1, parseInt(match[1] || '1', 10));
  const count = critical ? baseCount * 2 : baseCount;
  const sides = Math.max(2, parseInt(match[2], 10));
  if (suppliedRolls && (suppliedRolls.length !== count ||
    suppliedRolls.some((roll) => !Number.isInteger(roll) || roll < 1 || roll > sides))) return null;
  const bonus = match[3] ? parseInt(match[3], 10) : 0;
  const rolls = [];
  let total = bonus;
  for (let i = 0; i < count; i += 1) {
    const r = suppliedRolls ? suppliedRolls[i] : Math.floor(Math.random() * sides) + 1;
    rolls.push(r);
    total += r;
  }
  return {
    total,
    diceExpr: `${count}d${sides}${bonus ? (bonus > 0 ? `+${bonus}` : bonus) : ''}`,
    rolls,
  };
};

export const parseClassLevels = (classLine, classNames = []) => {
  const escapedNames = [...classNames]
    .sort((a, b) => b.length - a.length)
    .map((name) => [name, name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')]);
  return String(classLine || '')
    .split('/')
    .flatMap((part) => {
      for (const [name, escaped] of escapedNames) {
        const match = part.match(new RegExp(`(?:^|[·\\s])${escaped}(?:\\s*\\(([^)]*)\\))?\\s+(\\d+)\\s*$`, 'i'));
        if (match) {
          return [{
            name,
            ...(match[1] ? { subclass: match[1] } : {}),
            level: Number(match[2]),
          }];
        }
      }
      return [];
    });
};

export const setClassSubclass = (classLine, className, subclass) => {
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`((?:^|[·\\s])${escaped})(?:\\s*\\([^)]*\\))?(\\s+\\d+\\s*$)`);
  let updated = false;
  return String(classLine || '')
    .split('/')
    .map((segment) => {
      if (updated || !pattern.test(segment)) return segment;
      updated = true;
      return segment.replace(pattern, (_, prefix, suffix) => `${prefix} (${subclass})${suffix}`);
    })
    .join('/');
};

export const asiLevelsForClass = (className) => {
  if (className === 'Guerrero') return [4, 6, 8, 12, 14, 16, 19];
  if (className === 'Pícaro') return [4, 8, 10, 12, 16, 19];
  return [4, 8, 12, 16, 19];
};

export const incrementClassLevel = (classLine, className, classNames = []) => {
  const source = String(classLine || '');
  if (!source.trim()) return classNames.includes(className) ? `${className} 1` : source;
  const escaped = className.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`((?:^|[·\\s])${escaped}(?:\\s*\\([^)]*\\))?\\s+)(\\d+)(\\s*$)`);
  const segments = source.split('/');
  let updated = false;
  const next = segments.map((segment) => {
    if (updated || !pattern.test(segment)) return segment;
    updated = true;
    return segment.replace(pattern, (_, prefix, level, suffix) => `${prefix}${Number(level) + 1}${suffix}`);
  });
  if (!updated) {
    if (!classNames.includes(className)) return source;
    return source.trimEnd() + ' / ' + className + ' 1';
  }
  return next.join('/');
};

export const mergeSlotUsage = (nextSlots, previousSlots = {}) =>
  Object.fromEntries(
    Object.entries(nextSlots).map(([level, slots]) => {
      const previous = previousSlots[level] || [];
      return [level, slots.map((available, index) => available && previous[index] !== false)];
    }),
  );

export const multiclassCasterSlots = ({ full = 0, half = 0, third = 0 } = {}) => {
  const effective = Math.min(
    20,
    Math.floor(full) + Math.ceil(half / 2) + Math.floor(third / 3),
  );
  if (effective <= 0) return {};
  const target = FULL_CASTER_SLOTS[effective] || {};
  return Object.fromEntries(
    Object.entries(target).map(([lvl, count]) => [lvl, Array(count).fill(true)]),
  );
};

// De mayor a menor. Todos los cálculos se hacen en piezas de cobre enteras.
const COIN_VALUE_PC = { ppt: 1000, po: 100, pe: 50, pp: 10, pc: 1 };
const denominations = Object.keys(COIN_VALUE_PC);

export const coinTotalPc = (coins) => {
  let total = 0;
  for (const key of denominations) {
    const count = Number(coins?.[key] ?? 0);
    if (!Number.isSafeInteger(count) || count < 0) return null;
    total += count * COIN_VALUE_PC[key];
  }
  return Number.isSafeInteger(total) ? total : null;
};

const changeInCoins = (pc) => ({
  po: Math.floor(pc / 100),
  pp: Math.floor((pc % 100) / 10),
  pc: pc % 10,
});

export const consolidateToGold = (coins) => {
  const total = coinTotalPc(coins);
  return total === null ? null : { ...coins, ppt: 0, pe: 0, ...changeInCoins(total) };
};

export const spendCoins = (coins, amount, unit = 'po') => {
  const count = Number(amount);
  if (!denominations.includes(unit) || !Number.isSafeInteger(count) || count <= 0) return null;
  let due = count * COIN_VALUE_PC[unit];
  let available = coinTotalPc(coins);
  if (available === null || available < due) return null;

  const next = { ...coins };
  for (const key of denominations) next[key] = Number(coins?.[key] ?? 0);

  // Primero la moneda elegida. Solo se cambia una pieza mayor si las menores no alcanzan.
  for (const key of [unit, ...denominations.filter(key => key !== unit)]) {
    const value = COIN_VALUE_PC[key];
    available -= next[key] * value;
    const used = Math.min(next[key], Math.floor(due / value));
    next[key] -= used;
    due -= used * value;
    if (!due) return next;
    if (due > available) {
      next[key] -= 1;
      const change = changeInCoins(value - due);
      for (const [denomination, pieces] of Object.entries(change)) next[denomination] += pieces;
      return next;
    }
  }
  return null;
};

export const parseAndRollFormula = (raw, critical = false, suppliedRolls = null) => {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return null;
  const tokens = clean.match(/[+-]?(?:\d*d\d+|\d+)/gi);
  if (!tokens || tokens.join('') !== clean) return null;
  const expectedSides = diceSidesForFormula(clean, critical);
  if (!expectedSides || (suppliedRolls && (
    suppliedRolls.length !== expectedSides.length ||
    suppliedRolls.some((roll, index) => !Number.isInteger(roll) || roll < 1 || roll > expectedSides[index])
  ))) return null;
  let total = 0;
  const parts = [];
  const rolls = [];
  let rollIndex = 0;
  for (const token of tokens) {
    const sign = token.startsWith('-') ? -1 : 1;
    const body = token.replace(/^[+-]/, '');
    const diceMatch = body.match(/^(\d*)d(\d+)$/i);
    if (diceMatch) {
      const baseCount = Math.min(100, Math.max(1, parseInt(diceMatch[1] || '1', 10)));
      const count = critical ? baseCount * 2 : baseCount;
      const sides = Math.min(1000, Math.max(2, parseInt(diceMatch[2], 10)));
      const termRolls = [];
      let sum = 0;
      for (let i = 0; i < count; i += 1) {
        const r = suppliedRolls ? suppliedRolls[rollIndex] : Math.floor(Math.random() * sides) + 1;
        rollIndex += 1;
        termRolls.push(r);
        rolls.push(sign * r);
        sum += r;
      }
      total += sign * sum;
      parts.push(`${sign < 0 ? '-' : parts.length ? '+' : ''}[${termRolls.join('+')}]`);
    } else {
      const val = parseInt(body, 10);
      total += sign * val;
      parts.push(`${sign < 0 ? '-' : parts.length ? '+' : ''}${val}`);
    }
  }
  return { total, detail: parts.join(''), rolls };
};

export const formatCharacterSummary = (char) => {
  if (!char) return '';
  const attrs = ['fue', 'des', 'con', 'int', 'sab', 'car']
    .map((k) => `${k.toUpperCase()} ${char.stats[k]} (${signed(mod(char.stats[k]))})`)
    .join(' · ');
  const atks = (char.attacks || [])
    .map((a) => `- ${a.name}: ${signed(getAttackBonus(char, a))} al impacto, ${a.dmg} (${a.type})`)
    .join('\n');
  const lines = [
    `**${char.name}** — ${char.classLine} (Nivel ${char.level})`,
    `CA: ${char.ac} | PG: ${effectiveCurrentHp(char)}/${effectiveMaxHp(char)}${char.hp.temp ? ` (+${char.hp.temp} temp)` : ''} | Velocidad: ${effectiveSpeed(char).toLocaleString('es-ES')} m | Comp: +${profBonus(char.level)}`,
    `Atributos: ${attrs}`,
  ];
  if (atks) lines.push(`Ataques:\n${atks}`);
  if (Object.keys(char.slots || {}).length) {
    const sp = spellStats(char);
    lines.push(`Magia: CD ${sp.dc} | Ataque ${signed(sp.attack)}`);
  }
  return lines.join('\n');
};

export const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

// El nivel relevante es el de la rama, incluso en fichas multiclase antiguas.
export function specializationLevel(char, owner, subclass) {
  const names = owner.endsWith('o') ? [owner, owner.slice(0, -1) + 'a'] : [owner];
  const line = char?.classLine || char?.shortClass || '';
  const branch = parseClassLevels(!line.includes('/') && !/\d+\s*$/.test(line) ? line.trim() + ' ' + char?.level : line, names)
    .find(c => c.subclass === subclass && c.level >= 3 && c.level <= 20);
  return branch?.level || 0;
}

export function initiativeProfile(char) {
  const wisdom = specializationLevel(char, 'Explorador', 'Acechador de las Sombras')
    ? mod(char.stats?.sab ?? 10) : 0;
  const advantage = Boolean(specializationLevel(char, 'Guerrero', 'Campeón') ||
    specializationLevel(char, 'Pícaro', 'Asesino'));
  return { bonus: mod(char?.stats?.des ?? 10) + (Number(char?.initBonus) || 0) + wisdom, wisdom, advantage };
}

export function attackCriticalMinimum(char, attack) {
  if (!attack || attack.bonusSource === 'spell' || attack.spell || attack.kind === 'spell') return 20;
  const level = specializationLevel(char, 'Guerrero', 'Campeón');
  return level >= 15 ? 18 : level ? 19 : 20;
}

export const feyCheckBonus = (char, key) => key === 'car' && specializationLevel(char, 'Explorador', 'Errante Feérico')
  ? Math.max(1, mod(char.stats.sab ?? 10)) : 0;

export function subclassDie(char, die, kind, ability) {
  const dragon = char?.subclassEffects?.stars?.form === 'Dragón' &&
    specializationLevel(char, 'Druida', 'Círculo de las Estrellas');
  if (dragon && (kind === 'concentration' || (kind === 'ability' && ['int', 'sab'].includes(ability)))) {
    return Math.max(10, die);
  }
  return die;
}

export function bardInspirationDie(level) {
  return level >= 15 ? 12 : level >= 10 ? 10 : level >= 5 ? 8 : 6;
}

export const jackOfAllTradesBonus = (char) => {
  const bard = parseClassLevels(String(char?.classLine || char?.shortClass || ''), ['Bardo', 'Barda'])[0];
  return bard && bard.level >= 2 ? Math.floor(profBonus(char.level) / 2) : 0;
};

export const skillTotal = (char, skill) => {
  const base = mod(char.stats[skill.attr]);
  const prof = Number(char.skills?.[skill.key]) || 0;
  const jack = prof === 0 ? jackOfAllTradesBonus(char) : 0;
  return base + prof * profBonus(char.level) + jack + feyCheckBonus(char, skill.attr);
};

export const paladinAuraBonus = (char) => {
  const paladin = parseClassLevels(String(char?.classLine || char?.shortClass || ''), ['Paladín', 'Paladina'])[0];
  if (!paladin || paladin.level < 6 || char?.dead || char?.deathSaves?.dead) return 0;
  if (effectiveRollMode(char, 'attack').cannotAct) return 0;
  return Math.max(1, mod(char?.stats?.car ?? 10));
};

export const auraSaveBonus = (char, allies = []) => {
  const bonuses = [paladinAuraBonus(char), ...(allies || []).map(paladinAuraBonus)];
  return Math.max(0, ...bonuses);
};

export const saveTotal = (char, key, allies = []) =>
  mod(char.stats[key]) + (char.savesProf?.[key] ? profBonus(char.level) : 0) + auraSaveBonus(char, allies);

export const passiveSkill = (char, skillKey, attr) => {
  const prof = Number(char.skills?.[skillKey]) || 0;
  const jack = prof === 0 ? jackOfAllTradesBonus(char) : 0;
  return 10 + mod(char.stats[attr]) + prof * profBonus(char.level) + jack + feyCheckBonus(char, attr) +
    (hasFeat(char, 'observador') && ['percepcion', 'investigación'].includes(skillKey) ? 5 : 0);
};

export const passivePerception = (char) => passiveSkill(char, 'percepcion', 'sab');
export const passiveInvestigation = (char) => passiveSkill(char, 'investigación', 'int');
export const passiveInsight = (char) => passiveSkill(char, 'perspicacia', 'sab');

export const effectiveMaxHp = (char) => {
  const base = Math.max(1, Number(char?.hp?.max) || 1);
  return (char?.exhaustion || 0) >= 4 ? Math.max(1, Math.floor(base / 2)) : base;
};

export const effectiveCurrentHp = (char) =>
  Math.min(Math.max(0, Number(char?.hp?.current) || 0), effectiveMaxHp(char));

const ARMOR_RULES = [
  { pattern: /cuero tachonado/, category: 'light', base: 12, dexCap: Infinity, stealthDisadvantage: false },
  { pattern: /cuero/, category: 'light', base: 11, dexCap: Infinity, stealthDisadvantage: false },
  { pattern: /acolchada/, category: 'light', base: 11, dexCap: Infinity, stealthDisadvantage: true },
  { pattern: /camisa de malla/, category: 'medium', base: 13, dexCap: 2, stealthDisadvantage: false },
  { pattern: /semiplacas|media armadura/, category: 'medium', base: 15, dexCap: 2, stealthDisadvantage: true },
  { pattern: /coraza|peto/, category: 'medium', base: 14, dexCap: 2, stealthDisadvantage: false },
  { pattern: /escamas|pieles/, category: 'medium', base: 14, dexCap: 2, stealthDisadvantage: true },
  { pattern: /cota de malla|malla completa/, category: 'heavy', base: 16, dexCap: 0, strength: 10, stealthDisadvantage: true },
  { pattern: /armadura laminada|laminas/, category: 'heavy', base: 17, dexCap: 0, strength: 15, stealthDisadvantage: true },
  { pattern: /placas/, category: 'heavy', base: 18, dexCap: 0, strength: 15, stealthDisadvantage: true },
  { pattern: /anillas|anillada/, category: 'heavy', base: 14, dexCap: 0, stealthDisadvantage: true },
];

const ARMOR_PROFICIENCIES = {
  'bárbaro': ['light', 'medium', 'shield'],
  'bardo': ['light'],
  'clérigo': ['light', 'medium', 'shield'],
  'druida': ['light', 'medium', 'shield'],
  'guerrero': ['light', 'medium', 'heavy', 'shield'],
  'monje': [],
  'paladín': ['light', 'medium', 'heavy', 'shield'],
  'explorador': ['light', 'medium', 'shield'],
  'pícaro': ['light'],
  'hechicero': [],
  'brujo': ['light'],
  'mago': [],
};

const MULTICLASS_ARMOR_PROFICIENCIES = {
  'bárbaro': ['shield'],
  'bardo': ['light'],
  'clérigo': ['light', 'medium', 'shield'],
  'druida': ['light', 'medium', 'shield'],
  'guerrero': ['light', 'medium', 'shield'],
  'monje': [],
  'paladín': ['light', 'medium', 'shield'],
  'explorador': ['light', 'medium', 'shield'],
  'pícaro': ['light'],
  'hechicero': [],
  'brujo': ['light'],
  'mago': [],
};

const proficienciesForClasses = (classes) => new Set(classes.flatMap((entry, index) =>
    (index === 0
      ? ARMOR_PROFICIENCIES[entry.name.toLowerCase()]
      : MULTICLASS_ARMOR_PROFICIENCIES[entry.name.toLowerCase()]) || [],
  ));

export const armorProficienciesFor = (char) => {
  const proficiencies = proficienciesForClasses(parseClassLevels(char?.classLine, Object.keys(ARMOR_PROFICIENCIES)));
  if (hasFeat(char, 'ligeramente-acorazado')) proficiencies.add('light');
  if (hasFeat(char, 'moderadamente-acorazado')) {
    proficiencies.add('medium');
    proficiencies.add('shield');
  }
  if (hasFeat(char, 'acorazado')) proficiencies.add('heavy');
  return proficiencies;
};

const equippedArmorItems = (char) =>
  (char?.inventory || [])
    .filter((item) => item.equipped)
    .map((item) => {
      const name = String(item.name || '').toLowerCase();
      const slot = classifyItem(item);
      const shield = slot === 'off' && /escudo|broquel|rodela/.test(name);
      const armor = slot === 'body' && ARMOR_RULES.find((rule) => rule.pattern.test(name));
      const magicBonus = Number(name.match(/\+([1-3])(?:\b|$)/)?.[1]) || 0;
      return { item, name, shield, armor, magicBonus };
    });

export const armorRuleEffects = (char) => {
  const equipped = equippedArmorItems(char);
  const armor = equipped.find((entry) => entry.armor)?.armor || null;
  const shield = equipped.some((entry) => entry.shield);
  const classes = parseClassLevels(char?.classLine, Object.keys(ARMOR_PROFICIENCIES));
  const proficiencies = armorProficienciesFor(char);
  const knownClass = classes.length > 0;
  const nonProficient =
    Boolean(knownClass && armor && !proficiencies.has(armor.category)) ||
    Boolean(knownClass && shield && !proficiencies.has('shield'));
  return {
    nonProficient,
    shield,
    stealthDisadvantage: Boolean(armor?.stealthDisadvantage && !(armor.category === 'medium' && hasFeat(char, 'maestro-armadura-media'))),
    speedPenalty: armor?.strength && Number(char?.stats?.fue || 10) < armor.strength ? 3 : 0,
  };
};

export const effectiveRollMode = (char, kind, requested = 'normal', ability = null, skillKey = null) => {
  const conditions = Array.isArray(char?.conditions) ? char.conditions : [];
  const armorEffects = armorRuleEffects(char);
  let advantage = requested === 'adv';
  if (kind === 'ability' && skillKey === 'atletismo' && ability === 'fue' &&
      specializationLevel(char, 'Guerrero', 'Campeón')) advantage = true;
  if (kind === 'ability' && skillKey === 'initiative' && initiativeProfile(char).advantage) advantage = true;
  if (kind === 'ability' && hasFeat(char, 'actor') && ['engaño', 'interpretación'].includes(skillKey)) advantage = true;
  let disadvantage = requested === 'dis';
  const cannotAct =
    kind === 'attack' &&
    ((Number(typeof char?.hp === 'number' ? char.hp : char?.hp?.current) <= 0) ||
      ['Incapacitado', 'Paralizado', 'Petrificado', 'Aturdido', 'Inconsciente'].some((condition) =>
        conditions.includes(condition),
      ));
  const autoFail =
    kind === 'save' &&
    ['fue', 'des'].includes(ability) &&
    ['Paralizado', 'Petrificado', 'Aturdido', 'Inconsciente'].some((condition) =>
      conditions.includes(condition),
    );

  if ((kind === 'ability' || kind === 'attack') &&
      ['Envenenado', 'Asustado'].some((condition) => conditions.includes(condition))) {
    disadvantage = true;
  }
  if (kind === 'ability' && Number(char?.exhaustion) >= 1) disadvantage = true;
  if ((kind === 'attack' || kind === 'save') && Number(char?.exhaustion) >= 3) disadvantage = true;
  if (kind === 'attack' &&
      ['Cegado', 'Restringido', 'Derribado'].some((condition) => conditions.includes(condition))) {
    disadvantage = true;
  }
  if (kind === 'attack' && conditions.includes('Invisible')) advantage = true;
  if (kind === 'save' && ability === 'des' && conditions.includes('Restringido')) {
    disadvantage = true;
  }
  if (armorEffects.nonProficient &&
      ((kind === 'ability' || kind === 'save') && ['fue', 'des'].includes(ability) ||
        kind === 'attack' && (!ability || ['fue', 'des'].includes(ability)))) {
    disadvantage = true;
  }
  if (armorEffects.stealthDisadvantage && kind === 'ability' && skillKey === 'sigilo') {
    disadvantage = true;
  }

  return {
    mode: advantage === disadvantage ? 'normal' : advantage ? 'adv' : 'dis',
    autoFail,
    cannotAct,
  };
};

export const needsDeathSave = (char) =>
  Number(char?.hp?.current) === 0 && !char.dead && !char.deathSaves?.dead && !char.deathSaves?.stable;

export function activeCharacterConditions(char, fallback = []) {
  const conditions = Array.isArray(char?.conditions) ? char.conditions : fallback;
  return char?.concentration && !conditions.includes('Concentración')
    ? [...conditions, 'Concentración'] : conditions;
}

export function endConcentration(char) {
  return {
    ...char,
    concentration: null,
    concentrationId: null,
    ...(char.concentration || char.conditions?.includes('Concentración')
      ? { conditions: activeCharacterConditions(char).filter(item => item !== 'Concentración') } : {}),
  };
}

// Ajustar el contador manualmente no es un ataque y no consume PG temporales.
export function setCurrentHp(char, value) {
  if (!Number.isSafeInteger(value) || value < 0 || char.dead || char.deathSaves?.dead) return char;
  const current = Math.min(effectiveMaxHp(char), value);
  if (current === char.hp.current) return char;
  const next = { ...char, hp: { ...char.hp, current } };
  if (current === 0 || char.hp.current === 0) {
    next.deathSaves = { ok: 0, fail: 0, stable: false, dead: false };
  }
  return current === 0 ? endConcentration(next) : next;
}

export function healCharacter(char, amount) {
  const before = effectiveCurrentHp(char);
  const gain = Math.min(effectiveMaxHp(char) - before, amount);
  if (!Number.isSafeInteger(amount) || gain <= 0) return char;
  return setCurrentHp(char, before + gain);
}

// Pueden seguir visibles avisos de varios golpes. Un aviso antiguo nunca debe
// deshacer también los golpes, las salvaciones o los lanzamientos posteriores.
export function undoHpChange(current, before, after) {
  const fields = ['hp', 'deathSaves', 'dead', 'concentration', 'concentrationId'];
  if (before.arcaneWard !== after.arcaneWard) fields.push('arcaneWard');
  if (before.conditions !== after.conditions) fields.push('conditions');
  if (fields.some(key => current[key] !== after[key])) return current;
  return { ...current, ...Object.fromEntries(fields.map(key => [key, before[key]])) };
}

export const applyCharacterDamage = (char, rawDamage, critical = false, damageType = '') => {
  let incoming = Math.max(0, Math.floor(Number(rawDamage) || 0));
  if (hasFeat(char, 'maestro-armadura-pesada') && damageType && /contundente|perforante|cortante/i.test(String(damageType))) {
    const armor = equippedArmorItems(char).some(entry => entry.armor?.category === 'heavy');
    if (armor) incoming = Math.max(0, incoming - profBonus(char.level));
  }
  const wardAbsorbed = char.arcaneWard > 0 && specializationLevel(char, 'Mago', 'Escuela de Abjuración')
    ? Math.min(incoming, char.arcaneWard) : 0;
  const damage = incoming - wardAbsorbed;
  const hp = char?.hp || { current: 0, max: 1, temp: 0 };
  const temp = Math.max(0, Number(hp.temp) || 0);
  const maxHp = effectiveMaxHp(char);
  const currentBefore = Math.min(Math.max(0, Number(hp.current) || 0), maxHp);
  const absorbed = Math.min(temp, damage);
  const hpDamage = damage - absorbed;
  const current = Math.max(0, currentBefore - hpDamage);
  const overflow = Math.max(0, hpDamage - currentBefore);
  const deathSaves = {
    ok: Math.max(0, Number(char.deathSaves?.ok) || 0),
    fail: Math.max(0, Number(char.deathSaves?.fail) || 0),
    ...(char.deathSaves || {}),
  };
  deathSaves.ok = Math.max(0, Number(deathSaves.ok) || 0);
  deathSaves.fail = Math.max(0, Number(deathSaves.fail) || 0);
  let dead = Boolean(char.dead || deathSaves.dead);

  if (currentBefore <= 0 && damage > 0 && !dead) {
    deathSaves.ok = 0;
    deathSaves.fail = Math.min(3, (deathSaves.stable ? 0 : deathSaves.fail) + (critical ? 2 : 1));
    deathSaves.stable = false;
    dead = deathSaves.fail >= 3 || damage >= maxHp;
  } else if (currentBefore > 0 && current === 0) {
    deathSaves.ok = 0;
    deathSaves.fail = 0;
    deathSaves.stable = false;
    dead = overflow >= maxHp;
  }
  if (dead) deathSaves.dead = true;

  return {
    character: {
      ...(current === 0 ? endConcentration(char) : char),
      ...(wardAbsorbed ? { arcaneWard: char.arcaneWard - wardAbsorbed } : {}),
      hp: { ...hp, current, temp: temp - absorbed },
      deathSaves,
      dead,
    },
    damage,
    wardAbsorbed,
    absorbed,
    hpDamage,
    current,
    dead,
  };
};

export const resolveDeathSave = (char, d20) => {
  if (!needsDeathSave(char)) {
    return { character: char, result: 'ignored' };
  }
  const roll = Math.max(1, Math.min(20, Math.floor(Number(d20) || 1)));
  const deathSaves = {
    ok: Math.max(0, Number(char.deathSaves?.ok) || 0),
    fail: Math.max(0, Number(char.deathSaves?.fail) || 0),
    ...(char.deathSaves || {}),
    stable: false,
  };
  deathSaves.ok = Math.max(0, Number(deathSaves.ok) || 0);
  deathSaves.fail = Math.max(0, Number(deathSaves.fail) || 0);
  let current = Number(char.hp.current) || 0;
  let dead = Boolean(char.dead || deathSaves.dead);
  let result;
  if (roll === 20) {
    current = 1;
    deathSaves.ok = 0;
    deathSaves.fail = 0;
    result = 'revived';
  } else if (roll === 1) {
    deathSaves.fail = Math.min(3, deathSaves.fail + 2);
    result = 'critical-failure';
  } else if (roll >= 10) {
    deathSaves.ok = Math.min(3, deathSaves.ok + 1);
    result = 'success';
  } else {
    deathSaves.fail = Math.min(3, deathSaves.fail + 1);
    result = 'failure';
  }
  if (deathSaves.fail >= 3) {
    dead = true;
    deathSaves.dead = true;
    result = 'dead';
  } else if (deathSaves.ok >= 3) {
    deathSaves.stable = true;
    deathSaves.fail = 0;
    result = 'stable';
  }
  if (current > 0) {
    deathSaves.ok = 0;
    deathSaves.fail = 0;
    deathSaves.stable = false;
    deathSaves.dead = false;
    dead = false;
  }
  return {
    character: { ...char, hp: { ...char.hp, current }, deathSaves, dead },
    result,
    roll,
  };
};

export const hitDiceCounts = (formula) =>
  [...String(formula || '').matchAll(/(\d+)d(\d+)/gi)].reduce((counts, match) => {
    counts[match[2]] = (counts[match[2]] || 0) + Number(match[1]);
    return counts;
  }, {});

export const hitDiceSpentByType = (char) => {
  const counts = hitDiceCounts(char?.hitDice);
  const available = { ...counts };
  const stored = char?.hitDiceSpentByType;
  if (stored && typeof stored === 'object') {
    return Object.fromEntries(
      Object.entries(counts).map(([sides, count]) => [
        sides,
        Math.min(count, Math.max(0, Number(stored[sides]) || 0)),
      ]),
    );
  }
  let untypedSpent = Math.max(0, Number(char?.hitDiceSpent) || 0);
  for (const sides of Object.keys(available).sort((a, b) => Number(b) - Number(a))) {
    const spent = Math.min(available[sides], untypedSpent);
    available[sides] = spent;
    untypedSpent -= spent;
  }
  return available;
};

const spentHitDiceTotal = (spent) =>
  Object.values(spent).reduce((sum, count) => sum + count, 0);

const recoverHitDice = (char) => {
  const counts = hitDiceCounts(char?.hitDice);
  const spent = hitDiceSpentByType(char);
  let toRecover = Math.min(
    spentHitDiceTotal(spent),
    Math.max(1, Math.floor(Object.values(counts).reduce((sum, count) => sum + count, 0) / 2)),
  );
  for (const sides of Object.keys(spent).sort((a, b) => Number(b) - Number(a))) {
    const recovered = Math.min(spent[sides], toRecover);
    spent[sides] -= recovered;
    toRecover -= recovered;
  }
  return { hitDiceSpentByType: spent, hitDiceSpent: spentHitDiceTotal(spent) };
};

const legacySpeedToMeters = (speed) => Math.round((Number(speed) || 0) * 0.3 * 10) / 10;

const LEGACY_ITEM_WEIGHTS_KG = new Map([
  ['Ropa de Explorador (sin armadura)|2', 0.9],
  ['Hacha Grande + Jabalinas (x4)|15', 6.8],
  ['Paquete de Explorador|59', 26.8],
  ['Armadura de Cuero|13', 5.9],
  ['Estoque + Daga|5', 2.3],
  ['Kit de Artista|12', 5.4],
  ['Componentes y foco arcano|1', 0.5],
  ['Dagas (x2) + Foco Arcano|3', 1.4],
  ['Paquete de Erudito|8', 3.6],
  ['Cota de Escamas + Escudo|47', 21.3],
  ['Cota de Escamas + Escudo|48', 21.8],
  ['Maza + Símbolo Sagrado|6', 2.7],
  ['Paquete de Sacerdote|20', 9.1],
  ['Cuero + Escudo de Madera|18', 8.2],
  ['Arco Largo + Flechas (x20)|3', 1.4],
  ['Cota de Malla + Escudo|65', 29.5],
  ['Espada Larga + Jabalinas (x5)|13', 5.9],
  ['Ropa Arcana|3', 1.4],
  ['Paquete de Dungeonero|12', 5.4],
  ['Ropa de Erudito|3', 1.4],
  ['Bastón + Daga|5', 2.3],
  ['Grimorio + componentes|4', 1.8],
  ['Vestiduras de Monje|3', 1.4],
  ['Cota de Malla + Escudo de Templario|61', 27.7],
  ['Dagas (x2) + Ballesta Ligera|7', 3.2],
  ['Herramientas de Ladrón + Disfraz|4', 1.8],
  ['Paquete de Granuja|10', 4.5],
  ['Dagas (x2)|2', 0.9],
  ['Armadura de Placas (Equipada)|65', 29.5],
  ['Espada Larga Solar +1|3', 1.4],
  ['Escudo de Templario (+2 CA)|6', 2.7],
  ['Poción de Curación Superior (x3)|1.5', 0.7],
  ['Armadura de Cuero Tachonado|13', 5.9],
  ['Dagas Gemelas (x2)|2', 0.9],
  ['Herramientas de Ladrón|1', 0.5],
]);

const LEGACY_ATTACK_RANGES_M = {
  '30/120': '9/36 m',
  '80/320': '24/96 m',
  '150/600': '45/180 m',
};

export const toMetricDistanceText = (text) => {
  if (typeof text !== 'string') return text;
  const toMeters = (value) =>
    (Math.round(Number(value.replace(',', '.')) * 0.3 * 10) / 10)
      .toLocaleString('es-ES');
  return text
    .replace(
      /(\d+(?:[.,]\d+)?)\s*\/\s*(\d+(?:[.,]\d+)?)\s*(?:ft|feet|foot|pies|pie)\b/gi,
      (_, normal, long) => `${toMeters(normal)}/${toMeters(long)} m`,
    )
    .replace(/(\d+(?:[.,]\d+)?)\s*(?:ft|feet|foot|pies|pie)\b/gi, (_, value) => `${toMeters(value)} m`);
};

// Fichas creadas antes de separar los objetos agrupados del equipo inicial.
export const splitGroupedItems = (char) => {
  if (!char?.inventory?.some((item) => Object.hasOwn(STARTING_ITEM_PARTS, item?.name))) return char;
  return { ...char, inventory: char.inventory.flatMap(splitStartingItem) };
};

export const toMetricCharacter = (char) => splitGroupedItems(convertToMetric(char));

const convertToMetric = (char) => {
  if (char?.measurementSystem === 'metric') return char;
  return {
    ...char,
    speed: legacySpeedToMeters(char?.speed),
    inventory: Array.isArray(char?.inventory)
      ? char.inventory.map((item) => ({
          ...item,
          weight:
            LEGACY_ITEM_WEIGHTS_KG.get(`${item.name}|${item.weight}`) ?? item.weight,
        }))
      : char?.inventory,
    attacks: Array.isArray(char?.attacks)
      ? char.attacks.map((attack) => ({
          ...attack,
          type: (toMetricDistanceText(attack.type) || '').replace(
            /\((30\/120|80\/320|150\/600)\)/g,
            (_, range) => `(${LEGACY_ATTACK_RANGES_M[range]})`,
          ),
        }))
      : char?.attacks,
    traits: Array.isArray(char?.traits)
      ? char.traits.map((trait) => ({
          ...trait,
          desc: toMetricDistanceText(trait.desc),
        }))
      : char?.traits,
    notes: toMetricDistanceText(char?.notes),
    measurementSystem: 'metric',
  };
};

export const classSpeedBonus = (char) => {
  const line = String(char?.classLine || char?.shortClass || '');
  const equipped = equippedArmorItems(char);
  const armor = equipped.find((entry) => entry.armor)?.armor || null;
  const shield = equipped.some((entry) => entry.shield);
  const classLevel = (names) => parseClassLevels(line, names)[0]?.level || 0;
  let bonus = 0;
  if (classLevel(['Bárbaro', 'Bárbara']) >= 5 && armor?.category !== 'heavy') bonus += 3;
  if (classLevel(['Explorador', 'Exploradora']) >= 6 && armor?.category !== 'heavy') bonus += 3;
  const monk = classLevel(['Monje']);
  if (monk >= 2 && !armor && !shield) {
    bonus += monk >= 18 ? 9 : monk >= 14 ? 7.5 : monk >= 10 ? 6 : monk >= 6 ? 4.5 : 3;
  }
  return bonus;
};

export const effectiveSpeed = (char) => {
  const ex = char?.exhaustion || 0;
  if (ex >= 5) return 0;
  if (['Agarrado', 'Restringido', 'Paralizado', 'Petrificado', 'Aturdido', 'Inconsciente']
    .some((condition) => char?.conditions?.includes(condition))) return 0;
  const featBonus = hasFeat(char, 'veloz') ? 3 : 0;
  const base = Math.max(0, (Number(char?.speed) || 9) + classSpeedBonus(char) + featBonus - armorRuleEffects(char).speedPenalty);
  return ex >= 2 ? base / 2 : base;
};

export const effectiveSpeedMeters = (char) => effectiveSpeed(char);

export const computeArmorAc = (char) => {
  const equipped = equippedArmorItems(char);
  const dex = mod(char?.stats?.des ?? 10);
  let baseAc = null;
  let shieldBonus = 0;
  for (const entry of equipped) {
    if (entry.shield) shieldBonus = Math.max(shieldBonus, 2 + entry.magicBonus);
    if (entry.armor) {
      const dexCap = entry.armor.category === 'medium' && hasFeat(char, 'maestro-armadura-media')
        ? 3 : entry.armor.dexCap;
      const dexBonus = dexCap === 0 ? 0 : Math.min(dexCap, dex);
      const armorAc = entry.armor.base + dexBonus + entry.magicBonus;
      baseAc = Math.max(baseAc ?? 0, armorAc);
    }
  }
  const classLine = String(char?.classLine || '').toLowerCase();
  const hasScales = Boolean(specializationLevel(char, 'Hechicero', 'Linaje Dracónido') ||
    (!shieldBonus && specializationLevel(char, 'Bardo', 'Colegio de la Danza')));
  const isBarbarian = classLine.includes('bárbaro');
  const isMonk = classLine.includes('monje');
  if (baseAc === null && !shieldBonus && !isBarbarian && !isMonk && !hasScales) return null;
  const candidates = [];
  if (isBarbarian) candidates.push(10 + dex + mod(char?.stats?.con ?? 10));
  if (isMonk && !shieldBonus) candidates.push(10 + dex + mod(char?.stats?.sab ?? 10));
  if (hasScales) candidates.push(10 + dex + mod(char.stats?.car ?? 10));
  const naturalAc = candidates.length ? Math.max(...candidates) : 10 + dex;
  return (baseAc ?? naturalAc) + shieldBonus;
};

export const hpPct = (char) =>
  Math.max(0, Math.min(100, Math.round((effectiveCurrentHp(char) / effectiveMaxHp(char)) * 100)));

export const hpTone = (char) => {
  const pct = hpPct(char);
  if (pct >= 50) return 'hp';
  if (pct >= 25) return 'warning';
  return 'danger';
};

export const hpBadge = (char) => {
  const pct = hpPct(char);
  if (pct >= 50) return { label: `Óptimo (${pct}%)`, cls: 'bg-semantic-hp/15 text-semantic-hp' };
  if (pct >= 25) return { label: `Herido (${pct}%)`, cls: 'bg-semantic-warning/15 text-semantic-warning' };
  return {
    label: char.hp.current === 0 ? 'Inconsciente (0%)' : `Crítico (${pct}%)`,
    cls: 'bg-semantic-danger/15 text-semantic-danger',
  };
};

export const hpBarClass = (char) => {
  const tone = hpTone(char);
  if (tone === 'hp') return 'bg-semantic-hp';
  if (tone === 'warning') return 'bg-semantic-warning';
  return 'bg-semantic-danger';
};

export const hpTextClass = (char) => {
  const tone = hpTone(char);
  if (tone === 'hp') return 'text-semantic-hp';
  if (tone === 'warning') return 'text-semantic-warning';
  return 'text-semantic-danger';
};

export const allSkills = () => SKILLS;

export const coinsWeight = (char) => {
  const c = char?.coins || {};
  const total =
    (Number(c.pc) || 0) +
    (Number(c.pp) || 0) +
    (Number(c.pe) || 0) +
    (Number(c.po) || 0) +
    (Number(c.ppt) || 0);
  return Math.round((total / 50) * 0.45 * 100) / 100;
};

export const inventoryWeight = (char) => {
  const items = (char.inventory || []).reduce(
    (sum, item) => sum + (Number(item.weight) || 0) * (Math.max(1, Number(item.quantity) || 1)),
    0,
  );
  return Math.round((items + (char?.trackCoinWeight ? coinsWeight(char) : 0)) * 100) / 100;
};

export const carryingCapacity = (char) => Math.round((char?.stats?.fue || 10) * 6.8 * 10) / 10;

export const jumpDistances = (char) => {
  const fue = Number(char?.stats?.fue) || 10;
  const jump = specializationLevel(char, 'Pícaro', 'Ladrón') ? Math.max(fue, Number(char.stats?.des) || 0) : fue;
  return {
    longJump: Math.round(jump * 0.3 * 10) / 10,
    highJump: Math.max(0.3, Math.round((0.9 + mod(jump) * 0.3) * 10) / 10),
    pushDragKg: Math.round(fue * 13.6 * 10) / 10,
  };
};

export const applyRest = (char, type) => {
  if (char.dead || char.deathSaves?.dead) return char;
  const darkness = char.subclassEffects?.darkness;
  if (darkness && darkness.id === char.concentrationId) char = endConcentration(char);
  char = {
    ...char,
    ...(char.featureTurn && { featureTurn: null }),
    ...(char.subclassEffects && { subclassEffects: {} }),
    ...(char.combatInspiration && { combatInspiration: null }),
  };
  const ordinarySlots = characterSpellSlots(char);
  const pactSlots = characterPactSlots(char);
  if (type === 'short') {
    return {
      ...char,
      pactSlots: char.pactLevel ? pactSlots.map(() => true) : char.pactSlots,
      slots: ordinarySlots,
      traits: (char.traits || []).map((t) =>
        (t.maxUses && t.resetOn === 'short') || (t.maxUses && t.resetOn === 'short-or-long') ? { ...t, uses: t.maxUses } : t,
      ),
      resources: (char.resources || []).map((r) =>
        r.recoverOne ? { ...r, current: Math.min(r.max, r.current + 1) }
          : r.resetOn === 'short' ? { ...r, current: r.max } : r,
      ),
    };
  }
  const nextEx = Math.max(0, (char.exhaustion || 0) - 1);
  const nextMax = nextEx >= 4 ? Math.max(1, Math.floor(char.hp.max / 2)) : char.hp.max;
  return {
    ...endConcentration(char),
    exhaustion: nextEx,
    ...(char.arcaneWard != null ? { arcaneWard: null } : {}),
    ...(char.portents ? { portents: null } : {}),
    hp: { ...char.hp, current: nextMax, temp: 0 },
    ...recoverHitDice(char),
    deathSaves: char.hp.current === 0
      ? { ok: 0, fail: 0, stable: false, dead: false }
      : char.deathSaves,
    pactSlots: char.pactLevel ? pactSlots.map(() => true) : char.pactSlots,
    slots: Object.fromEntries(
      Object.entries(ordinarySlots).map(([lvl, arr]) => [lvl, arr.map(() => true)]),
    ),
    traits: (char.traits || []).map((t) => ({
      ...(t.maxUses ? { ...t, uses: t.maxUses } : t),
      ...(t.freeSpellUses ? { freeSpellUses: Object.fromEntries(Object.keys(t.freeSpellUses).map(id => [id, 1])) } : {}),
    }),
    ),
    resources: (char.resources || []).map((r) => ({ ...r, current: r.max })),
  };
};



const CLASS_CASTING_ABILITY = {
  Bardo: 'car', Brujo: 'car', Clérigo: 'sab', Druida: 'sab', Explorador: 'sab',
  Hechicero: 'car', Mago: 'int', Paladín: 'car',
};

export const castingAbility = (char) =>
  ['car', 'sab', 'int'].includes(char?.casting) ? char.casting : 'car';

export const castingAbilityForSpell = (char, spell) => {
  const featSpellOwner = ['tocado-hadas', 'tocado-sombras', 'lanzador-rituales', 'telepatico']
    .find(featId => hasFeat(char, featId) && (
      featChoicesFor(char, featId).spells?.map(Number).includes(Number(spell?.id)) ||
      (featId === 'tocado-hadas' && Number(spell?.id) === 200) ||
      (featId === 'tocado-sombras' && Number(spell?.id) === 41) ||
      (featId === 'telepatico' && Number(spell?.id) === 201)
    ));
  const featAbility = featSpellOwner && featChoicesFor(char, featSpellOwner).spellAbility;
  if (['car', 'sab', 'int'].includes(featAbility)) return featAbility;
  const spellClasses = Array.isArray(spell?.classes) ? spell.classes : [];
  if (!spellClasses.length) return castingAbility(char);
  const known = parseClassLevels(String(char?.classLine || char?.shortClass || ''), Object.keys(CLASS_CASTING_ABILITY));
  const owner = known.find(entry => spellClasses.includes(entry.name))
    || known.find(entry => entry.name === 'Guerrero' && entry.subclass === 'Caballero Arcano' && spellClasses.includes('Mago'))
    || known.find(entry => entry.name === 'Pícaro' && entry.subclass === 'Bribón Arcano' && spellClasses.includes('Mago'));
  if (!owner) return castingAbility(char);
  return CLASS_CASTING_ABILITY[owner.name] || (['Guerrero', 'Pícaro'].includes(owner.name) ? 'int' : castingAbility(char));
};

export const castingModifier = (char, spell = null) => {
  const ability = spell ? castingAbilityForSpell(char, spell) : castingAbility(char);
  const raw = char?.stats?.[ability];
  const score = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
  return mod(Number.isFinite(score) ? score : 10);
};

export const spellStats = (char, spell = null) => {
  const bonus = profBonus(Number(char?.level) || 1);
  const value = castingModifier(char, spell);
  const stats = { dc: 8 + bonus + value, attack: bonus + value };
  return spell ? { ...stats, ability: castingAbilityForSpell(char, spell) } : stats;
};

export const isMeleeWeapon = attack => Boolean(attack?.name && !attack.ranged && attack.bonusSource !== 'spell' &&
  !attack.spell && attack.kind !== 'spell' && !/^(arco|ballesta|honda|dardo|golpe sin armas)\b/i.test(attack.name));

export function getAttackBonus(character, attack, spell = null) {
  if (attack?.bonusSource === 'spell') return spellStats(character, spell).attack;
  const weapon = character?.subclassEffects?.sacred;
  const sacred = weapon && weapon.weapon === attack?.name && isMeleeWeapon(attack) &&
    specializationLevel(character, 'Paladín', 'Juramento de Devoción');
  return (Number(attack?.bonus) || 0) + (sacred ? Math.max(1, mod(character.stats.car ?? 10)) : 0);
}

export const CASTING_LABEL = { car: 'Carisma', sab: 'Sabiduría', int: 'Inteligencia' };
