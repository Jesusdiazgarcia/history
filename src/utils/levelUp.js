import { ATTRS, CLASSES, FEATS, SUBCLASSES } from '../data/dndData';
import { classAdvances } from '../data/classAdvances';
import {
  asiLevelsForClass, characterPactSlots, characterSpellSlots, classSpellSlots,
  effectiveMaxHp, getCharExp, hitDiceSpentByType, incrementClassLevel,
  isThirdCasterSubclass, mergeSlotUsage, mod, parseClassLevels, setClassSubclass,
} from './character';
import { advancementLine, levelHitPoints } from './progression';
import { rewardProgress } from './encounterRewards';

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

function classInfo(char) {
  let line = advancementLine(char.classLine || char.shortClass);
  const level = Number(char.level);
  // Una ficha importada puede indicar la clase sin repetir el nivel.
  if (line && !line.includes('/') && !/\d+\s*$/.test(line)) line = advancementLine(line.trim() + ' ' + level);
  const classes = parseClassLevels(line, names);
  const valid = classes.length === line.split('/').length &&
    new Set(classes.map(c => c.name)).size === classes.length &&
    classes.every(c => c.level > 0) && classes.reduce((sum, c) => sum + c.level, 0) === level;
  return { line, classes, valid };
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
    hpMode: 'avg', rolledDie: null, asiMode: '', subclass: '', featId: '',
    attr1: first?.key, attr2: available.find(a => a.key !== first?.key)?.key,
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
  const asi = asiLevelsForClass(name).includes(classLevel);
  const feats = FEATS.filter(ft => !char.traits?.some(t =>
    t.name === 'Dote: ' + ft.name || t.name === ft.name || (ft.id === 'duro' && t.name?.includes('Duro'))));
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
    } else if (asiMode === 'feat' && !feat) error = 'Elige una dote que todavía no tengas.';
    else if (!['feat', 'none'].includes(asiMode)) error = 'Elige una mejora, una dote u omitir antes de confirmar.';
  }

  const rolled = form.hpMode === 'roll';
  if (rolled && (!Number.isInteger(form.rolledDie) || form.rolledDie < 1 || form.rolledDie > die)) {
    return { error: 'Repite la tirada de puntos de golpe con el dado de tu clase.' };
  }
  const conBonus = (mod(stats.con) - mod(char.stats.con)) * target;
  const gainFor = result => levelHitPoints(char, result, feat?.id) + conBonus;
  const fixedGain = gainFor(die / 2 + 1);
  const gain = rolled ? gainFor(form.rolledDie) : fixedGain;
  const hp = { ...char.hp, max: char.hp.max + gain };
  hp.current = Math.min(effectiveMaxHp({ ...char, hp }), char.hp.current + gain);
  const pattern = new RegExp('(\\d+)d' + die + '\\b');
  const dice = char.hitDice || '';
  const hitDice = pattern.test(dice)
    ? dice.replace(pattern, (_, count) => (Number(count) + 1) + 'd' + die)
    : [dice, '1d' + die].filter(Boolean).join(' + ');

  let updatedLine = incrementClassLevel(line, name, names);
  if (subclass) updatedLine = setClassSubclass(updatedLine, name, subclass);
  const updated = parseClassLevels(updatedLine, names);
  const classLine = advancementLine(updatedLine, char.classLine || char.shortClass);
  const slots = classSpellSlots(updated, CLASSES);
  const casting = isThirdCasterSubclass(name, subclass || existing) ? 'int' : cls.casting;
  const abilities = classAdvances(name, classLevel, classes, subclass || existing);
  const trait = feat && {
    name: 'Dote: ' + feat.name, desc: feat.desc,
    ...(feat.maxUses ? { maxUses: feat.maxUses, uses: feat.maxUses, resetOn: feat.resetOn } : {}),
  };
  const history = [
    'Nv. ' + target, name + ' ' + classLevel, subclass, '+' + gain + ' PG', trait?.name,
    ...ATTRS.filter(a => stats[a.key] > char.stats[a.key]).map(a => a.label + ' ' + stats[a.key]),
    ...abilities.map(([title]) => title),
  ].filter(Boolean).join(' · ');

  const after = {
    ...char, level: target, stats, hp, hitDice, classLine,
    hitDiceSpentByType: hitDiceSpentByType(char),
    shortClass: classLine.replace(/ \([^)]*\)(?= \d+)/g, ''),
    casting: ['car', 'sab', 'int'].includes(char.casting) ? char.casting : casting,
    traits: trait ? [...(char.traits || []), trait] : char.traits,
    initBonus: feat?.id === 'alerta' ? (char.initBonus || 0) + 5 : char.initBonus,
    slots: Object.keys(slots.slots).length
      ? mergeSlotUsage(slots.slots, characterSpellSlots(char)) : characterSpellSlots(char),
    pactSlots: mergeSlotUsage({ pact: slots.pactSlots }, { pact: characterPactSlots(char) }).pact,
    pactLevel: slots.pactLevel,
    exp: getCharExp(char),
    ...(milestones ? { milestones: char.milestones - 1 } : {}),
    levelHistory: [...(char.levelHistory || []), history],
  };
  return {
    choices, choice, asi, feats, subclasses, conBonus, fixedGain, gain, error,
    promotion: { before: char, className: name, classLevel, die, subclass, abilities },
    after, next: error ? null : after,
  };
}
