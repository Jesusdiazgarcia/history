import { CLASSES, SKILLS, SPELLS } from '../data/dndData';
import {
  CLASS_FEATURE_CHOICES, FIGHTING_STYLES, FIGHTING_STYLES_BY_CLASS,
  INVOCATIONS, LEGACY_FIGHTING_STYLE_ALIASES, LEGACY_INVOCATION_ALIASES, LEGACY_MANEUVER_ALIASES,
  MANEUVERS, METAMAGIC,
} from '../data/classChoices';
import { buildClassSlots, isThirdCasterSubclass } from './character';
import { grantedSpells } from './subclassSpells';

const FULL_PREPARED = [0, 4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22];
const WIZARD_PREPARED = [0, 4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25];
const SORCERER_PREPARED = [0, 2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22];
const WARLOCK_PREPARED = [0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15];
const HALF_PREPARED = [0, 2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
const THIRD_PREPARED = [0, 0, 0, 3, 4, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 10, 11, 11, 11, 12, 13];
const BARD_CANTRIPS = [0, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const CLERIC_CANTRIPS = [0, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
const DRUID_CANTRIPS = [0, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const SORCERER_CANTRIPS = [0, 4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6];
const WARLOCK_CANTRIPS = [0, 2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];
const WIZARD_CANTRIPS = [0, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
const ELDRITCH_KNIGHT_CANTRIPS = [0, 0, 0, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3];
const ARCANE_TRICKSTER_CANTRIPS = [0, 0, 0, 3, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4];

const KNOWLEDGE_SKILLS = new Set(['conArcano', 'historia', 'investigación', 'medicina', 'naturaleza', 'religión']);
const SKILL_NAMES = new Map(SKILLS.map((skill) => [skill.key, skill.name]));

const atLevel = (table, level) => (Number.isInteger(level) && level >= 0 && table[level]) || 0;

export const fightingStylesFor = (name, level, subclass = '') => {
  if (name === 'Guerrero') return level >= 1 ? 1 + (subclass === 'Campeón' && level >= 7 ? 1 : 0) : 0;
  if (name === 'Paladín' || name === 'Explorador') return level >= 2 ? 1 : 0;
  return 0;
};

export const maneuversFor = (name, level, subclass = '') => {
  if (name !== 'Guerrero' || subclass !== 'Maestro de Batalla') return 0;
  if (level >= 15) return 9;
  if (level >= 10) return 7;
  if (level >= 7) return 5;
  return level >= 3 ? 3 : 0;
};

export const invocationsFor = (name, level) => {
  if (name !== 'Brujo') return 0;
  if (level >= 18) return 10;
  if (level >= 15) return 9;
  if (level >= 12) return 8;
  if (level >= 9) return 7;
  if (level >= 7) return 6;
  if (level >= 5) return 5;
  if (level >= 2) return 3;
  return level >= 1 ? 1 : 0;
};

export const metamagicFor = (name, level) => {
  if (name !== 'Hechicero') return 0;
  if (level >= 17) return 6;
  if (level >= 10) return 4;
  return level >= 2 ? 2 : 0;
};

export const expertiseFor = (name, level) => {
  if (name === 'Bardo') return level >= 9 ? 4 : level >= 2 ? 2 : 0;
  if (name === 'Pícaro') return level >= 6 ? 4 : level >= 1 ? 2 : 0;
  if (name === 'Explorador') return level >= 9 ? 3 : level >= 2 ? 1 : 0;
  if (name === 'Mago') return level >= 2 ? 1 : 0;
  return 0;
};

const featureKeysFor = (name, level) => {
  if (name === 'Clérigo') return [level >= 1 && 'divineOrder', level >= 7 && 'blessedStrikes'].filter(Boolean);
  if (name === 'Druida') return [level >= 1 && 'primalOrder', level >= 7 && 'elementalFury'].filter(Boolean);
  return [];
};

const casterFor = (name, subclass) => {
  if (isThirdCasterSubclass(name, subclass)) {
    return {
      type: 'third',
      owner: 'Mago',
      prepared: THIRD_PREPARED,
      cantrips: name === 'Guerrero' ? ELDRITCH_KNIGHT_CANTRIPS : ARCANE_TRICKSTER_CANTRIPS,
    };
  }
  const cls = CLASSES.find((entry) => entry.name === name);
  if (!cls || !['full', 'half', 'pact'].includes(cls.caster)) return null;
  if (cls.caster === 'pact') return { type: 'pact', owner: name, prepared: WARLOCK_PREPARED, cantrips: WARLOCK_CANTRIPS };
  if (cls.caster === 'half') return { type: 'half', owner: name, prepared: HALF_PREPARED, cantrips: null };
  const prepared = name === 'Mago' ? WIZARD_PREPARED : name === 'Hechicero' ? SORCERER_PREPARED : FULL_PREPARED;
  const cantrips = name === 'Bardo' ? BARD_CANTRIPS
    : name === 'Clérigo' ? CLERIC_CANTRIPS
      : name === 'Druida' ? DRUID_CANTRIPS
        : name === 'Hechicero' ? SORCERER_CANTRIPS
          : name === 'Mago' ? WIZARD_CANTRIPS : null;
  return { type: 'full', owner: name, prepared, cantrips };
};

/** Máximo de trucos y de conjuros preparados según las tablas de cada clase. */
export const preparationLimits = (classLevels, { tome = false } = {}) => classLevels.reduce(
  (limits, { name, level, subclass }) => {
    const caster = casterFor(name, subclass);
    if (!caster) return limits;
    return {
      cantrips: limits.cantrips + (caster.cantrips ? atLevel(caster.cantrips, level) : 0),
      spells: limits.spells + atLevel(caster.prepared, level),
    };
  },
  // El Libro de las sombras añade 3 trucos y 2 rituales.
  tome ? { cantrips: 3, spells: 2 } : { cantrips: 0, spells: 0 },
);

const maxSpellLevel = (casterType, classLevel) => {
  const slots = buildClassSlots(casterType, classLevel);
  if (casterType === 'pact') return slots.pactSlots?.length ? slots.pactLevel : 0;
  return Math.max(0, ...Object.entries(slots.slots || {})
    .filter(([, list]) => Array.isArray(list) && list.length)
    .map(([level]) => Number(level)));
};

const uniqueStrings = (value) => Array.isArray(value)
  ? [...new Set(value.filter((item) => typeof item === 'string' && item))]
  : [];

const normalizeFightingStyle = (value) => LEGACY_FIGHTING_STYLE_ALIASES[value] || value;

const normalizeFightingStyles = (value) => uniqueStrings(uniqueStrings(value)
  .map((item) => normalizeFightingStyle(item)));

const normalizeManeuvers = (value) => uniqueStrings(uniqueStrings(value)
  .map((item) => LEGACY_MANEUVER_ALIASES[item] || item));

const normalizeInvocations = (value) => (Array.isArray(value) ? value : [])
  .filter((item) => typeof item === 'string' && item)
  .map((item) => LEGACY_INVOCATION_ALIASES[item] || item);

const existingExpertise = (char) => uniqueStrings([
  ...uniqueStrings(char?.expertise),
  ...Object.entries(char?.skills || {})
    .filter(([, value]) => Number(value) >= 2)
    .map(([key]) => key),
]);

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const mapOptions = (record, values, existing) => values
  .filter((value) => !existing.has(value))
  .map((value) => ({ value, label: value, desc: record[value] || '' }));

export function levelDecisionPlan(char, form = {}, context = {}) {
  const { name, classLevel, subclass: selectedSubclass = '', afterLine = char?.classLine, targetLevel = Number(char?.level) + 1 } = context;
  const previousLevel = Math.max(0, Number(classLevel) - 1);
  const existing = {
    fightingStyles: normalizeFightingStyles(char?.fightingStyles),
    maneuvers: normalizeManeuvers(char?.maneuvers),
    invocations: normalizeInvocations(char?.invocations),
    metamagic: uniqueStrings(char?.metamagic),
    expertise: existingExpertise(char),
    features: { ...(char?.classFeatureChoices || {}) },
  };
  const existingSets = {
    fightingStyles: new Set(existing.fightingStyles),
    maneuvers: new Set(existing.maneuvers),
    invocations: new Set(existing.invocations),
    metamagic: new Set(existing.metamagic),
    expertise: new Set(existing.expertise),
  };
  const picks = {
    fightingStyles: normalizeFightingStyles(form?.fightingStyles),
    maneuvers: normalizeManeuvers(form?.maneuvers),
    invocations: normalizeInvocations(form?.invocations),
    metamagic: uniqueStrings(form?.metamagic),
    expertise: uniqueStrings(form?.expertise),
    cantrips: Array.isArray(form?.cantrips) ? [...new Set(form.cantrips.map(Number).filter(Number.isInteger))] : [],
    spells: Array.isArray(form?.spells) ? [...new Set(form.spells.map(Number).filter(Number.isInteger))] : [],
    tomeCantrips: Array.isArray(form?.tomeCantrips) ? [...new Set(form.tomeCantrips.map(Number).filter((id) => Number.isInteger(id) && id > 0))] : [],
    tomeRituals: Array.isArray(form?.tomeRituals) ? [...new Set(form.tomeRituals.map(Number).filter((id) => Number.isInteger(id) && id > 0))] : [],
  };
  const errors = [];
  const replacements = [];
  const replacementValues = (id) => {
    const entry = form?.replacements?.[id];
    const read = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value) : '');
    const from = read(entry?.from);
    const to = read(entry?.to);
    if (id === 'fightingStyle') {
      return { from: normalizeFightingStyle(from), to: normalizeFightingStyle(to) };
    }
    return { from, to };
  };
  const registerReplacement = ({ id, label, title, help, fromLabel, toLabel, fromOptions, toOptions, validateFrom, validateTarget }) => {
    if (!fromOptions.length || !toOptions.length) return;
    const { from, to } = replacementValues(id);
    const entry = { id, title, help, fromLabel, toLabel, from, to, fromOptions, toOptions };
    const name = label || title.replace(/^Sustituir /, '').toLowerCase();
    if (!from && !to) {
      replacements.push(entry);
      return;
    }
    if (!from || !to) {
      errors.push('Completa la sustitución de ' + name + ' o déjala vacía.');
      replacements.push(entry);
      return;
    }
    if (!fromOptions.some((option) => String(option.value) === from)) {
      if (!validateFrom?.(from)) errors.push('Revisa la opción que quitas en la sustitución de ' + name + '.');
      replacements.push(entry);
      return;
    }
    if (!toOptions.some((option) => String(option.value) === to)) {
      if (!validateTarget?.(from, to)) errors.push('Revisa la opción nueva en la sustitución de ' + name + '.');
    }
    replacements.push(entry);
  };
  const existingLabel = (field, value) => {
    if (field === 'expertise') return SKILL_NAMES.get(value) || value;
    if (field === 'metamagic') return METAMAGIC.find((option) => option.value === value)?.label || value;
    if (field === 'invocations') return INVOCATIONS.find((option) => option.value === value)?.label || value;
    return value;
  };

  const countGroup = ({ field, title, one, many, requiredAt, options }) => {
    const total = requiredAt(classLevel);
    const previous = requiredAt(previousLevel);
    const needed = Math.max(0, total - Math.max(previous, existing[field].length));
    const selected = picks[field];
    if (selected.length !== needed) {
      if (needed === 0) errors.push('Quita las opciones que no corresponden a este nivel.');
      else errors.push('Elige ' + plural(needed, one, many) + ' para continuar.');
    } else if (needed > 0) {
      const allowed = new Set(options.map((option) => option.value));
      if (selected.some((value) => !allowed.has(value))) errors.push('Revisa las opciones elegidas para ' + title.toLowerCase() + '.');
    }
    return {
      field, id: field, title,
      help: needed === 1 ? 'Elige ' + one + '.' : 'Elige ' + plural(needed, one, many) + '.',
      needed, selected, options,
      existing: existing[field].map((value) => existingLabel(field, value)),
    };
  };

  const groups = [];

  if (fightingStylesFor(name, classLevel, selectedSubclass) > fightingStylesFor(name, previousLevel, selectedSubclass)) {
    const allowed = FIGHTING_STYLES_BY_CLASS[name] || [];
    groups.push(countGroup({
      field: 'fightingStyles', title: 'Estilo de combate', one: 'estilo de combate', many: 'estilos de combate',
      requiredAt: (level) => fightingStylesFor(name, level, selectedSubclass),
      options: mapOptions(FIGHTING_STYLES, allowed, existingSets.fightingStyles),
    }));
  }

  if (maneuversFor(name, classLevel, selectedSubclass) > maneuversFor(name, previousLevel, selectedSubclass)) {
    groups.push(countGroup({
      field: 'maneuvers', title: 'Maniobras', one: 'maniobra', many: 'maniobras',
      requiredAt: (level) => maneuversFor(name, level, selectedSubclass),
      options: mapOptions(MANEUVERS, Object.keys(MANEUVERS), existingSets.maneuvers),
    }));
  }

  if (invocationsFor(name, classLevel) > invocationsFor(name, previousLevel)) {
    const combined = new Set([...existing.invocations, ...picks.invocations]);
    const options = INVOCATIONS
      .filter((invocation) => invocation.minLevel <= classLevel &&
        (invocation.repeatable || !existingSets.invocations.has(invocation.value)))
      .map((invocation) => {
        const requires = invocation.requires || [];
        const met = requires.every((value) => combined.has(value));
        return {
          value: invocation.value, label: invocation.label,
          desc: invocation.desc + (requires.length ? ' · Requiere ' + requires.join(', ') + '.' : '') +
            (invocation.repeatable ? ' · Repetible.' : ''),
          requires, repeatable: Boolean(invocation.repeatable),
          disabled: !picks.invocations.includes(invocation.value) && !met,
        };
      });
    const group = countGroup({
      field: 'invocations', title: 'Invocaciones sobrenaturales', one: 'invocación', many: 'invocaciones',
      requiredAt: (level) => invocationsFor(name, level), options,
    });
    const selectedSet = new Set([...existing.invocations, ...picks.invocations]);
    const seenPicks = new Map();
    for (const value of picks.invocations) {
      const option = options.find((entry) => entry.value === value);
      if (!option) continue;
      const count = (seenPicks.get(value) || 0) + 1;
      seenPicks.set(value, count);
      if (!option.repeatable && count > 1) {
        errors.push('No puedes elegir ' + option.label + ' más de una vez.');
      }
      const missing = (option.requires || []).filter((required) => !selectedSet.has(required));
      if (missing.length) errors.push('La invocación ' + option.label + ' requiere ' + missing.join(', ') + '.');
    }
    groups.push(group);
  }

  if (metamagicFor(name, classLevel) > metamagicFor(name, previousLevel)) {
    groups.push(countGroup({
      field: 'metamagic', title: 'Metamagia', one: 'opción de metamagia', many: 'opciones de metamagia',
      requiredAt: (level) => metamagicFor(name, level),
      options: METAMAGIC.filter((option) => !existingSets.metamagic.has(option.value))
        .map((option) => ({ value: option.value, label: option.label, desc: option.desc })),
    }));
  }

  const tomeSwap = replacementValues('invocation');
  const takesTome = !existingSets.invocations.has('Pacto del grimorio') &&
    (picks.invocations.includes('Pacto del grimorio') ||
      (Boolean(tomeSwap.from) && tomeSwap.to === 'Pacto del grimorio'));
  if (takesTome) {
    const order = (a, b) => a.name.localeCompare(b.name, 'es');
    const tomeCantripOptions = SPELLS.filter((spell) => spell.level === 0).sort(order)
      .map((spell) => ({
        value: spell.id, label: spell.name,
        desc: 'Truco · ' + spell.school + ' · ' + (spell.classes || []).join(', '),
      }));
    const tomeRitualOptions = SPELLS.filter((spell) => spell.level === 1 && spell.ritual).sort(order)
      .map((spell) => ({
        value: spell.id, label: spell.name,
        desc: 'Nivel 1 · Ritual · ' + spell.school + ' · ' + (spell.classes || []).join(', '),
      }));
    const addTomeGroup = ({ field, title, help, needed, one, many, options }) => {
      const selected = picks[field];
      const allowed = new Set(options.map((option) => String(option.value)));
      if (selected.length !== needed) {
        errors.push('Elige ' + plural(needed, one, many) + ' para el Libro de las sombras para continuar.');
      } else if (new Set(selected.map(String)).size !== selected.length ||
          selected.some((value) => !allowed.has(String(value)))) {
        errors.push('Revisa las opciones del Libro de las sombras.');
      }
      groups.push({
        field, id: field, title, help, needed, selected, options,
        existing: [],
      });
    };
    addTomeGroup({
      field: 'tomeCantrips', title: 'Trucos del Libro de las sombras',
      help: 'Elige 3 trucos de cualquier clase para tu Libro de las sombras.',
      needed: 3, one: 'truco', many: 'trucos', options: tomeCantripOptions,
    });
    addTomeGroup({
      field: 'tomeRituals', title: 'Conjuros rituales del Libro de las sombras',
      help: 'Elige 2 conjuros rituales de nivel 1 de cualquier clase para tu Libro de las sombras.',
      needed: 2, one: 'conjuro ritual', many: 'conjuros rituales', options: tomeRitualOptions,
    });
  }

  if (name === 'Guerrero' && existing.fightingStyles.length > 0) {
    const allowed = FIGHTING_STYLES_BY_CLASS.Guerrero || [];
    const taken = new Set([...existing.fightingStyles, ...picks.fightingStyles]);
    registerReplacement({
      id: 'fightingStyle', label: 'estilo de combate', title: 'Sustituir estilo de combate',
      help: 'Opcional: cada nivel de Guerrero puedes cambiar un estilo conocido por otro estilo de combate de Guerrero.',
      fromLabel: 'Estilo que quitas', toLabel: 'Estilo nuevo',
      fromOptions: existing.fightingStyles.map((value) => ({ value, label: value, desc: FIGHTING_STYLES[value] || '' })),
      toOptions: allowed.filter((value) => !taken.has(value))
        .map((value) => ({ value, label: value, desc: FIGHTING_STYLES[value] || '' })),
    });
  }

  if (name === 'Guerrero' && selectedSubclass === 'Maestro de Batalla' &&
      maneuversFor(name, classLevel, selectedSubclass) > maneuversFor(name, previousLevel, selectedSubclass) &&
      existing.maneuvers.length > 0) {
    const taken = new Set([...existing.maneuvers, ...picks.maneuvers]);
    registerReplacement({
      id: 'maneuver', label: 'maniobra', title: 'Sustituir maniobra',
      help: 'Opcional: al aprender maniobras nuevas puedes cambiar una maniobra conocida por otra que no tengas.',
      fromLabel: 'Maniobra que quitas', toLabel: 'Maniobra nueva',
      fromOptions: existing.maneuvers.map((value) => ({ value, label: value, desc: MANEUVERS[value] || '' })),
      toOptions: Object.keys(MANEUVERS).filter((value) => !taken.has(value))
        .map((value) => ({ value, label: value, desc: MANEUVERS[value] || '' })),
    });
  }

  if (name === 'Brujo' && existing.invocations.length > 0) {
    const activeValues = new Set([...existing.invocations, ...picks.invocations]);
    const protectedPrereqs = new Set();
    for (const invocation of INVOCATIONS) {
      if (!activeValues.has(invocation.value)) continue;
      for (const required of invocation.requires || []) protectedPrereqs.add(required);
    }
    const sourceValues = [...new Set(existing.invocations)].filter((value) => !protectedPrereqs.has(value));
    const { from: requestedFrom } = replacementValues('invocation');
    const canRemove = sourceValues.includes(requestedFrom);
    const remaining = [...existing.invocations];
    if (canRemove) {
      const index = remaining.lastIndexOf(requestedFrom);
      if (index >= 0) remaining.splice(index, 1);
    }
    const available = new Set([...remaining, ...picks.invocations]);
    const invocationOptions = (invocation, includeRequirement) => ({
      value: invocation.value, label: invocation.label,
      desc: invocation.desc + (includeRequirement && invocation.requires?.length
        ? ' · Requiere ' + invocation.requires.join(', ') + '.' : '') +
        (invocation.repeatable ? ' · Repetible.' : ''),
    });
    registerReplacement({
      id: 'invocation', label: 'invocación', title: 'Sustituir invocación',
      help: 'Opcional: puedes cambiar una invocación por otra para la que cumplas los requisitos. No puedes quitar una invocación que sea requisito de otra que tengas.',
      fromLabel: 'Invocación que quitas', toLabel: 'Invocación nueva',
      fromOptions: sourceValues.map((value) => {
        const invocation = INVOCATIONS.find((option) => option.value === value);
        return invocation ? invocationOptions(invocation, false) : { value, label: value, desc: '' };
      }),
      toOptions: INVOCATIONS.filter((invocation) => invocation.minLevel <= classLevel &&
        invocation.value !== requestedFrom && !picks.invocations.includes(invocation.value) &&
        (invocation.repeatable || !existingSets.invocations.has(invocation.value)) &&
        (invocation.requires || []).every((required) => available.has(required)))
        .map((invocation) => invocationOptions(invocation, true)),
      validateFrom: (value) => {
        if (!protectedPrereqs.has(value)) return false;
        errors.push('No puedes sustituir ' + value + ' porque es requisito de otra invocación que tienes.');
        return true;
      },
      validateTarget: (fromValue, toValue) => {
        const invocation = INVOCATIONS.find((option) => option.value === toValue);
        if (!invocation || invocation.minLevel > classLevel) return false;
        if (!invocation.repeatable && existingSets.invocations.has(toValue)) {
          errors.push('Ya tienes la invocación ' + invocation.label + '.');
          return true;
        }
        if (picks.invocations.includes(toValue)) {
          errors.push('Ya estás eligiendo la invocación ' + invocation.label + ' en este nivel.');
          return true;
        }
        const next = [...existing.invocations];
        const index = next.lastIndexOf(fromValue);
        if (index >= 0) next.splice(index, 1);
        const combined = new Set([...next, ...picks.invocations]);
        const missing = (invocation.requires || []).filter((required) => !combined.has(required));
        if (missing.length) {
          errors.push('La invocación ' + invocation.label + ' requiere ' + missing.join(', ') + '.');
          return true;
        }
        return false;
      },
    });
  }

  if (name === 'Hechicero' && existing.metamagic.length > 0) {
    const taken = new Set([...existing.metamagic, ...picks.metamagic]);
    registerReplacement({
      id: 'metamagic', label: 'opción de metamagia', title: 'Sustituir opción de metamagia',
      help: 'Opcional: cada nivel de Hechicero puedes cambiar una opción de metamagia por otra que no conozcas.',
      fromLabel: 'Opción que quitas', toLabel: 'Opción nueva',
      fromOptions: existing.metamagic.map((value) => {
        const option = METAMAGIC.find((entry) => entry.value === value);
        return { value, label: option?.label || value, desc: option?.desc || '' };
      }),
      toOptions: METAMAGIC.filter((option) => !taken.has(option.value))
        .map((option) => ({ value: option.value, label: option.label, desc: option.desc })),
    });
  }

  if (expertiseFor(name, classLevel) > expertiseFor(name, previousLevel)) {
    const needed = Math.max(0, expertiseFor(name, classLevel) - Math.max(expertiseFor(name, previousLevel), existing.expertise.length));
    const allowedByClass = (skill) => name !== 'Mago' || KNOWLEDGE_SKILLS.has(skill.key);
    const available = SKILLS.filter((skill) => allowedByClass(skill) && !existingSets.expertise.has(skill.key));
    const proficient = available.filter((skill) => Number(char?.skills?.[skill.key]) > 0);
    const pool = proficient.length >= needed ? proficient : available;
    const options = pool.map((skill) => ({
      value: skill.key, label: skill.name,
      desc: Number(char?.skills?.[skill.key]) > 0 ? 'Competente · pericia ×2' : 'Sin competencia registrada · pericia ×2',
    }));
    groups.push(countGroup({
      field: 'expertise', title: 'Pericias', one: 'pericia', many: 'pericias',
      requiredAt: (level) => expertiseFor(name, level), options,
    }));
  }

  const features = [];
  const previousFeatures = new Set(featureKeysFor(name, previousLevel));
  for (const key of featureKeysFor(name, classLevel)) {
    if (previousFeatures.has(key) || existing.features[key]) continue;
    const config = CLASS_FEATURE_CHOICES[name]?.[key];
    if (!config) continue;
    const selected = typeof form?.classFeatureChoices?.[key] === 'string' ? form.classFeatureChoices[key] : '';
    if (!config.options.some((option) => option.value === selected)) {
      errors.push('Elige ' + config.title.toLowerCase() + ' para continuar.');
    }
    features.push({
      key, title: config.title, help: config.help, selected,
      options: config.options.map((option) => ({ value: option.value, label: option.label, desc: option.desc })),
    });
  }

  const fightingStyleGroup = groups.find((group) => group.field === 'fightingStyles' && group.needed > 0);
  const allowedFightingStyles = new Set((fightingStyleGroup?.options || []).map((option) => option.value));
  const newFightingStyles = fightingStyleGroup
    ? picks.fightingStyles.filter((style) => allowedFightingStyles.has(style)) : [];
  const fightingStyleCantrips = newFightingStyles.includes('Guerrero bendito')
    ? { style: 'Guerrero bendito', owner: 'Clérigo' }
    : newFightingStyles.includes('Guerrero druídico')
      ? { style: 'Guerrero druídico', owner: 'Druida' } : null;
  const caster = casterFor(name, selectedSubclass);
  const spellGroups = {
    cantrips: { needed: 0, selected: [], auto: [], options: [], title: 'Trucos' },
    spells: { needed: 0, selected: [], options: [], title: 'Conjuros' },
  };
  if (!caster && (picks.cantrips.length || picks.spells.length)) {
    errors.push('Quita los conjuros que no corresponden a este nivel.');
  }
  if (caster) {
    spellGroups.cantrips = { ...spellGroups.cantrips, selected: picks.cantrips };
    spellGroups.spells = { ...spellGroups.spells, selected: picks.spells };
    const granted = new Set(grantedSpells({ ...(char || {}), classLine: afterLine, level: targetLevel }));
    const prepared = new Set((char?.preparedSpells || []).map(Number).filter(Number.isInteger));
    const maximum = maxSpellLevel(caster.type, classLevel);
    const eligible = SPELLS.filter((spell) => spell.classes?.includes(caster.owner) &&
      spell.level <= maximum && !granted.has(spell.id) && !prepared.has(spell.id));
    const order = (a, b) => a.level - b.level || a.name.localeCompare(b.name, 'es');
    const spellOption = (spell) => ({
      value: spell.id, label: spell.name,
      desc: (spell.level === 0 ? 'Truco' : 'Nivel ' + spell.level) + ' · ' + spell.school,
    });
    const validateCantrips = (options, needed) => {
      if (picks.cantrips.length !== needed) {
        errors.push(needed === 0 ? 'Quita los trucos que no corresponden a este nivel.'
          : 'Elige ' + plural(needed, 'truco', 'trucos') + ' para continuar.');
      } else if (picks.cantrips.some((id) => !options.some((option) => option.value === id))) {
        errors.push('Revisa los trucos elegidos.');
      }
    };
    if (fightingStyleCantrips) {
      const options = SPELLS.filter((spell) => spell.level === 0 &&
        spell.classes?.includes(fightingStyleCantrips.owner) && !granted.has(spell.id) && !prepared.has(spell.id))
        .sort(order).map(spellOption);
      const needed = Math.min(2, options.length);
      spellGroups.cantrips = {
        ...spellGroups.cantrips, needed, options,
        title: 'Trucos de ' + fightingStyleCantrips.style,
        owner: fightingStyleCantrips.owner, style: fightingStyleCantrips.style,
        help: 'Elige ' + plural(needed, 'truco', 'trucos') + ' de ' + fightingStyleCantrips.owner +
          ' para ' + fightingStyleCantrips.style + '.',
      };
      validateCantrips(options, needed);
    } else if (caster.cantrips) {
      let delta = Math.max(0, atLevel(caster.cantrips, classLevel) - atLevel(caster.cantrips, previousLevel));
      const orderCantrip = (name === 'Clérigo' && form?.classFeatureChoices?.divineOrder === 'Taumaturgo') ||
        (name === 'Druida' && form?.classFeatureChoices?.primalOrder === 'Naturalista');
      if (orderCantrip && previousLevel < 1 && classLevel >= 1) delta += 1;
      const isTricksterStart = caster.type === 'third' && name === 'Pícaro' && previousLevel < 3 && classLevel >= 3;
      const mageHand = isTricksterStart ? SPELLS.find((spell) => spell.name === 'Mano de Mago') : null;
      const auto = mageHand && !prepared.has(mageHand.id) ? [mageHand.id] : [];
      const choiceDelta = mageHand ? Math.max(0, delta - 1) : delta;
      const options = eligible.filter((spell) => spell.level === 0 && (!mageHand || spell.id !== mageHand.id))
        .sort(order).map(spellOption);
      const needed = Math.min(choiceDelta, options.length);
      spellGroups.cantrips = {
        ...spellGroups.cantrips, needed, options, auto,
        help: 'Elige ' + plural(needed, 'truco', 'trucos') + ' nuevo' + (needed === 1 ? '' : 's') + '.' +
          (mageHand ? ' Mano de Mago se añade automáticamente.' : ''),
      };
      validateCantrips(options, needed);
    } else {
      spellGroups.cantrips = { ...spellGroups.cantrips, selected: [] };
      if (picks.cantrips.length) errors.push('Quita los trucos que no corresponden a este nivel.');
    }
    const delta = Math.max(0, atLevel(caster.prepared, classLevel) - atLevel(caster.prepared, previousLevel));
    const options = eligible.filter((spell) => spell.level > 0).sort(order).map(spellOption);
    const needed = Math.min(delta, options.length);
    spellGroups.spells = {
      ...spellGroups.spells, needed, options,
      help: 'Elige ' + plural(needed, 'conjuro', 'conjuros') + ' nuevo' + (needed === 1 ? '' : 's') + '.',
    };
    if (picks.spells.length !== needed) {
      errors.push(needed === 0 ? 'Quita los conjuros que no corresponden a este nivel.'
        : 'Elige ' + plural(needed, 'conjuro', 'conjuros') + ' para continuar.');
    } else if (picks.spells.some((id) => !options.some((option) => option.value === id))) {
      errors.push('Revisa los conjuros elegidos.');
    }

    const allPrepared = [...prepared].map((id) => SPELLS.find((spell) => spell.id === id)).filter(Boolean);
    const replacementSpellOption = (spell) => ({
      value: String(spell.id), label: spell.name,
      desc: (spell.level === 0 ? 'Truco' : 'Nivel ' + spell.level) + ' · ' + spell.school,
    });
    const autoCantripsForLevel = spellGroups.cantrips.auto || [];
    const pickedCantrips = new Set([...picks.cantrips, ...autoCantripsForLevel, ...picks.tomeCantrips]);
    let cantripOwner = null;
    let cantripHelp = 'Opcional: puedes cambiar un truco conocido por otro de la misma lista.';
    if (['Bardo', 'Clérigo', 'Druida', 'Hechicero', 'Brujo'].includes(name) && previousLevel >= 1) {
      cantripOwner = caster.owner;
      cantripHelp = 'Opcional: cada nivel de ' + name + ' puedes sustituir un truco de tu lista por otro truco de ' + name + '.';
    } else if (caster.type === 'third' && previousLevel >= 3) {
      cantripOwner = 'Mago';
      cantripHelp = name === 'Pícaro'
        ? 'Opcional: cada nivel de Pícaro puedes sustituir un truco de mago, excepto Mano de Mago, por otro truco de la lista de mago.'
        : 'Opcional: cada nivel de Guerrero puedes sustituir un truco de mago por otro de la lista de mago.';
    } else if (name === 'Paladín' && existing.fightingStyles.includes('Guerrero bendito')) {
      cantripOwner = 'Clérigo';
      cantripHelp = 'Opcional: cada nivel de Paladín puedes sustituir uno de los trucos de Guerrero bendito por otro truco de Clérigo.';
    } else if (name === 'Explorador' && existing.fightingStyles.includes('Guerrero druídico')) {
      cantripOwner = 'Druida';
      cantripHelp = 'Opcional: cada nivel de Explorador puedes sustituir uno de los trucos de Guerrero druídico por otro truco de Druida.';
    }
    if (cantripOwner) {
      const isTrickster = name === 'Pícaro' && caster.type === 'third';
      const isMageHand = (spell) => spell.name === 'Mano de Mago';
      const sourceSpells = allPrepared.filter((spell) => spell.level === 0 && spell.classes?.includes(cantripOwner) &&
        !granted.has(spell.id) && !(isTrickster && isMageHand(spell))).sort(order);
      const targetSpells = SPELLS.filter((spell) => spell.level === 0 && spell.classes?.includes(cantripOwner) &&
        !prepared.has(spell.id) && !granted.has(spell.id) && !pickedCantrips.has(spell.id) &&
        !(isTrickster && isMageHand(spell))).sort(order);
      registerReplacement({
        id: 'cantrip', label: 'truco', title: 'Sustituir truco', help: cantripHelp,
        fromLabel: 'Truco que quitas', toLabel: 'Truco nuevo',
        fromOptions: sourceSpells.map(replacementSpellOption),
        toOptions: targetSpells.map(replacementSpellOption),
      });
    }

    const canSwapPrepared = (['Bardo', 'Hechicero', 'Brujo'].includes(name) && previousLevel >= 1) ||
      (caster.type === 'third' && previousLevel >= 3);
    if (canSwapPrepared) {
      const sourceSpells = allPrepared.filter((spell) => spell.level > 0 && spell.classes?.includes(caster.owner) &&
        !granted.has(spell.id)).sort(order);
      const targetSpells = SPELLS.filter((spell) => spell.level > 0 && spell.level <= maximum &&
        spell.classes?.includes(caster.owner) && !prepared.has(spell.id) && !granted.has(spell.id) &&
        !picks.spells.includes(spell.id) && !picks.tomeRituals.includes(spell.id)).sort(order);
      const help = caster.type === 'third'
        ? 'Opcional: cada nivel de ' + name + ' puedes sustituir un conjuro de tu lista por otro conjuro de mago para el que tengas espacios de conjuro.'
        : 'Opcional: cada nivel de ' + name + ' puedes sustituir un conjuro de tu lista por otro conjuro de ' + name + ' para el que tengas espacios de conjuro.';
      registerReplacement({
        id: 'spell', label: 'conjuro preparado', title: 'Sustituir conjuro preparado', help,
        fromLabel: 'Conjuro que quitas', toLabel: 'Conjuro nuevo',
        fromOptions: sourceSpells.map(replacementSpellOption),
        toOptions: targetSpells.map(replacementSpellOption),
      });
    }
  }

  return {
    name, classLevel, subclass: selectedSubclass,
    groups, features, spells: spellGroups, replacements,
    existing, picks, error: errors[0] || '',
    hasChoices: groups.some((group) => group.needed > 0) || features.length > 0 ||
      spellGroups.cantrips.needed > 0 || spellGroups.spells.needed > 0,
  };
}

export function applyLevelDecisions(char, form, decisions) {
  if (!decisions || decisions.error) return { fields: {}, history: [] };
  const fields = {};
  const history = [];
  const merge = (key, label) => {
    const group = decisions.groups.find((entry) => entry.field === key);
    if (!group || !group.selected.length) return;
    const existing = decisions.existing[key] || [];
    const merged = key === 'invocations'
      ? [...existing, ...group.selected]
      : [...new Set([...existing, ...group.selected])];
    fields[key] = merged;
    const labels = group.selected.map((value) => {
      if (key === 'expertise') return SKILL_NAMES.get(value) || value;
      if (key === 'metamagic') return METAMAGIC.find((option) => option.value === value)?.label || value;
      if (key === 'invocations') return INVOCATIONS.find((option) => option.value === value)?.label || value;
      return value;
    });
    history.push(label + ': ' + labels.join(', '));
  };
  const activeReplacement = (id) => (decisions.replacements || [])
    .find((entry) => entry.id === id && entry.from && entry.to);
  const replaceOne = (list, from, to) => {
    const index = list.lastIndexOf(from);
    return index < 0 ? list : list.map((value, position) => (position === index ? to : value));
  };
  merge('fightingStyles', 'Estilo de combate');
  merge('maneuvers', 'Maniobras');
  merge('invocations', 'Invocaciones');
  merge('metamagic', 'Metamagia');
  merge('expertise', 'Pericias');
  const styleSwap = activeReplacement('fightingStyle');
  if (styleSwap) {
    const base = fields.fightingStyles ?? decisions.existing.fightingStyles ?? [];
    fields.fightingStyles = replaceOne(base, styleSwap.from, styleSwap.to);
    history.push('Estilo de combate sustituido: ' + styleSwap.from + ' → ' + styleSwap.to);
  }
  const maneuverSwap = activeReplacement('maneuver');
  if (maneuverSwap) {
    const base = fields.maneuvers ?? decisions.existing.maneuvers ?? [];
    fields.maneuvers = replaceOne(base, maneuverSwap.from, maneuverSwap.to);
    history.push('Maniobra sustituida: ' + maneuverSwap.from + ' → ' + maneuverSwap.to);
  }
  const invocationSwap = activeReplacement('invocation');
  if (invocationSwap) {
    const base = fields.invocations ?? decisions.existing.invocations ?? [];
    fields.invocations = replaceOne(base, invocationSwap.from, invocationSwap.to);
    const labelOf = (value) => INVOCATIONS.find((option) => option.value === value)?.label || value;
    history.push('Invocación sustituida: ' + labelOf(invocationSwap.from) + ' → ' + labelOf(invocationSwap.to));
  }
  const metamagicSwap = activeReplacement('metamagic');
  if (metamagicSwap) {
    const base = fields.metamagic ?? decisions.existing.metamagic ?? [];
    fields.metamagic = replaceOne(base, metamagicSwap.from, metamagicSwap.to);
    const labelOf = (value) => METAMAGIC.find((option) => option.value === value)?.label || value;
    history.push('Metamagia sustituida: ' + labelOf(metamagicSwap.from) + ' → ' + labelOf(metamagicSwap.to));
  }
  if (fields.expertise?.length) {
    const skills = { ...(char?.skills || {}) };
    for (const key of fields.expertise) skills[key] = Math.max(2, Number(skills[key]) || 0);
    fields.skills = skills;
  }
  const features = decisions.features
    .filter((feature) => feature.options.some((option) => option.value === feature.selected));
  if (features.length) {
    fields.classFeatureChoices = {
      ...(char?.classFeatureChoices || {}),
      ...Object.fromEntries(features.map((feature) => [feature.key, feature.selected])),
    };
    for (const feature of features) {
      const label = feature.options.find((option) => option.value === feature.selected)?.label || feature.selected;
      history.push(feature.title + ': ' + label);
    }
  }
  const autoCantrips = decisions.spells?.cantrips?.auto || [];
  const selectedCantrips = decisions.spells?.cantrips?.selected || [];
  const selectedSpells = decisions.spells?.spells?.selected || [];
  const selectedTomeCantrips = decisions.groups?.find((group) => group.field === 'tomeCantrips')?.selected || [];
  const selectedTomeRituals = decisions.groups?.find((group) => group.field === 'tomeRituals')?.selected || [];
  const newSpells = [
    ...autoCantrips,
    ...selectedCantrips,
    ...selectedSpells,
    ...selectedTomeCantrips,
    ...selectedTomeRituals,
  ];
  const cantripSwap = activeReplacement('cantrip');
  const spellSwap = activeReplacement('spell');
  const spellName = (id) => SPELLS.find((entry) => Number(entry.id) === Number(id))?.name || String(id);
  let prepared = Array.isArray(char?.preparedSpells) ? [...char.preparedSpells] : [];
  if (cantripSwap) {
    const index = prepared.findIndex((id) => Number(id) === Number(cantripSwap.from));
    if (index >= 0) prepared[index] = Number(cantripSwap.to);
    history.push('Truco sustituido: ' + spellName(cantripSwap.from) + ' → ' + spellName(cantripSwap.to));
  }
  if (spellSwap) {
    const index = prepared.findIndex((id) => Number(id) === Number(spellSwap.from));
    if (index >= 0) prepared[index] = Number(spellSwap.to);
    history.push('Conjuro sustituido: ' + spellName(spellSwap.from) + ' → ' + spellName(spellSwap.to));
  }
  if (newSpells.length) prepared = [...new Set([...prepared, ...newSpells])];
  if (newSpells.length || cantripSwap || spellSwap) {
    fields.preparedSpells = prepared;
    const titles = (entries) => entries.map((id) => {
      const spell = SPELLS.find((entry) => entry.id === id);
      return spell?.name || String(id);
    }).join(', ');
    const cantripEntries = [...new Set([...autoCantrips, ...selectedCantrips])];
    if (cantripEntries.length) history.push('Trucos: ' + titles(cantripEntries));
    if (selectedSpells.length) history.push('Conjuros: ' + titles(selectedSpells));
    if (selectedTomeCantrips.length) history.push('Trucos del Libro de las sombras: ' + titles(selectedTomeCantrips));
    if (selectedTomeRituals.length) history.push('Conjuros rituales del Libro de las sombras: ' + titles(selectedTomeRituals));
  }
  return { fields, history };
}

