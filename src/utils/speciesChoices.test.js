import { describe, expect, it } from 'vitest';
import {
  ORIGIN_FEATS,
  SPECIES_RULES,
  buildSpeciesOutcome,
  defaultSpeciesSelection,
  speciesSelectionIssues,
} from './speciesChoices';

describe('speciesChoices (D&D 2024)', () => {
  it('incluye las 10 dotes de origen oficiales y excluye dotes generales', () => {
    expect(ORIGIN_FEATS).toHaveLength(10);
    expect(ORIGIN_FEATS.map((f) => f.id)).not.toContain('conjurador-guerra');
    expect(ORIGIN_FEATS.map((f) => f.id)).not.toContain('centinela');
  });

  it('Humano exige habilidad extra y dote de origen, empieza con Inspiración heroica y aplica Duro/Afortunado/Alerta', () => {
    const empty = defaultSpeciesSelection('Humano');
    const issues = speciesSelectionIssues('Humano', empty, ['atletismo']);
    expect(issues.length).toBe(2);

    const dupSkill = speciesSelectionIssues('Humano', { ...empty, skill: 'atletismo', originFeatId: 'duro' }, ['atletismo']);
    expect(dupSkill).toHaveLength(1);
    expect(dupSkill[0].text).toMatch(/ya está elegida/i);

    const tough = buildSpeciesOutcome({ name: 'Humano', speed: 9 }, { size: 'Pequeño', skill: 'persuasión', originFeatId: 'duro' }, 3);
    expect(tough.size).toBe('Pequeño');
    expect(tough.inspiration).toBe(true);
    expect(tough.extraSkills).toEqual(['persuasión']);
    expect(tough.hpBonus).toBe(6);
    expect(tough.traits.some((t) => t.name === 'Dote: Duro (Tough)')).toBe(true);

    const lucky = buildSpeciesOutcome({ name: 'Humano', speed: 9 }, { size: 'Mediano', skill: 'sigilo', originFeatId: 'afortunado' }, 5);
    expect(lucky.traits.find((t) => t.name === 'Dote: Afortunado (Lucky)')).toMatchObject({ maxUses: 3, uses: 3, resetOn: 'long' });

    const alert = buildSpeciesOutcome({ name: 'Humano', speed: 9 }, { size: 'Mediano', skill: 'percepción', originFeatId: 'alerta' }, 1);
    expect(alert.initBonus).toBe(2);
  });

  it('cubre las 9 especies con sus elecciones y efectos 2024', () => {
    const species = Object.keys(SPECIES_RULES);
    expect(species).toHaveLength(9);

    const woodElf = buildSpeciesOutcome({ name: 'Elfo', speed: 9 }, { size: 'Mediano', choice: 'bosque', skill: 'percepción' }, 1);
    expect(woodElf.speed).toBe(10.5);
    expect(woodElf.extraSkills).toEqual(['percepción']);
    expect(woodElf.traits.find((t) => t.name === 'Visión en la oscuridad')?.desc).toContain('18 m');

    const drow = buildSpeciesOutcome({ name: 'Elfo', speed: 9 }, { size: 'Mediano', choice: 'drow', skill: 'sigilo' }, 1);
    expect(drow.traits.find((t) => t.name === 'Visión en la oscuridad')?.desc).toContain('36 m');

    expect(defaultSpeciesSelection('Tiefling').size).toBe('Mediano');

    const orc = buildSpeciesOutcome({ name: 'Orco', speed: 9 }, defaultSpeciesSelection('Orco'), 1);
    expect(orc.resources.map((r) => r.name)).toEqual(['Carrera de adrenalina', 'Resistencia implacable']);

    const dragonborn = buildSpeciesOutcome({ name: 'Dragonborn', speed: 9 }, { size: 'Mediano', choice: 'oro' }, 1);
    expect(dragonborn.resources.find((r) => r.name === 'Arma de aliento')?.max).toBe(2);

    const tieflingMissing = speciesSelectionIssues('Tiefling', { size: 'Mediano', choice: '' });
    expect(tieflingMissing).toHaveLength(1);
  });
});
