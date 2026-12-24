import { featSummary } from '../data/featDetails';
import { ATTRS, CLASSES, FEATS, SUBCLASSES } from '../data/dndData';
import { classAdvances } from '../data/classAdvances';
import {
  asiLevelsForClass, characterPactSlots, characterSpellSlots, classSpellSlots,
  computeArmorAc, effectiveMaxHp, getCharExp, hitDiceSpentByType, incrementClassLevel,
  isThirdCasterSubclass, mergeSlotUsage, mod, parseClassLevels, profBonus, setClassSubclass,
} from './character';
import { advancementLine, classInfo, draconicHp, levelHitPoints } from './progression';
import { scaleResources } from './classResources';
import { rewardProgress } from './encounterRewards';
import { applyLevelDecisions, levelDecisionPlan } from './levelDecisions';

const names = CLASSES.map(cls => cls.name);
const prerequisites = {
  Bárbaro: ['fue'], Bardo: ['car'], Brujo: ['car'], Clérigo: ['sab'], Druida: ['sab'],
  Explorador: ['des', 'sab'], Guerrero: ['fue', 'des'], Hechicero: ['car'],
  Mago: ['int'], Monje: ['des', 'sab'], Paladín: ['fue', 'car'], Pícaro: ['des'],
};

function requirement(name, stats) {
  const keys = prerequisites[name];
  const either = name === 'Guerrero';
  const enough = key => Number(stats[key]) >= 13;
  const scores = keys.map(key => ATTRS.find(a => a.key === key).label + ' ' + (stats[key] ?? '—'));
  return {
    met: either ? keys.some(enough) : keys.every(enough),
    text: name + ' (' + scores.join(either ? ' o ' : ' y ') + ')',
  };
}

function subclassAc(before, after, owner) {
  const previous = computeArmorAc(before);
  // Respeta una CA personalizada o el equipo de una multiclase.
  const automatic = previous ?? 10 + mod(before.stats.des);
  const initial = CLASSES.find(c => c.name === owner).ac;
  const fromBuilder = before.ac === initial && !previous && !before.classLine?.includes('/');
  return before.ac === automatic || fromBuilder ? computeArmorAc(after) ?? before.ac : before.ac;
}

// La Forja antigua preseleccionaba la primera opción sin dejar constancia.
export function subclassChoices(char) {
  const { classes, valid } = classInfo(char);
  if (!valid) return [];
  return classes.filter(({ name, level, subclass }) => {
    if (level < 3 || !SUBCLASSES[name]?.length) return false;
    if (!subclass) return true;
    return level === 3 && subclass === SUBCLASSES[name][0] &&
      !char.levelHistory?.some(entry => String(entry).includes(name + ' 3 · ' + subclass));
  });
}

export function chooseSubclass(char, name, subclass, applyMissingBonus = false) {
  const pending = subclassChoices(char).find(c => c.name === name);
  if (!pending || !SUBCLASSES[name].includes(subclass)) return char;
  const { line } = classInfo(char);
  const updated = setClassSubclass(line, name, subclass);
  const classLine = advancementLine(updated, char.classLine || char.shortClass);
  const changing = Boolean(pending.subclass && pending.subclass !== subclass);
  const next = {
    ...char, classLine,
    levelHistory: [...(char.levelHistory || []), name + ' ' + pending.level + ' · ' + subclass],
    ...(changing ? {
      subclassEffects: {}, combatInspiration: null, arcaneWard: null, portents: null,
      lastFeature: null, featureTurn: null,
    } : {}),
  };
  if (isThirdCasterSubclass(name, subclass)) {
    const { slots } = classSpellSlots(parseClassLevels(updated, names), CLASSES);
    next.slots = mergeSlotUsage(slots, characterSpellSlots(char));
    if (!['car', 'sab', 'int'].includes(char.casting)) next.casting = 'int';
  }
  const extra = draconicHp(name, subclass, pending.level);
  if (extra && (!pending.subclass || applyMissingBonus)) {
    next.hp = { ...char.hp, max: char.hp.max + extra };
    next.hp.current = Math.min(effectiveMaxHp(next), char.hp.current + extra);
  }
  next.ac = subclassAc(char, next, name);
  return next;
}

export function levelChoices(char, { classes, valid } = classInfo(char)) {
  if (!valid) return [];
  const current = classes.map(c => c.name);
  return [...current, ...names.filter(name => !current.includes(name))].map(name => {
    const level = classes.find(c => c.name === name)?.level || 0;
    const requirements = level ? [] : [...current, name].map(cls => requirement(cls, char.stats));
    return { name, level, requirements, blocked: requirements.some(req => !req.met) };
  });
}

export function levelForm(char, name = levelChoices(char)[0]?.name) {
  const available = ATTRS.filter(a => char.stats[a.key] < 20);
  const first = available.find(a => char.stats[a.key] <= 18) || available[0];
  return {
    name, heroId: char.id, fromLevel: Number(char.level), fromLine: char.classLine,
    hpMode: 'avg', rolledDie: null, asiMode: '', subclass: '', featId: '', featAbility: '',
    attr1: first?.key, attr2: available.find(a => a.key !== first?.key)?.key,
    fightingStyles: [], maneuvers: [], invocations: [], metamagic: [], expertise: [],
    classFeatureChoices: {}, cantrips: [], spells: [], tomeCantrips: [], tomeRituals: [], replacements: {},
  };
}

export function canAdvance(char, milestones) {
  const { max, ready } = rewardProgress(char, 0);
  return !max && (milestones ? char.milestones >= 1 : ready);
}

// La vista previa y la confirmación usan exactamente la misma transición.
export function previewLevel(char, form, milestones = false) {
  const { line, classes, valid } = classInfo(char);
  if (!valid) return { error: 'Revisa las clases de la ficha. Sus niveles deben sumar el nivel del personaje.' };
  if (char.id !== form.heroId || Number(char.level) !== form.fromLevel || char.classLine !== form.fromLine ||
      !canAdvance(char, milestones)) {
    return { error: 'La ficha o el progreso ha cambiado. Cierra el asistente y revisa el nivel actual.' };
  }
  const choices = levelChoices(char, { classes, valid });
  const choice = choices.find(c => c.name === form.name);
  if (!choice) return { error: 'Elige una clase para continuar.' };
  const { name, level } = choice;
  const cls = CLASSES.find(c => c.name === name);
  const classLevel = level + 1;
  const target = Number(char.level) + 1;
  const die = cls.die;
  const existing = classes.find(c => c.name === name)?.subclass;
  const subclasses = classLevel === 3 && !existing ? SUBCLASSES[name] : null;
  const subclass = subclasses?.includes(form.subclass) ? form.subclass : '';
  const resolvedSubclass = subclass || existing || '';
  let updatedLine = incrementClassLevel(line, name, names);
  if (subclass) updatedLine = setClassSubclass(updatedLine, name, subclass);
  const updated = parseClassLevels(updatedLine, names);
  const classLine = advancementLine(updatedLine, char.classLine || char.shortClass);
  const asi = asiLevelsForClass(name).includes(classLevel);
  const feats = FEATS.filter(ft => ft.category === 'general' && (!ft.prerequisite ||
    (ft.prerequisite === 'spellcasting' && updated.some(c =>
      ['Bardo','Clérigo','Druida','Hechicero','Mago','Paladín','Explorador','Brujo'].includes(c.name) && c.level >= 1))) &&
    !char.traits?.some(t =>
    t.name === 'Dote: ' + ft.name || t.name === ft.name || (ft.legacyName && t.name === 'Dote: ' + ft.legacyName) || (ft.id === 'duro' && t.name?.includes('Duro'))));
  const feat = asi && form.asiMode === 'feat' && feats.find(ft => ft.id === form.featId);
  const stats = { ...char.stats };
  let error = '';
  if (choice.blocked) error = 'Necesitas al menos 13 en los atributos indicados para añadir esta clase.';
  else if (subclasses && !subclass) error = 'Elige una subclase para continuar.';
  else if (asi) {
    const { asiMode, attr1, attr2 } = form;
    if (asiMode === '+2' || asiMode === '+1+1') {
      const keys = asiMode === '+2' ? [attr1] : [attr1, attr2];
      const points = keys.length === 1 ? 2 : 1;
      if (new Set(keys).size !== keys.length ||
          keys.some(key => !ATTRS.some(a => a.key === key) || !(Number(stats[key]) + points <= 20))) {
        error = 'Elige atributos distintos que puedan recibir todos los puntos sin superar 20.';
      } else {
        for (const key of keys) stats[key] = Number(stats[key]) + points;
      }
    } else if (asiMode === 'feat' && !feat) error = 'Elige una dote general que todavía no tengas.';
    else if (asiMode === 'feat' && feat?.abilities?.[0] !== 'asi' &&
      (!feat?.abilities?.includes(form.featAbility) && !feat?.abilities?.includes('any') ||
        !ATTRS.some(a => a.key === form.featAbility && Number(stats[a.key]) < 20))) {
      error = 'Elige una característica válida para la dote. Debe quedar por debajo de 20.';
    } else if (asiMode === 'feat' && feat?.abilities?.[0] === 'any' &&
      !ATTRS.some(a => a.key === form.featAbility && Number(stats[a.key]) < 20)) {
      error = 'Elige una característica que todavía pueda aumentar.';
    }
    else if (!['feat', 'none'].includes(asiMode)) error = 'Elige una mejora, una dote u omitir antes de confirmar.';
    if (!error && asiMode === 'feat' && feat?.abilities?.[0] !== 'asi') {
      stats[form.featAbility] = Number(stats[form.featAbility]) + 1;
    }
  }

  const rolled = form.hpMode === 'roll';
  if (rolled && (!Number.isInteger(form.rolledDie) || form.rolledDie < 1 || form.rolledDie > die)) {
    return { error: 'Repite la tirada de puntos de golpe con el dado de tu clase.' };
  }
  const decisions = levelDecisionPlan(char, form, {
    name, classLevel, subclass: resolvedSubclass, afterLine: updatedLine, targetLevel: target,
  });
  if (!error) error = decisions.error;
  const decisionPatch = applyLevelDecisions(char, form, decisions);
  const conBonus = (mod(stats.con) - mod(char.stats.con)) * target;
  const scales = draconicHp(name, subclass || existing, classLevel) - draconicHp(name, existing, level);
  const gainFor = result => levelHitPoints(char, result, feat?.id) + conBonus + scales;
  const fixedGain = gainFor(die / 2 + 1);
  const gain = rolled ? gainFor(form.rolledDie) : fixedGain;
  const hp = { ...char.hp, max: char.hp.max + gain };
  hp.current = Math.min(effectiveMaxHp({ ...char, hp }), char.hp.current + gain);
  const pattern = new RegExp('(\\d+)d' + die + '\\b');
  const dice = char.hitDice || '';
  const hitDice = pattern.test(dice)
    ? dice.replace(pattern, (_, count) => (Number(count) + 1) + 'd' + die)
    : [dice, '1d' + die].filter(Boolean).join(' + ');

  const slots = classSpellSlots(updated, CLASSES);
  const casting = isThirdCasterSubclass(name, subclass || existing) ? 'int' : cls.casting;
  const abilities = classAdvances(name, classLevel, classes, resolvedSubclass);
  const featUses = feat ? (feat.maxUsesByProf ? profBonus(target) : feat.maxUses) : 0;
  const trait = feat && {
    name: 'Dote: ' + feat.name, desc: featSummary(feat.id) || feat.desc,
    ...(featUses ? { maxUses: featUses, uses: featUses, resetOn: feat.resetOn } : {}),
  };
  const history = [
    'Nv. ' + target, name + ' ' + classLevel, subclass, '+' + gain + ' PG', trait?.name,
    ...ATTRS.filter(a => stats[a.key] > char.stats[a.key]).map(a => a.label + ' ' + stats[a.key]),
    ...abilities.map(([title]) => title),
    ...decisionPatch.history,
  ].filter(Boolean).join(' · ');

  const after = {
    ...char, level: target, stats, hp, hitDice, classLine,
    ...decisionPatch.fields,
    hitDiceSpentByType: hitDiceSpentByType(char),
    shortClass: classLine.replace(/ \([^)]*\)(?= \d+)/g, ''),
    casting: ['car', 'sab', 'int'].includes(char.casting) ? char.casting : casting,
    traits: trait ? [...(char.traits || []), trait] : char.traits,
    initBonus: feat?.id === 'alerta' ? (char.initBonus || 0) + profBonus(target) : char.initBonus,
    slots: Object.keys(slots.slots).length
      ? mergeSlotUsage(slots.slots, characterSpellSlots(char)) : characterSpellSlots(char),
    pactSlots: mergeSlotUsage({ pact: slots.pactSlots }, { pact: characterPactSlots(char) }).pact,
    pactLevel: slots.pactLevel,
    exp: getCharExp(char),
    ...(milestones ? { milestones: char.milestones - 1 } : {}),
    levelHistory: [...(char.levelHistory || []), history],
  };
  if (char.resources?.length) after.resources = scaleResources(after, updated);
  after.ac = subclassAc(char, after, name);
  return {
    choices, choice, asi, feats, subclasses, conBonus, fixedGain, gain, error, scales, decisions,
    promotion: { before: char, className: name, classLevel, die, subclass, abilities },
    after, next: error ? null : after,
  };
}
