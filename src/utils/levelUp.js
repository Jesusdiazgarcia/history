import { featSummary } from '../data/featDetails';
import { ATTRS, CLASSES, FEATS, SKILLS, SPELLS, SUBCLASSES } from '../data/dndData';
import { classAdvances } from '../data/classAdvances';
import {
  asiLevelsForClass, characterPactSlots, characterSpellSlots, classSpellSlots,
  armorProficienciesFor, computeArmorAc, effectiveMaxHp, getCharExp, hitDiceSpentByType, incrementClassLevel,
  isThirdCasterSubclass, mergeSlotUsage, mod, parseClassLevels, profBonus, setClassSubclass,
} from './character';
import { advancementLine, classInfo, draconicHp, levelHitPoints } from './progression';
import { scaleResources } from './classResources';
import { rewardProgress } from './encounterRewards';
import { applyLevelDecisions, levelDecisionPlan } from './levelDecisions';
import { ELEMENTAL_DAMAGE_TYPES, FEAT_CHOICE_RULES, TOOL_PROFICIENCIES, WEAPON_MASTERY_OPTIONS } from '../data/featChoices';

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
    featSkills: [], featTools: [], featExpertise: '', featSpells: [], featElement: '', featWeapons: [],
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
  const armorTraining = armorProficienciesFor({ ...char, classLine: updatedLine });
  const meetsFeatPrerequisite = ft => {
    if (!ft.prerequisite) return true;
    if (ft.prerequisite === 'spellcasting') return updated.some(c =>
      ['Bardo','Clérigo','Druida','Hechicero','Mago','Paladín','Explorador','Brujo'].includes(c.name) && c.level >= 1);
    if (ft.prerequisite === 'light-armor') return armorTraining.has('light');
    if (ft.prerequisite === 'medium-armor') return armorTraining.has('medium');
    if (ft.prerequisite === 'heavy-armor') return armorTraining.has('heavy');
    if (ft.prerequisite === 'shield-training') return armorTraining.has('shield');
    if (ft.prerequisite === 'str-dex-13') return Number(char.stats?.fue) >= 13 || Number(char.stats?.des) >= 13;
    if (ft.prerequisite === 'str-13') return Number(char.stats?.fue) >= 13;
    if (ft.prerequisite === 'dex-13') return Number(char.stats?.des) >= 13;
    return false;
  };
  const feats = FEATS.filter(ft => (ft.category === 'general' ||
    (ft.category === 'origin' && ft.repeatable)) && meetsFeatPrerequisite(ft) &&
    (ft.repeatable || !char.traits?.some(t =>
      t.name === 'Dote: ' + ft.name || t.name === ft.name ||
      (ft.legacyName && t.name === 'Dote: ' + ft.legacyName) || (ft.id === 'duro' && t.name?.includes('Duro')))));
  const feat = asi && form.asiMode === 'feat' && feats.find(ft => ft.id === form.featId);
  const featGrantsAbilityIncrease = Boolean(feat?.abilities?.length && feat.abilities[0] !== 'asi');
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
    } else if (asiMode === 'feat' && !feat) error = 'Elige una dote disponible para este nivel.';
    else if (asiMode === 'feat' && featGrantsAbilityIncrease &&
      (!feat?.abilities?.includes(form.featAbility) && !feat?.abilities?.includes('any') ||
        !ATTRS.some(a => a.key === form.featAbility && Number(stats[a.key]) < 20))) {
      error = 'Elige una característica válida para la dote. Debe quedar por debajo de 20.';
    } else if (asiMode === 'feat' && feat?.abilities?.[0] === 'any' &&
      !ATTRS.some(a => a.key === form.featAbility && Number(stats[a.key]) < 20)) {
      error = 'Elige una característica que todavía pueda aumentar.';
    }
    else if (!['feat', 'none'].includes(asiMode)) error = 'Elige una mejora, una dote u omitir antes de confirmar.';
    if (!error && asiMode === 'feat' && featGrantsAbilityIncrease) {
      stats[form.featAbility] = Number(stats[form.featAbility]) + 1;
    }
  }

  const featChoices = {
    skills: Array.isArray(form.featSkills) ? [...new Set(form.featSkills)] : [],
    tools: Array.isArray(form.featTools) ? [...new Set(form.featTools)] : [],
    expertise: form.featExpertise || '',
    spells: Array.isArray(form.featSpells) ? [...new Set(form.featSpells.map(Number))] : [],
    element: form.featElement || '',
    weapons: Array.isArray(form.featWeapons) ? [...new Set(form.featWeapons)] : [],
    spellAbility: form.featAbility || '',
  };
  if (!error && feat) {
    const rule = FEAT_CHOICE_RULES[feat.id];
    if (rule?.total) {
      const existingTools = new Set(char.toolProficiencies || []);
      const selectedTools = featChoices.tools.every(tool => TOOL_PROFICIENCIES.includes(tool) && !existingTools.has(tool));
      const selectedSkills = featChoices.skills.every(key => SKILLS.some(skill => skill.key === key) && !Number(char.skills?.[key]));
      if (featChoices.skills.length + featChoices.tools.length !== rule.total || !selectedSkills || !selectedTools) {
        error = 'Elige tres habilidades o herramientas que todavía no domines.';
      }
    } else if (rule?.skillProficiency) {
      const chosenSkill = featChoices.skills[0];
      const expertiseSkill = featChoices.expertise;
      const validSkill = key => SKILLS.some(skill => skill.key === key);
      const existingExpertise = Number(char.skills?.[expertiseSkill]) >= 2 || char.expertise?.includes(expertiseSkill);
      if (featChoices.skills.length !== 1 || !validSkill(chosenSkill) || Number(char.skills?.[chosenSkill]) > 0 ||
          !validSkill(expertiseSkill) || (!(Number(char.skills?.[expertiseSkill]) > 0) && expertiseSkill !== chosenSkill) || existingExpertise) {
        error = 'Elige una habilidad nueva y otra competente para recibir pericia.';
      }
    } else if (rule?.savingThrow && !ATTRS.some(attribute => attribute.key === form.featAbility && stats[attribute.key] <= 20)) {
      error = 'Elige una característica válida para Resiliente.';
    } else if (rule?.skillChoices && (featChoices.skills.length !== 1 ||
        !rule.skillChoices.includes(featChoices.skills[0]) || Number(char.skills?.[featChoices.skills[0]]) > 0)) {
      error = 'Elige una habilidad válida que todavía no domines.';
    } else if (rule?.element && !ELEMENTAL_DAMAGE_TYPES.includes(featChoices.element)) {
      error = 'Elige un tipo de daño elemental para Adepto elemental.';
    } else if (rule?.spell === 'fey' || rule?.spell === 'shadow') {
      const spell = SPELLS.find(entry => entry.id === featChoices.spells[0]);
      const validSchool = rule.spell === 'fey' ? ['Adivinación', 'Encantamiento'] : ['Ilusión', 'Nigromancia'];
      if (featChoices.spells.length !== 1 || !spell || spell.level !== 1 || !validSchool.includes(spell.school)) {
        error = 'Elige un conjuro de nivel 1 de la escuela indicada.';
      }
    } else if (rule?.ritualSpells) {
      const spells = featChoices.spells.map(id => SPELLS.find(entry => entry.id === id));
      if (featChoices.spells.length !== rule.ritualSpells || spells.some(spell => !spell?.ritual || spell.level !== 1)) {
        error = 'Elige dos conjuros rituales de nivel 1.';
      }
    } else if (rule?.weapons && (featChoices.weapons.length !== rule.weapons ||
        featChoices.weapons.some(weapon => !WEAPON_MASTERY_OPTIONS.includes(weapon)))) {
      error = 'Elige tres maestrías de arma válidas.';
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
    featId: feat.id, featChoices,
    ...(feat.id === 'tocado-hadas' ? { freeSpellIds: [200, ...featChoices.spells], freeSpellUses: Object.fromEntries([200, ...featChoices.spells].map(id => [id, 1])), resetOn: 'long' } : {}),
    ...(feat.id === 'tocado-sombras' ? { freeSpellIds: [41, ...featChoices.spells], freeSpellUses: Object.fromEntries([41, ...featChoices.spells].map(id => [id, 1])), resetOn: 'long' } : {}),
    ...(feat.id === 'lanzador-rituales' ? { freeSpellIds: featChoices.spells, freeSpellUses: Object.fromEntries(featChoices.spells.map(id => [id, 1])), resetOn: 'long' } : {}),
    ...(feat.id === 'telepatico' ? { freeSpellIds: [201], freeSpellUses: { 201: 1 }, resetOn: 'long' } : {}),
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
    ...(feat && ['tocado-hadas', 'tocado-sombras', 'lanzador-rituales', 'telepatico'].includes(feat.id) ? {
      preparedSpells: [...new Set([...(char.preparedSpells || []),
        ...(feat.id === 'tocado-hadas' ? [200] : []), ...(feat.id === 'tocado-sombras' ? [41] : []),
        ...(feat.id === 'telepatico' ? [201] : []), ...featChoices.spells])],
    } : {}),
    ...(['diestro', 'habilidoso-general'].includes(feat?.id) ? {
      skills: { ...(char.skills || {}), ...Object.fromEntries(featChoices.skills.map(key => [key, 1])) },
      toolProficiencies: [...new Set([...(char.toolProficiencies || []), ...featChoices.tools])],
    } : {}),
    ...(feat?.id === 'experto-habilidades' ? {
      skills: { ...(char.skills || {}), [featChoices.skills[0]]: 1,
        [featChoices.expertise]: Math.max(2, Number(char.skills?.[featChoices.expertise]) || 0) },
      expertise: [...new Set([...(char.expertise || []), featChoices.expertise])],
    } : {}),
    ...(feat?.id === 'resiliente' ? {
      savesProf: { ...(char.savesProf || {}), [form.featAbility]: true },
    } : {}),
    ...(feat?.id === 'observador' ? {
      skills: { ...(char.skills || {}), [featChoices.skills[0]]: 1 },
    } : {}),
    ...(feat?.id === 'chef' ? {
      toolProficiencies: [...new Set([...(char.toolProficiencies || []), 'Utensilios de cocinero'])],
    } : {}),
    ...(feat?.id === 'maestro-armas' ? {
      weaponMasteries: [...new Set([...(char.weaponMasteries || []), ...featChoices.weapons])],
    } : {}),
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
