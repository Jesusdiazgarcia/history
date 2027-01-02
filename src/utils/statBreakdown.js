import {
  initiativeProfile,
  specializationLevel,
  armorRuleEffects,
  computeArmorAc,
  effectiveMaxHp,
  effectiveSpeed,
  effectiveRollMode,
  exhaustionD20Penalty,
  jackOfAllTradesBonus,
  mod,
  paladinAuraBonus,
  parseClassLevels,
  profBonus,
  saveTotal,
  signed,
  skillTotal,
} from './character.js';
import { classifyItem } from './inventoryVisual.js';
import { ATTRS, SKILLS } from '../data/dndData.js';

const ARMOR_BASE_NAMES = [
  [/cuero tachonado/, 'Cuero tachonado', 12, Infinity],
  [/cuero/, 'Cuero', 11, Infinity],
  [/acolchada/, 'Acolchada', 11, Infinity],
  [/camisa de malla/, 'Camisa de malla', 13, 2],
  [/semiplacas|media armadura/, 'Semiplacas', 15, 2],
  [/coraza|peto/, 'Coraza', 14, 2],
  [/escamas|pieles/, 'Cota de escamas', 14, 2],
  [/cota de malla|malla completa/, 'Cota de malla', 16, 0],
  [/armadura laminada|laminas/, 'Armadura laminada', 17, 0],
  [/placas/, 'Armadura de placas', 18, 0],
  [/anillas|anillada/, 'Armadura de anillas', 14, 0],
];

const CLASS_NAMES = [
  'Bárbaro', 'Bardo', 'Clérigo', 'Druida', 'Guerrero', 'Monje',
  'Paladín', 'Explorador', 'Pícaro', 'Hechicero', 'Brujo', 'Mago',
];

export function buildCharacterStatBreakdown(char) {
  if (!char || typeof char !== 'object') return null;
  const stats = char.stats || {};
  const level = Math.max(1, Number(char.level) || 1);
  const prof = profBonus(level);
  const desMod = mod(Number(stats.des) || 10);
  const conMod = mod(Number(stats.con) || 10);
  const sabMod = mod(Number(stats.sab) || 10);
  const classParts = parseClassLevels(char.classLine, CLASS_NAMES);

  // CA
  const equipped = (Array.isArray(char.inventory) ? char.inventory : []).filter((item) => item?.equipped);
  let bestArmor = null;
  let shieldEntry = null;
  for (const item of equipped) {
    const lower = String(item.name || '').toLowerCase();
    const slot = classifyItem(item);
    const magic = Number(lower.match(/\+([1-3])(?:\b|$)/)?.[1]) || 0;
    if (slot === 'off' && /escudo|broquel|rodela/.test(lower)) {
      if (!shieldEntry || 2 + magic > shieldEntry.bonus) {
        shieldEntry = { name: item.name, bonus: 2 + magic, magic };
      }
    }
    if (slot === 'body') {
      const rule = ARMOR_BASE_NAMES.find(([pattern]) => pattern.test(lower));
      if (rule) {
        const dexPart = rule[3] === 0 ? 0 : Math.min(rule[3], desMod);
        const total = rule[2] + dexPart + magic;
        if (!bestArmor || total > bestArmor.total) {
          bestArmor = { name: item.name, base: rule[2], dexPart, dexCap: rule[3], magic, total };
        }
      }
    }
  }
  const computedAc = computeArmorAc(char);
  const storedAc = Number(char.ac);
  const acEffects = armorRuleEffects(char);
  const lowerClass = String(char.classLine || '').toLowerCase();
  const isBarbarian = lowerClass.includes('bárbaro');
  const isMonk = lowerClass.includes('monje');
  const acIsManual = computedAc === null || (Number.isFinite(storedAc) && storedAc !== computedAc);
  const acParts = [];
  if (!acIsManual) {
    if (bestArmor) {
      acParts.push(`${bestArmor.name}: base ${bestArmor.base}`);
      if (bestArmor.dexCap !== 0) {
        acParts.push(`DES ${signed(bestArmor.dexPart)}${Number.isFinite(bestArmor.dexCap) ? ` (máx. +${bestArmor.dexCap})` : ''}`);
      }
      if (bestArmor.magic > 0) acParts.push(`bono mágico +${bestArmor.magic}`);
    } else if ((specializationLevel(char, 'Hechicero', 'Linaje Dracónido') ||
        (!shieldEntry && specializationLevel(char, 'Bardo', 'Colegio de la Danza'))) &&
        computedAc === 10 + desMod + mod(stats.car) + (shieldEntry?.bonus || 0)) {
      acParts.push('Defensa de subclase sin armadura · base 10', 'DES ' + signed(desMod), 'CAR ' + signed(mod(stats.car)));
    } else if (isBarbarian) {
      acParts.push('Defensa sin armadura (Bárbaro): base 10', `DES ${signed(desMod)}`, `CON ${signed(conMod)}`);
    } else if (isMonk && !shieldEntry) {
      acParts.push('Defensa sin armadura (Monje): base 10', `DES ${signed(desMod)}`, `SAB ${signed(sabMod)}`);
    } else {
      acParts.push('Base sin armadura: 10', `DES ${signed(desMod)}`);
    }
    if (shieldEntry) acParts.push(`${shieldEntry.name}: +${shieldEntry.bonus}`);
  }
  const acNotes = [];
  if (acIsManual) {
    acNotes.push(
      computedAc === null
        ? 'No hay armadura equipada reconocida: el valor se conserva tal como fue configurado manualmente.'
        : `El valor mostrado (${storedAc}) difiere del cálculo automático por equipo (${computedAc}). Se conserva tu ajuste manual sin inventar modificadores.`,
    );
  }
  if (acEffects.nonProficient) acNotes.push('Sin competencia con el equipo actual: desventaja en FUE/DES y sin lanzar conjuros.');
  if (acEffects.stealthDisadvantage) acNotes.push('La armadura equipada impone desventaja en Sigilo.');
  if (acEffects.speedPenalty) acNotes.push(`FUE insuficiente para esta armadura: −${acEffects.speedPenalty} m de velocidad.`);

  // PG
  const baseMaxHp = Math.max(1, Number(char.hp?.max) || 1);
  const maxHp = effectiveMaxHp(char);
  const exhaustion = Number(char.exhaustion) || 0;
  const tempHp = Math.max(0, Number(char.hp?.temp) || 0);
  const hpParts = [`PG máximos registrados: ${baseMaxHp}`];
  if (tempHp > 0) hpParts.push(`PG temporales actuales: +${tempHp} (absorben daño primero)`);
  const exhaustionInfo = {
    level: exhaustion,
    d20Penalty: exhaustionD20Penalty(char),
    speed: effectiveSpeed(char),
  };

  // Competencia
  const profParts = classParts.length > 1
    ? [`Multiclase (${classParts.map((c) => `${c.name} ${c.level}`).join(' + ')}) = nivel total ${level}`]
    : [`Nivel ${level}`];
  profParts.push(`Fórmula: ⌊(${level} − 1) / 4⌋ + 2 = +${prof}`);

  // Iniciativa
  const initiativeParts = [`Modificador de DES (${stats.des ?? 10}): ${signed(desMod)}`];
  const initiative = initiativeProfile(char);
  if (char.initBonus) initiativeParts.push('Otros bonos ' + signed(char.initBonus));
  if (initiative.wisdom) initiativeParts.push('Acechador de las Sombras ' + signed(initiative.wisdom));
  if (initiative.advantage) initiativeParts.push('Ventaja por subclase');

  // Salvaciones
  const aura = paladinAuraBonus(char);
  const saves = ATTRS.map((attr) => {
    const baseMod = mod(Number(stats[attr.key]) || 10);
    const proficient = Boolean(char.savesProf?.[attr.key]);
    const total = saveTotal(char, attr.key);
    const rollInfo = effectiveRollMode(char, 'save', 'normal', attr.key);
    return {
      key: attr.key,
      name: attr.name,
      label: attr.label,
      baseMod,
      profBonusApplied: proficient ? prof : 0,
      auraBonusApplied: aura,
      total,
      mode: rollInfo.mode,
      autoFail: rollInfo.autoFail,
      formula: [`${attr.label} ${signed(baseMod)}`,
        proficient && `Comp. +${prof}`,
        aura && `Aura de protección ${signed(aura)}`,
      ].filter(Boolean).join(' + ') + ` = ${signed(total)}`,
    };
  });

  // Habilidades
  const skills = SKILLS.map((skill) => {
    const attrMeta = ATTRS.find((attr) => attr.key === skill.attr);
    const baseMod = mod(Number(stats[skill.attr]) || 10);
    const mult = Number(char.skills?.[skill.key]) || 0;
    const profPart = mult * prof;
    const total = skillTotal(char, skill);
    const fey = skill.attr === 'car' && specializationLevel(char, 'Explorador', 'Errante Feérico')
      ? Math.max(1, mod(stats.sab ?? 10)) : 0;
    const jack = mult === 0 ? jackOfAllTradesBonus(char) : 0;
    const extra = total - baseMod - profPart - jack - fey;
    const rollInfo = effectiveRollMode(char, 'ability', 'normal', skill.attr, skill.key);
    const profLabel = mult >= 2 ? 'Pericia ×2' : mult === 1 ? 'Competente' : mult > 0 ? `×${mult}` : '';
    return {
      key: skill.key,
      name: skill.name,
      attrLabel: attrMeta?.label || skill.attr.toUpperCase(),
      baseMod,
      profPart,
      profLabel,
      total,
      passive: 10 + total,
      mode: rollInfo.mode,
      formula: [`${attrMeta?.label || skill.attr.toUpperCase()} ${signed(baseMod)}`,
        profLabel && `${profLabel} (${signed(profPart)})`,
        jack && `Aprendiz de todo (${signed(jack)})`,
        fey && `Errante feérico (${signed(fey)})`,
        extra && `Otros (${signed(extra)})`]
        .filter(Boolean).join(' + ') + ' = ' + signed(total),
    };
  });

  return {
    ac: { total: Number.isFinite(storedAc) ? storedAc : computedAc ?? 10, computed: computedAc, isManual: acIsManual, parts: acParts, notes: acNotes },
    hp: { total: maxHp, base: baseMaxHp, temp: tempHp, exhaustion, parts: hpParts },
    exhaustion: exhaustionInfo,
    initiative: { total: initiative.bonus, parts: initiativeParts },
    proficiency: { total: prof, level, isMulticlass: classParts.length > 1, parts: profParts },
    saves,
    skills,
  };
}
