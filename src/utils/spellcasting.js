import { CLASSES } from '../data/dndData';
import { isThirdCasterSubclass, parseClassLevels } from './character';

const classNames = CLASSES.map(({ name }) => name);

export const getCharacterSpellClasses = (character) => {
  const classes = new Set();
  parseClassLevels(character?.classLine, classNames).forEach(({ name, subclass }) => {
    classes.add(name);
    if (isThirdCasterSubclass(name, subclass)) classes.add('Mago');
  });
  return classes;
};

export const isSpellAvailableToCharacter = (spell, characterClasses) =>
  Boolean(spell?.custom) ||
  (Array.isArray(spell?.classes) && spell.classes.some((className) => characterClasses.has(className)));

export const spellCastBlockReason = ({
  spell,
  characterClasses,
  preparedSpellIds = [],
  availableLevels = [],
  targetLevel = spell?.level,
  ritual = false,
}) => {
  if (!isSpellAvailableToCharacter(spell, characterClasses)) return 'class';

  if (ritual) {
    if (!spell?.ritual) return 'ritual';
    const wizardRitual = characterClasses.has('Mago');
    if (spell.level > 0 && !preparedSpellIds.includes(spell.id) && !wizardRitual) {
      return 'unprepared';
    }
    return null;
  }

  if (spell.level > 0 && !preparedSpellIds.includes(spell.id)) return 'unprepared';
  const slotLevel = Math.max(spell.level, Number(targetLevel) || spell.level);
  if (slotLevel > 0 && !availableLevels.some((level) => level >= slotLevel)) return 'slots';
  return null;
};
