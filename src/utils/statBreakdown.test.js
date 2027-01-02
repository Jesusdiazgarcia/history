import { describe, expect, it } from 'vitest';
import { buildCharacterStatBreakdown } from './statBreakdown';

describe('buildCharacterStatBreakdown', () => {
  it('explains armor AC, proficiency, multiclass total level, saves, and skills from real calculations', () => {
    const hero = {
      name: 'Lyra',
      level: 5,
      classLine: 'Guerrero 3 / Pícaro 2',
      ac: 18,
      hp: { current: 38, max: 42, temp: 5 },
      stats: { fue: 16, des: 14, con: 14, int: 10, sab: 12, car: 8 },
      savesProf: { fue: true, con: true },
      skills: { atletismo: 1, sigilo: 2 },
      inventory: [
        { name: 'Cota de malla', equipped: true },
        { name: 'Escudo', equipped: true },
      ],
      conditions: [],
    };

    const result = buildCharacterStatBreakdown(hero);

    expect(result.ac.isManual).toBe(false);
    expect(result.ac.parts.join(' ')).toContain('Cota de malla: base 16');
    expect(result.ac.parts.join(' ')).toContain('Escudo: +2');
    expect(result.ac.notes.join(' ')).toMatch(/Sigilo/i);

    expect(result.proficiency.isMulticlass).toBe(true);
    expect(result.proficiency.total).toBe(3);
    expect(result.proficiency.parts[0]).toContain('Guerrero 3 + Pícaro 2');

    expect(result.initiative.total).toBe(2);
    expect(result.hp.parts.join(' ')).toContain('42');
    expect(result.hp.parts.join(' ')).toContain('+5');

    const sigilo = result.skills.find((s) => s.key === 'sigilo');
    expect(sigilo.total).toBe(8);
    expect(sigilo.profLabel).toBe('Pericia ×2');
    expect(sigilo.mode).toBe('dis');

    const fueSave = result.saves.find((s) => s.key === 'fue');
    expect(fueSave.total).toBe(6);
    expect(fueSave.formula).toBe('FUE +3 + Comp. +3 = +6');
  });

  it('flags manual AC values without inventing fake modifier breakdowns', () => {
    const result = buildCharacterStatBreakdown({
      level: 3,
      classLine: 'Mago 3',
      ac: 17,
      hp: { current: 10, max: 20 },
      exhaustion: 4,
      stats: { fue: 8, des: 14, con: 12, int: 16, sab: 10, car: 10 },
      inventory: [],
    });

    expect(result.ac.isManual).toBe(true);
    expect(result.ac.parts).toEqual([]);
    expect(result.ac.notes[0]).toMatch(/manual/i);
    expect(result.hp.total).toBe(20);
    expect(result.hp.parts.join(' ')).not.toMatch(/mitad/i);
    expect(result.exhaustion).toMatchObject({ level: 4, d20Penalty: 8, speed: 3 });
  });
});
