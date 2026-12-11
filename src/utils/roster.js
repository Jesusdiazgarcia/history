import { effectiveCurrentHp, effectiveMaxHp } from './character';

const normalize = (value) => String(value || '').trim().toLocaleLowerCase('es');

export const characterClasses = (character) => {
  const classLine = String(character?.classLine || '');
  const classPart = classLine.includes('·') ? classLine.split('·').slice(1).join('·') : classLine;
  return classPart
    .split('/')
    .map((value) => value.replace(/\([^)]*\)/g, '').replace(/\s+\d+.*$/, '').trim())
    .filter(Boolean);
};

export const characterRace = (character) => {
  if (typeof character?.race === 'string' && character.race.trim()) return character.race.trim();
  const [race = ''] = String(character?.classLine || '').split('·');
  return race.trim();
};

export const rosterClassOptions = (characters) =>
  [...new Set(characters.flatMap(characterClasses))].sort((a, b) => a.localeCompare(b, 'es'));

export const rosterRaceOptions = (characters) =>
  [...new Set(characters.map(characterRace).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));

const isLowHealth = (character) =>
  effectiveMaxHp(character) > 0 &&
  effectiveCurrentHp(character) / effectiveMaxHp(character) <= 0.25;

export function filterAndSortCharacters(characters, options = {}) {
  const {
    query = '',
    classFilter = 'all',
    raceFilter = 'all',
    levelFilter = 'all',
    healthFilter = 'all',
    favoritesOnly = false,
    sortBy = 'default',
  } = options;
  const normalizedQuery = normalize(query);
  const filtered = characters.filter((character) => {
    const searchable = [
      character.name,
      character.classLine,
      character.race,
      ...characterClasses(character),
    ].map(normalize);
    if (normalizedQuery && !searchable.some((value) => value.includes(normalizedQuery))) return false;
    if (classFilter !== 'all' && !characterClasses(character).includes(classFilter)) return false;
    if (raceFilter !== 'all' && characterRace(character) !== raceFilter) return false;
    if (favoritesOnly && !character.isFavorite) return false;
    if (healthFilter === 'low' && !isLowHealth(character)) return false;
    if (levelFilter === '1-4' && !(character.level >= 1 && character.level <= 4)) return false;
    if (levelFilter === '5-10' && !(character.level >= 5 && character.level <= 10)) return false;
    if (levelFilter === '11-20' && !(character.level >= 11 && character.level <= 20)) return false;
    return true;
  });

  const sortByName = (a, b) => a.name.localeCompare(b.name, 'es');
  if (sortBy === 'name') return filtered.sort(sortByName);
  if (sortBy === 'level-desc') {
    return filtered.sort((a, b) => b.level - a.level || sortByName(a, b));
  }
  if (sortBy === 'level-asc') {
    return filtered.sort((a, b) => a.level - b.level || sortByName(a, b));
  }
  if (sortBy === 'health-asc') {
    return filtered.sort((a, b) => {
      const healthDifference =
        Number(a.hp?.current || 0) / Number(a.hp?.max || 1) -
        Number(b.hp?.current || 0) / Number(b.hp?.max || 1);
      return healthDifference || sortByName(a, b);
    });
  }
  if (sortBy === 'favorites') {
    return filtered.sort((a, b) =>
      Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)) || sortByName(a, b));
  }
  return filtered;
}
