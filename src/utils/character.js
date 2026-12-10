import { SKILLS } from '../data/dndData';

export const mod = (score) => Math.floor((score - 10) / 2);

export const profBonus = (level) => Math.floor((level - 1) / 4) + 2;

export const MAX_LEVEL = 20;

export const XP_TABLE = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000,
];

export const xpForLevel = (level) => {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, Number(level) || 1));
  return XP_TABLE[clamped - 1];
};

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

export const evaluateEncounter = (heroes, npcs) => {
  const rawXp = npcs.reduce((sum, n) => sum + (Number(n.xp) || 0), 0);
  if (!heroes.length || !npcs.length || rawXp === 0) {
    return { rawXp, adjustedXp: 0, difficulty: 'Trivial' };
  }
  const count = npcs.length;
  const mult = count === 1 ? 1 : count === 2 ? 1.5 : count <= 6 ? 2 : count <= 10 ? 2.5 : count <= 14 ? 3 : 4;
  const adjustedXp = Math.round(rawXp * mult);
  const totals = heroes.reduce(
    (acc, h) => {
      const idx = Math.max(0, Math.min(19, (Number(h.level) || 1) - 1));
      const t = ENCOUNTER_THRESHOLDS[idx];
      return [acc[0] + t[0], acc[1] + t[1], acc[2] + t[2], acc[3] + t[3]];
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
    return { slots: { 3: Array(pactCount).fill(true) }, pactLevel: pactLvl };
  }
  const effectiveLvl = casterType === 'half' ? (level < 2 ? 0 : Math.ceil(level / 2)) : level;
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

export const rollDamageFormula = (formula, critical = false) => {
  const match = String(formula || '').trim().match(/^(\d*)d(\d+)([+-]\d+)?$/i);
  if (!match) return null;
  const baseCount = Math.max(1, parseInt(match[1] || '1', 10));
  const count = critical ? baseCount * 2 : baseCount;
  const sides = Math.max(2, parseInt(match[2], 10));
  const bonus = match[3] ? parseInt(match[3], 10) : 0;
  const rolls = [];
  let total = bonus;
  for (let i = 0; i < count; i += 1) {
    const r = Math.floor(Math.random() * sides) + 1;
    rolls.push(r);
    total += r;
  }
  return {
    total,
    diceExpr: `${count}d${sides}${bonus ? (bonus > 0 ? `+${bonus}` : bonus) : ''}`,
    rolls,
  };
};

export const multiclassCasterSlots = ({ full = 0, half = 0, third = 0 } = {}) => {
  const effective = Math.min(
    20,
    Math.floor(full) + Math.floor(half / 2) + Math.floor(third / 3),
  );
  if (effective <= 0) return {};
  const target = FULL_CASTER_SLOTS[effective] || {};
  return Object.fromEntries(
    Object.entries(target).map(([lvl, count]) => [lvl, Array(count).fill(true)]),
  );
};

const COIN_VALUE_PC = { pc: 1, pp: 10, pe: 50, po: 100, ppt: 1000 };

export const spendCoins = (coins, amount, unit = 'po') => {
  const costPc = Math.max(0, Math.floor(Number(amount) || 0)) * (COIN_VALUE_PC[unit] || 100);
  if (!costPc) return coins;
  const totalPc =
    (Number(coins?.pc) || 0) * 1 +
    (Number(coins?.pp) || 0) * 10 +
    (Number(coins?.pe) || 0) * 50 +
    (Number(coins?.po) || 0) * 100 +
    (Number(coins?.ppt) || 0) * 1000;
  if (totalPc < costPc) return null;
  let rem = totalPc - costPc;
  const ppt = Math.floor(rem / 1000);
  rem %= 1000;
  const po = Math.floor(rem / 100);
  rem %= 100;
  const pe = Math.floor(rem / 50);
  rem %= 50;
  const pp = Math.floor(rem / 10);
  const pc = rem % 10;
  return { pc, pp, pe, po, ppt };
};

export const parseAndRollFormula = (raw) => {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return null;
  const tokens = clean.match(/[+-]?(?:\d*d\d+|\d+)/gi);
  if (!tokens || tokens.join('') !== clean) return null;
  let total = 0;
  const parts = [];
  for (const token of tokens) {
    const sign = token.startsWith('-') ? -1 : 1;
    const body = token.replace(/^[+-]/, '');
    const diceMatch = body.match(/^(\d*)d(\d+)$/i);
    if (diceMatch) {
      const count = Math.min(100, Math.max(1, parseInt(diceMatch[1] || '1', 10)));
      const sides = Math.min(1000, Math.max(2, parseInt(diceMatch[2], 10)));
      const rolls = [];
      let sum = 0;
      for (let i = 0; i < count; i += 1) {
        const r = Math.floor(Math.random() * sides) + 1;
        rolls.push(r);
        sum += r;
      }
      total += sign * sum;
      parts.push(`${sign < 0 ? '-' : parts.length ? '+' : ''}[${rolls.join('+')}]`);
    } else {
      const val = parseInt(body, 10);
      total += sign * val;
      parts.push(`${sign < 0 ? '-' : parts.length ? '+' : ''}${val}`);
    }
  }
  return { total, detail: parts.join('') };
};

export const formatCharacterSummary = (char) => {
  if (!char) return '';
  const attrs = ['fue', 'des', 'con', 'int', 'sab', 'car']
    .map((k) => `${k.toUpperCase()} ${char.stats[k]} (${signed(mod(char.stats[k]))})`)
    .join(' · ');
  const atks = (char.attacks || [])
    .map((a) => `- ${a.name}: ${signed(a.bonus)} al impacto, ${a.dmg} (${a.type})`)
    .join('\n');
  const lines = [
    `**${char.name}** — ${char.classLine} (Nivel ${char.level})`,
    `CA: ${char.ac} | PG: ${char.hp.current}/${char.hp.max}${char.hp.temp ? ` (+${char.hp.temp} temp)` : ''} | Velocidad: ${char.speed.toLocaleString('es-ES')} m | Comp: +${profBonus(char.level)}`,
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

export const skillTotal = (char, skill) => {
  const base = mod(char.stats[skill.attr]);
  const prof = char.skills?.[skill.key] || 0;
  return base + prof * profBonus(char.level);
};

export const saveTotal = (char, key) =>
  mod(char.stats[key]) + (char.savesProf?.[key] ? profBonus(char.level) : 0);

export const passiveSkill = (char, skillKey, attr) => {
  const prof = char.skills?.[skillKey] || 0;
  return 10 + mod(char.stats[attr]) + prof * profBonus(char.level);
};

export const passivePerception = (char) => passiveSkill(char, 'percepcion', 'sab');
export const passiveInvestigation = (char) => passiveSkill(char, 'investigación', 'int');
export const passiveInsight = (char) => passiveSkill(char, 'perspicacia', 'sab');

export const effectiveMaxHp = (char) => {
  const base = Math.max(1, Number(char?.hp?.max) || 1);
  return (char?.exhaustion || 0) >= 4 ? Math.max(1, Math.floor(base / 2)) : base;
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

export const toMetricCharacter = (char) => {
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

export const effectiveSpeed = (char) => {
  const ex = char?.exhaustion || 0;
  if (ex >= 5) return 0;
  const base = Number(char?.speed) || 9;
  return ex >= 2 ? base / 2 : base;
};

export const effectiveSpeedMeters = (char) => effectiveSpeed(char);

export const computeArmorAc = (char) => {
  const equipped = (char?.inventory || []).filter((item) => item.equipped);
  const dex = mod(char?.stats?.des ?? 10);
  let baseAc = null;
  let hasShield = false;
  for (const item of equipped) {
    const n = (item.name || '').toLowerCase();
    if (n.includes('escudo')) {
      hasShield = true;
    } else if (n.includes('placas')) {
      baseAc = Math.max(baseAc ?? 0, 18);
    } else if (n.includes('cota de malla') || n.includes('anillas')) {
      baseAc = Math.max(baseAc ?? 0, 16);
    } else if (n.includes('coraza') || n.includes('escamas') || n.includes('semiplacas')) {
      baseAc = Math.max(baseAc ?? 0, (n.includes('semiplacas') ? 15 : 14) + Math.min(2, dex));
    } else if (n.includes('cuero tachonado')) {
      baseAc = Math.max(baseAc ?? 0, 12 + dex);
    } else if (n.includes('cuero') || n.includes('acolchada')) {
      baseAc = Math.max(baseAc ?? 0, 11 + dex);
    }
  }
  if (baseAc === null && !hasShield) return null;
  return (baseAc ?? 10 + dex) + (hasShield ? 2 : 0);
};

export const hpPct = (char) =>
  Math.max(0, Math.min(100, Math.round((char.hp.current / Math.max(1, char.hp.max)) * 100)));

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
  return {
    longJump: Math.round(fue * 0.3 * 10) / 10,
    highJump: Math.max(0.3, Math.round((0.9 + mod(fue) * 0.3) * 10) / 10),
    pushDragKg: Math.round(fue * 13.6 * 10) / 10,
  };
};

export const applyRest = (char, type) => {
  if (type === 'short') {
    return {
      ...char,
      slots: char.pactLevel
        ? { ...char.slots, 3: (char.slots?.[3] || []).map(() => true) }
        : char.slots,
      traits: (char.traits || []).map((t) =>
        t.maxUses && t.resetOn === 'short' ? { ...t, uses: t.maxUses } : t,
      ),
      resources: (char.resources || []).map((r) =>
        r.resetOn === 'short' ? { ...r, current: r.max } : r,
      ),
    };
  }
  const nextEx = Math.max(0, (char.exhaustion || 0) - 1);
  const nextMax = nextEx >= 4 ? Math.max(1, Math.floor(char.hp.max / 2)) : char.hp.max;
  return {
    ...char,
    exhaustion: nextEx,
    hp: { ...char.hp, current: nextMax },
    concentration: null,
    hitDiceSpent: Math.floor((char.hitDiceSpent || 0) / 2),
    slots: Object.fromEntries(
      Object.entries(char.slots || {}).map(([lvl, arr]) => [lvl, arr.map(() => true)]),
    ),
    traits: (char.traits || []).map((t) =>
      t.maxUses ? { ...t, uses: t.maxUses } : t,
    ),
    resources: (char.resources || []).map((r) => ({ ...r, current: r.max })),
  };
};



export const spellStats = (char) => {
  const ability = char.casting || 'car';
  return {
    dc: 8 + profBonus(char.level) + mod(char.stats[ability]),
    attack: profBonus(char.level) + mod(char.stats[ability]),
  };
};

export const CASTING_LABEL = { car: 'Carisma', sab: 'Sabiduría', int: 'Inteligencia' };
