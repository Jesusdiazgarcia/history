import { describe, expect, it } from 'vitest';
import { SPELLS } from '../data/dndData';
import {
  getCharacterSpellClasses,
  isSpellAvailableToCharacter,
  spellCastBlockReason,
} from './spellcasting';

const spellNamed = (name) => SPELLS.find((spell) => spell.name === name);

describe('spell access and casting requirements', () => {
  it('defines class access for every spell in the shared compendium', () => {
    expect(SPELLS.every((spell) => spell.classes.length > 0)).toBe(true);
  });

  it('allows only spells available to the character class and grants wizard-list access to arcane subclasses', () => {
    const wizard = getCharacterSpellClasses({ classLine: 'Tiefling · Mago (Escuela de Evocación) 3' });
    const eldritchKnight = getCharacterSpellClasses({
      classLine: 'Humano · Guerrero (Caballero Arcano) 3',
    });

    expect(isSpellAvailableToCharacter(spellNamed('Escudo (Shield)'), wizard)).toBe(true);
    expect(isSpellAvailableToCharacter(spellNamed('Curar Heridas'), wizard)).toBe(false);
    expect(isSpellAvailableToCharacter(spellNamed('Escudo (Shield)'), eldritchKnight)).toBe(true);
  });

  it('requires leveled spells to be prepared and a matching slot to be available', () => {
    const wizard = getCharacterSpellClasses({ classLine: 'Mago 3' });
    const shield = spellNamed('Escudo (Shield)');

    expect(spellCastBlockReason({
      spell: shield,
      characterClasses: wizard,
      availableLevels: [1],
    })).toBe('unprepared');
    expect(spellCastBlockReason({
      spell: shield,
      characterClasses: wizard,
      preparedSpellIds: [shield.id],
      availableLevels: [],
    })).toBe('slots');
    expect(spellCastBlockReason({
      spell: shield,
      characterClasses: wizard,
      preparedSpellIds: [shield.id],
      availableLevels: [1],
    })).toBeNull();
  });

  it('allows an unprepared wizard ritual but requires other casters to prepare it', () => {
    const detectMagic = spellNamed('Detectar Magia');
    const wizard = getCharacterSpellClasses({ classLine: 'Mago 3' });
    const cleric = getCharacterSpellClasses({ classLine: 'Clérigo 3' });

    expect(spellCastBlockReason({
      spell: detectMagic,
      characterClasses: wizard,
      ritual: true,
    })).toBeNull();
    expect(spellCastBlockReason({
      spell: detectMagic,
      characterClasses: cleric,
      ritual: true,
    })).toBe('unprepared');
  });
});
