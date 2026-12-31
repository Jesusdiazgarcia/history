import { describe, expect, it } from 'vitest';
import { decodeCharacterCode, encodeCharacterCode, normalizeCharacter } from './importCharacter';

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

    expect(character.backstory).toBe('');
    expect(character.sex).toBe('');
    expect(character.goals).toEqual([
      { id: 'goal-1', text: 'Encontrar a mi mentora', completed: true },
    ]);
  });

  it('reports the first item correctly when normalizing a single imported character', () => {
    expect(() => normalizeCharacter({})).toThrow('Ficha 1: falta el campo "id"');
  });

  it('preserves spell-derived attack bonuses in imported character data', () => {
    const character = normalizeCharacter({
      id: 'hero-2',
      name: 'Iria',
      level: 3,
      stats: { fue: 8, des: 14, con: 12, int: 9, sab: 10, car: 10 },
      hp: { current: 12, max: 12 },
      ac: 12,
      speed: 9,
      attacks: [
        { name: 'Rayo de Escarcha', bonus: 5, bonusSource: 'spell', dmg: '1d8', type: 'Frío' },
        { name: 'Daga', bonus: 4, dmg: '1d4+2', type: 'Perforante' },
      ],
    });

    expect(character.attacks).toEqual([
      { name: 'Rayo de Escarcha', bonus: 5, bonusSource: 'spell', dmg: '1d8', type: 'Frío' },
      { name: 'Daga', bonus: 4, dmg: '1d4+2', type: 'Perforante' },
    ]);
  });

  it('shares a full character through a Unicode-safe code that can be imported again', () => {
    const character = normalizeCharacter({
      id: 'hero-share-1',
      name: 'Iria del Alba',
      level: 3,
      classLine: 'Clériga · Dominio de la Vida',
      stats: { fue: 10, des: 12, con: 14, int: 11, sab: 16, car: 13 },
      hp: { current: 22, max: 24 },
      ac: 16,
      speed: 9,
      sex: 'Personalizado para la prueba',
      backstory: 'Crecí en el puerto.\nBusco el faro.',
      notes: 'Busca a su hermana en la Cripta.',
      inventory: [{ name: 'Medallón de Ámbar', rarity: 'pocoComun' }],
    });

    expect(decodeCharacterCode(encodeCharacterCode(character))).toMatchObject({
      id: 'hero-share-1',
      name: 'Iria del Alba',
      classLine: 'Clériga · Dominio de la Vida',
      sex: 'Personalizado para la prueba',
      backstory: 'Crecí en el puerto.\nBusco el faro.',
      notes: 'Busca a su hermana en la Cripta.',
      inventory: [{ name: 'Medallón de Ámbar', weight: 0, rarity: 'pocoComun' }],
    });
  });
});
