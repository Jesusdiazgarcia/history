import { describe, expect, it } from 'vitest';
import { SPELLS } from '../data/dndData';
import {
  getCharacterSpellClasses,
  getSpellAccess,
  preparationBlockReason,
  isSpellAvailableToCharacter,
  spellCastBlockReason,
} from './spellcasting';

const spellNamed = (name) => SPELLS.find((spell) => spell.name === name);

describe('spell access and casting requirements', () => {
  it('permite preparar pero bloquea lanzar conjuros, trucos y rituales sin poder actuar', () => {
    const spell = { custom: true, level: 1, ritual: true, id: 'prueba' };
    for (const [state, reason] of [
      [{ hp: { current: 0 } }, 'down'],
      [{ conditions: ['Inconsciente'] }, 'incapacitated'],
      [{ dead: true }, 'down'],
    ]) {
      const access = getSpellAccess({ classLine: 'Mago 1', slots: { 1: [true] }, ...state });
      expect(preparationBlockReason(spell, access)).toBeNull();
      const args = { ...access, spell, preparedSpellIds: [spell.id], availableLevels: [1] };
      expect(spellCastBlockReason(args)).toBe(reason);
      expect(spellCastBlockReason({ ...args, ritual: true })).toBe(reason);
      expect(spellCastBlockReason({ ...args, spell: { ...spell, level: 0 } })).toBe(reason);
    }
  });
  it('impide preparar Paso Brumoso a nivel 2 y lo permite a nivel 3 incluso sin ranuras libres', () => {
    const step = spellNamed('Paso Brumoso');
    const low = getSpellAccess({ classLine: 'Enano · Mago 2', slots: { 1: [true, true, true] } });
    expect(preparationBlockReason(step, low)).toBe('level');
    expect(spellCastBlockReason({ ...low, spell: step, preparedSpellIds: [step.id] })).toBe('level');
    expect(preparationBlockReason(spellNamed('Escudo (Shield)'), low)).toBeNull();
    const higher = getSpellAccess({ classLine: 'Mago 3', slots: { 1: [false], 2: [false, false] } });
    expect(preparationBlockReason(step, higher)).toBeNull();
    expect(spellCastBlockReason({ ...higher, spell: step, preparedSpellIds: [step.id] })).toBe('slots');
  });

  it('separa la progresión de cada clase de las ranuras disponibles para potenciar', () => {
    const access = getSpellAccess({ classLine: 'Mago 1 / Clérigo 3', slots: { 1: [true], 2: [true] } });
    expect(preparationBlockReason(spellNamed('Paso Brumoso'), access)).toBe('level');
    const shield = spellNamed('Escudo (Shield)');
    expect(spellCastBlockReason({ ...access, spell: shield, preparedSpellIds: [shield.id],
      targetLevel: 2, availableLevels: [2] })).toBeNull();
  });

  it('respeta la magia de pacto, subclases arcanas, trucos y conjuros personalizados', () => {
    const pact = getSpellAccess({ classLine: 'Brujo 3', pactLevel: 2, pactSlots: [false, false] });
    expect(preparationBlockReason(spellNamed('Paso Brumoso'), pact)).toBeNull();
    expect(preparationBlockReason({ custom: true, level: 3 }, pact)).toBe('level');
    expect(preparationBlockReason({ custom: true, level: 0 }, pact)).toBeNull();
    const knight = getSpellAccess({ classLine: 'Guerrero (Caballero Arcano) 3', slots: { 1: [false] } });
    expect(preparationBlockReason(spellNamed('Escudo (Shield)'), knight)).toBeNull();
    expect(preparationBlockReason(spellNamed('Curar Heridas'), knight)).toBe('class');
  });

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

  it('reconoce los trucos de Guerrero bendito y Guerrero druídico como conjuros de su clase', () => {
    const guide = spellNamed('Guía');
    const druidism = spellNamed('Druidismo');
    const paladin = getSpellAccess({
      classLine: 'Semielfo · Paladín 2', level: 2, casting: 'car', slots: { 1: [true, true] },
      fightingStyles: ['Guerrero bendito'], preparedSpells: [guide.id],
    });
    expect(preparationBlockReason(guide, paladin)).toBeNull();
    expect(spellCastBlockReason({ ...paladin, spell: guide, preparedSpellIds: [guide.id] })).toBeNull();
    const plainPaladin = getSpellAccess({
      classLine: 'Semielfo · Paladín 2', level: 2, casting: 'car', slots: { 1: [true, true] },
      fightingStyles: ['Defensa'], preparedSpells: [guide.id],
    });
    expect(preparationBlockReason(guide, plainPaladin)).toBe('class');
    expect(spellCastBlockReason({ ...plainPaladin, spell: guide, preparedSpellIds: [guide.id] })).toBe('class');

    const ranger = getSpellAccess({
      classLine: 'Elfo · Explorador 2', level: 2, casting: 'sab', slots: { 1: [true, true] },
      fightingStyles: ['Guerrero druídico'], preparedSpells: [druidism.id],
    });
    expect(preparationBlockReason(druidism, ranger)).toBeNull();
    expect(spellCastBlockReason({ ...ranger, spell: druidism, preparedSpellIds: [druidism.id] })).toBeNull();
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
