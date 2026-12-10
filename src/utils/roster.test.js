import { describe, expect, it } from 'vitest';
import {
  characterClasses,
  filterAndSortCharacters,
  rosterClassOptions,
  rosterRaceOptions,
} from './roster';

const characters = [
  {
    id: 'elf',
    name: 'Lyra',
    race: 'Elfa del Bosque',
    classLine: 'Elfa del Bosque · Pícara (Asesina) 7',
    level: 7,
    hp: { current: 13, max: 52 },
    isFavorite: true,
  },
  {
    id: 'half-elf',
    name: 'Kaelen',
    race: 'Semielfo',
    classLine: 'Semielfo · Paladín (Venganza) 5 / Brujo (Filo Maldito) 2',
    level: 7,
    hp: { current: 64, max: 68 },
  },
  {
    id: 'dwarf',
    name: 'Brom',
    race: 'Enano',
    classLine: 'Enano · Guerrero 3',
    level: 3,
    hp: { current: 24, max: 24 },
  },
];

describe('roster filters', () => {
  it('extracts multiclass names without subclass or level suffixes', () => {
    expect(characterClasses(characters[1])).toEqual(['Paladín', 'Brujo']);
    expect(rosterClassOptions(characters)).toEqual(['Brujo', 'Guerrero', 'Paladín', 'Pícara']);
  });

  it('filters by race, level band, health, and favorite state', () => {
    expect(filterAndSortCharacters(characters, { raceFilter: 'Enano' }).map((hero) => hero.id))
      .toEqual(['dwarf']);
    expect(filterAndSortCharacters(characters, { levelFilter: '5-10', classFilter: 'Brujo' }).map((hero) => hero.id))
      .toEqual(['half-elf']);
    expect(filterAndSortCharacters(characters, { healthFilter: 'low' }).map((hero) => hero.id))
      .toEqual(['elf']);
    expect(filterAndSortCharacters(characters, { favoritesOnly: true }).map((hero) => hero.id))
      .toEqual(['elf']);
  });

  it('sorts by level and exposes only actual race options', () => {
    expect(filterAndSortCharacters(characters).map((hero) => hero.id))
      .toEqual(['elf', 'half-elf', 'dwarf']);
    expect(filterAndSortCharacters(characters, { sortBy: 'level-asc' }).map((hero) => hero.id))
      .toEqual(['dwarf', 'half-elf', 'elf']);
    expect(rosterRaceOptions(characters)).toEqual(['Elfa del Bosque', 'Enano', 'Semielfo']);
  });
});
