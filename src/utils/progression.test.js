import { describe, expect, it } from 'vitest';
import { advancementLine, levelChanges, levelHitPoints } from './progression';
import { classAdvances } from '../data/classAdvances';
import { parseClassLevels } from './character';
import { rewardProgress } from './encounterRewards';

describe('Progresión de personaje', () => {
  it('suma el PG de especie en cada nivel, con valor fijo y con tirada', () => {
    const dwarf = { race: 'Enano', level: 1, stats: { con: 14 } };
    expect(9 + levelHitPoints(dwarf, 4)).toBe(16);
    expect(levelHitPoints({ ...dwarf, level: 2 }, 6)).toBe(9);
    expect(levelHitPoints({ ...dwarf, race: 'Humano' }, 4)).toBe(6);
  });

  it('mantiene el mínimo de PG y acumula la bonificación de Duro una sola vez', () => {
    const dwarf = { race: 'Enano', level: 3, stats: { con: 8 } };
    expect(levelHitPoints(dwarf, 1)).toBe(2);
    expect(levelHitPoints(dwarf, 1, 'duro')).toBe(10);
    expect(levelHitPoints({ ...dwarf, traits: [{ name: 'Dote: Duro (Tough)' }] }, 1)).toBe(4);
  });

  it('identifica clases de fichas antiguas sin perder la subclase ni la especie', () => {
    const line = advancementLine('Elfa del Bosque · Pícara (Asesina) 7 / Paladina 2');
    expect(line).toBe('Elfa del Bosque · Pícaro (Asesina) 7 / Paladín 2');
    expect(parseClassLevels(line, ['Paladín', 'Pícaro'])[0].level).toBe(7);
    expect(advancementLine(line, 'Elfa del Bosque · Pícara (Asesina) 6 / Paladina 2'))
      .toBe('Elfa del Bosque · Pícara (Asesina) 7 / Paladina 2');
  });

  it('distingue las habilidades de clase del nivel total y evita duplicar ataque extra', () => {
    const classes = [{ name: 'Guerrero', level: 5 }, { name: 'Paladín', level: 4 }];
    expect(classAdvances('Paladín', 5, classes).map(([title]) => title))
      .toEqual(['Corcel fiel', 'Conjuros de nivel 2']);
    expect(classAdvances('Paladín', 5).map(([title]) => title))
      .toEqual(['Ataque extra', 'Corcel fiel', 'Conjuros de nivel 2']);
    expect(classAdvances('Brujo', 15)[0][1]).toContain('nivel 8');
    expect(classAdvances('Mago', 4)).toEqual([]);
  });

  it('muestra las mejoras reales sin confundir espacios gastados con espacios nuevos', () => {
    const before = { level: 4, stats: { con: 19 }, slots: { 1: [false, true] }, traits: [{ name: 'Anterior' }] };
    const after = { level: 5, stats: { con: 20 }, slots: { 1: [true, true], 2: [true] },
      traits: [...before.traits, { name: 'Dote', desc: 'Descripción' }] };
    const rows = levelChanges(before, after, [{ name: 'Constitución', key: 'con' }]);
    expect(rows.map(row => row[1])).toEqual(['Competencia +3', 'Constitución', 'Dote', 'Espacios de nivel 2']);
    expect(rows[1][2]).toBe('19 → 20');
    expect(rows[2][2]).toBe('Descripción');
  });

  it('detecta un aumento de nivel de pacto con la misma cantidad de espacios', () => {
    const before = { level: 2, pactLevel: 1, pactSlots: [true, false] };
    expect(levelChanges(before, { ...before, level: 3, pactLevel: 2 }, [])[0][2]).toBe('2 espacios de nivel 2');
    expect(levelChanges(before, before, [])).toEqual([]);
  });

  it('conserva el excedente de PX y topa el progreso en el nivel máximo', () => {
    expect(rewardProgress({ exp: 600, level: 1 }, 0)).toMatchObject({ ready: true, percent: 100 });
    expect(rewardProgress({ exp: 600, level: 2 }, 0)).toMatchObject({ ready: false, percent: 50 });
    expect(rewardProgress({ exp: 400000, level: 20 }, 0)).toMatchObject({ ready: false, percent: 100 });
  });
});
