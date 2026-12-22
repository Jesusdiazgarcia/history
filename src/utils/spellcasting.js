import { CLASSES } from '../data/dndData';
import { grantedSpells } from './subclassSpells';
import { advancementLine } from './progression';
import {
  armorRuleEffects, characterPactSlots, characterSpellSlots, classSpellSlots, effectiveRollMode, isThirdCasterSubclass, parseClassLevels,
} from './character';

const classNames = CLASSES.map(({ name }) => name);

// Las ranuras gastadas siguen contando para preparar, aunque no para lanzar.
const maxSlotLevel = (character) => Math.max(
  characterPactSlots(character).length ? Number(character.pactLevel) || 0 : 0,
  ...Object.entries(characterSpellSlots(character))
    .filter(([, slots]) => Array.isArray(slots) && slots.length)
    .map(([level]) => Number(level) || 0),
);

export const getSpellAccess = (character) => {
  const capacity = maxSlotLevel(character);
  const classLimits = new Map();
  // Una ranura multiclase superior permite potenciar un conjuro, no aprenderlo.
  for (const entry of parseClassLevels(advancementLine(character?.classLine), classNames)) {
    const limit = Math.min(capacity, maxSlotLevel(classSpellSlots([entry], CLASSES)));
    classLimits.set(entry.name, Math.max(classLimits.get(entry.name) || 0, limit));
    if (isThirdCasterSubclass(entry.name, entry.subclass)) {
      classLimits.set('Mago', Math.max(classLimits.get('Mago') || 0, limit));
    }
  }
  const castingBlock = character.dead || character.deathSaves?.dead || character.hp?.current === 0
    ? 'down'
    : effectiveRollMode(character, 'attack').cannotAct ? 'incapacitated'
      : armorRuleEffects(character).nonProficient ? 'armor' : null;
  return { characterClasses: new Set(classLimits.keys()), classLimits, capacity, castingBlock, granted: grantedSpells(character) };
};

export const getCharacterSpellClasses = (character) => getSpellAccess(character).characterClasses;

export const isSpellAvailableToCharacter = (spell, characterClasses) =>
  Boolean(spell?.custom) ||
  (Array.isArray(spell?.classes) && spell.classes.some((className) => characterClasses.has(className)));

export const preparationBlockReason = (spell, { characterClasses, classLimits, capacity, granted }) => {
  if (!spell.custom && granted?.has(spell.id)) return null;
  if (!isSpellAvailableToCharacter(spell, characterClasses)) return 'class';
  if (!spell.level) return null;
  const allowed = spell.custom
    ? spell.level <= capacity
    : spell.classes.some((name) => classLimits.get(name) >= spell.level);
  return allowed ? null : 'level';
};

export const spellCastBlockReason = ({
  spell,
  characterClasses,
  classLimits,
  capacity,
  preparedSpellIds = [],
  granted,
  availableLevels = [],
  targetLevel = spell?.level,
  ritual = false,
  castingBlock = null,
}) => {
  if (classLimits) {
    const reason = preparationBlockReason(spell, { characterClasses, classLimits, capacity, granted });
    if (reason) return reason;
  } else if (!isSpellAvailableToCharacter(spell, characterClasses)) return 'class';

  if (castingBlock) return castingBlock;
  const prepared = preparedSpellIds.includes(spell.id) || (!spell.custom && granted?.has(spell.id));
  if (ritual) {
    if (!spell?.ritual) return 'ritual';
    const wizardRitual = characterClasses.has('Mago');
    if (spell.level > 0 && !prepared && !wizardRitual) {
      return 'unprepared';
    }
    return null;
  }

  if (spell.level > 0 && !prepared) return 'unprepared';
  const slotLevel = Math.max(spell.level, Number(targetLevel) || spell.level);
  if (slotLevel > 0 && !availableLevels.some((level) => level >= slotLevel)) return 'slots';
  return null;
};
