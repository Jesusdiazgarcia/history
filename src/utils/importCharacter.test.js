import { describe, expect, it } from 'vitest';
import { normalizeCharacter } from './importCharacter';

describe('character import goals', () => {
  it('preserves personal goals and their completion state', () => {
    const character = normalizeCharacter({
      id: 'hero-1',
      name: 'Lyra',
      level: 1,
      stats: { fue: 10, des: 14, con: 12, int: 13, sab: 15, car: 11 },
      hp: { current: 8, max: 8 },
      ac: 14,
      speed: 9,
      goals: [{ id: 'goal-1', text: 'Encontrar a mi mentora', completed: true }],
    }, 0);

    expect(character.goals).toEqual([
      { id: 'goal-1', text: 'Encontrar a mi mentora', completed: true },
    ]);
  });

  it('reports the first item correctly when normalizing a single imported character', () => {
    expect(() => normalizeCharacter({})).toThrow('Ficha 1: falta el campo "id"');
  });
});
