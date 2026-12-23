import { describe, expect, it } from 'vitest';
import { SPELLS } from '../data/dndData';
import { levelForm, previewLevel } from './levelUp';
import { withLevelChoices } from './levelChoiceTestHelper';
import {
  expertiseFor, fightingStylesFor, invocationsFor, levelDecisionPlan, maneuversFor, metamagicFor,
} from './levelDecisions';

const XP = [0, 0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000,
  85000, 100000, 120000, 140000, 165000, 195000, 225000, 265000, 305000, 355000];
const base = (classLine, level, extra = {}) => ({
  id: 'a', name: 'A', level, classLine, exp: XP[Math.min(20, level + 1)],
  stats: { fue: 14, des: 14, con: 14, int: 14, sab: 14, car: 14 },
  hp: { current: 20, max: 20, temp: 0 }, hitDice: level + 'd8',
  skills: {}, preparedSpells: [], inventory: [], resources: [], traits: [],
  ...extra,
});
const optionsOf = (preview, field) => preview.decisions.groups
  .find((group) => group.field === field).options.filter((option) => !option.disabled);
const groupOf = (preview, field) => preview.decisions.groups.find((group) => group.field === field);
const spellOptions = (preview) => preview.decisions.spells.spells.options;
const cantripOptions = (preview) => preview.decisions.spells.cantrips.options;
const KNOWLEDGE = new Set(['conArcano', 'historia', 'investigación', 'medicina', 'naturaleza', 'religión']);

describe('Decisiones obligatorias al subir de nivel', () => {
  it('no preselecciona opciones y exige completar cada grupo', () => {
    const c = base('Hechicero 1', 1);
    const form = levelForm(c, 'Hechicero');
    expect(form).toMatchObject({
      fightingStyles: [], maneuvers: [], invocations: [], metamagic: [], expertise: [],
      classFeatureChoices: {}, cantrips: [], spells: [],
    });
    const preview = previewLevel(c, form);
    expect(preview.next).toBeNull();
    expect(preview.decisions.hasChoices).toBe(true);
    expect(groupOf(preview, 'metamagic')).toMatchObject({ needed: 2, selected: [] });
    expect(preview.decisions.spells.spells).toMatchObject({ needed: 2, selected: [] });
    expect(preview.error).toMatch(/metamagia/i);
  });

  it('calcula las cantidades según las tablas 2024', () => {
    expect([1, 2, 5, 7, 9, 12, 15, 18].map((level) => invocationsFor('Brujo', level)))
      .toEqual([1, 3, 5, 6, 7, 8, 9, 10]);
    expect([3, 7, 10, 15].map((level) => maneuversFor('Guerrero', level, 'Maestro de Batalla')))
      .toEqual([3, 5, 7, 9]);
    expect(maneuversFor('Guerrero', 3, 'Campeón')).toBe(0);
    expect([2, 10, 17].map((level) => metamagicFor('Hechicero', level))).toEqual([2, 4, 6]);
    expect(fightingStylesFor('Guerrero', 1)).toBe(1);
    expect(fightingStylesFor('Guerrero', 7, 'Campeón')).toBe(2);
    expect(fightingStylesFor('Paladín', 1)).toBe(0);
    expect(fightingStylesFor('Paladín', 2)).toBe(1);
    expect(fightingStylesFor('Explorador', 2)).toBe(1);
    expect([1, 6, 9].map((level) => expertiseFor('Bardo', level))).toEqual([0, 2, 4]);
    expect([1, 4, 6].map((level) => expertiseFor('Pícaro', level))).toEqual([2, 2, 4]);
    expect([1, 2, 9].map((level) => expertiseFor('Explorador', level))).toEqual([0, 1, 3]);
    expect([1, 2].map((level) => expertiseFor('Mago', level))).toEqual([0, 1]);
  });

  it('exige estilo de combate al entrar en Guerrero, Paladín 2 y Explorador 2', () => {
    const fighter = base('Mago 1', 1);
    let form = levelForm(fighter, 'Guerrero');
    let preview = previewLevel(fighter, form);
    expect(preview.next).toBeNull();
    expect(groupOf(preview, 'fightingStyles').needed).toBe(1);
    expect(preview.error).toMatch(/estilo de combate/i);
    form = { ...form, fightingStyles: [optionsOf(preview, 'fightingStyles')[0].value] };
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toHaveLength(1);
    expect(preview.next.levelHistory.at(-1)).toContain('Estilo de combate:');

    const paladin = base('Paladín 1', 1);
    form = levelForm(paladin, 'Paladín');
    preview = previewLevel(paladin, form);
    expect(preview.error).toMatch(/estilo de combate/i);
    const paladinOptions = optionsOf(preview, 'fightingStyles').map((option) => option.value);
    expect(paladinOptions).toEqual(expect.arrayContaining(['Tiro con arco', 'Combate sin armas', 'Guerrero bendito']));
    expect(paladinOptions).not.toContain('Guerrero druídico');
    form = { ...form, fightingStyles: ['Duelo'] };
    preview = previewLevel(paladin, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(paladin, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toHaveLength(1);
    expect(preview.next.fightingStyles).toEqual(['Duelo']);

    const ranger = base('Explorador 1', 1, { skills: { percepcion: 1, sigilo: 1, supervivencia: 1 } });
    form = levelForm(ranger, 'Explorador');
    preview = previewLevel(ranger, form);
    expect(preview.error).toMatch(/estilo de combate/i);
    form = { ...form, fightingStyles: ['Tiro con arco'] };
    preview = previewLevel(ranger, form);
    expect(groupOf(preview, 'expertise').needed).toBe(1);
    expect(preview.error).toMatch(/pericia/i);
    form = { ...form, expertise: ['percepcion'] };
    preview = previewLevel(ranger, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(ranger, form);
    expect(preview.error).toBe('');
    expect(preview.next.expertise).toEqual(['percepcion']);
    expect(preview.next.skills.percepcion).toBe(2);
    expect(preview.next.skills.sigilo).toBe(1);
  });

  it('aplica las listas de estilos 2024 y pide los 2 trucos de Guerrero bendito o druídico', () => {
    const fighter = base('Mago 1', 1);
    let preview = previewLevel(fighter, levelForm(fighter, 'Guerrero'));
    const fighterStyles = optionsOf(preview, 'fightingStyles').map((option) => option.value);
    expect(fighterStyles).toEqual(expect.arrayContaining(['Tiro con arco', 'Defensa', 'Combate sin armas']));
    expect(fighterStyles).not.toContain('Guerrero bendito');
    expect(fighterStyles).not.toContain('Guerrero druídico');

    const paladin = base('Paladín 1', 1);
    let form = { ...levelForm(paladin, 'Paladín'), fightingStyles: ['Guerrero bendito'] };
    preview = previewLevel(paladin, form);
    let cantrips = preview.decisions.spells.cantrips;
    expect(cantrips).toMatchObject({
      needed: 2, selected: [], title: 'Trucos de Guerrero bendito', owner: 'Clérigo',
    });
    expect(cantrips.options.length).toBeGreaterThanOrEqual(2);
    expect(cantrips.options.every((option) =>
      SPELLS.find((spell) => spell.id === option.value).classes.includes('Clérigo'))).toBe(true);
    expect(cantrips.help).toMatch(/2 trucos de Clérigo para Guerrero bendito/i);
    expect(preview.error).toMatch(/2 trucos/i);
    const clericCantrips = cantrips.options.slice(0, 2).map((option) => option.value);
    form = { ...form, cantrips: [clericCantrips[0]] };
    expect(previewLevel(paladin, form).error).toMatch(/2 trucos/i);
    const wrongCantrip = SPELLS.find((spell) => spell.level === 0 &&
      spell.classes.includes('Mago') && !spell.classes.includes('Clérigo'));
    expect(previewLevel(paladin, { ...form, cantrips: [clericCantrips[0], wrongCantrip.id] }).error)
      .toMatch(/Revisa los trucos/i);
    form = { ...form, cantrips: clericCantrips };
    preview = previewLevel(paladin, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(paladin, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Guerrero bendito']);
    expect(preview.next.preparedSpells).toEqual(expect.arrayContaining([...clericCantrips, form.spells[0]]));
    expect(preview.next.levelHistory.at(-1)).toContain('Trucos:');

    const ranger = base('Explorador 1', 1, { skills: { percepcion: 1, sigilo: 1 } });
    form = levelForm(ranger, 'Explorador');
    preview = previewLevel(ranger, form);
    const rangerStyles = optionsOf(preview, 'fightingStyles').map((option) => option.value);
    expect(rangerStyles).toEqual(expect.arrayContaining([
      'Tiro con arco', 'Combate con armas a dos manos', 'Protección', 'Combate sin armas', 'Guerrero druídico',
    ]));
    expect(rangerStyles).not.toContain('Guerrero bendito');
    form = { ...form, fightingStyles: ['Guerrero druídico'] };
    preview = previewLevel(ranger, form);
    cantrips = preview.decisions.spells.cantrips;
    expect(cantrips).toMatchObject({
      needed: 2, selected: [], title: 'Trucos de Guerrero druídico', owner: 'Druida',
    });
    expect(cantrips.options.every((option) =>
      SPELLS.find((spell) => spell.id === option.value).classes.includes('Druida'))).toBe(true);
    expect(cantrips.help).toMatch(/2 trucos de Druida para Guerrero druídico/i);
    const druidCantrips = cantrips.options.slice(0, 2).map((option) => option.value);
    form = { ...form, expertise: [optionsOf(preview, 'expertise')[0].value] };
    preview = previewLevel(ranger, form);
    expect(preview.error).toMatch(/2 trucos/i);
    form = { ...form, cantrips: druidCantrips };
    preview = previewLevel(ranger, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(ranger, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Guerrero druídico']);
    expect(preview.next.preparedSpells).toEqual(expect.arrayContaining([...druidCantrips, form.spells[0]]));

    const regular = base('Paladín 1', 1);
    form = { ...levelForm(regular, 'Paladín'), fightingStyles: ['Tiro con arco'] };
    preview = previewLevel(regular, form);
    expect(preview.decisions.spells.cantrips).toMatchObject({ needed: 0, selected: [] });
    expect(preview.error).toMatch(/conjuro/i);

    const oldPaladin = base('Paladín 2', 2, { fightingStyles: ['Guerrero bendito'] });
    preview = previewLevel(oldPaladin, {
      ...levelForm(oldPaladin, 'Paladín'), subclass: 'Juramento de Devoción',
    });
    expect(preview.decisions.groups.some((group) => group.field === 'fightingStyles')).toBe(false);
    expect(preview.decisions.spells.cantrips.needed).toBe(0);
    expect(preview.error).toMatch(/conjuro/i);
  });

  it('exige las maniobras del Maestro de Batalla y las amplía en niveles posteriores', () => {
    const fighter = base('Guerrero 2', 2, { fightingStyles: ['Defensa'] });
    let form = { ...levelForm(fighter, 'Guerrero'), subclass: 'Maestro de Batalla' };
    let preview = previewLevel(fighter, form);
    expect(preview.error).toMatch(/3 maniobras/i);
    const maneuvers = optionsOf(preview, 'maneuvers').map((option) => option.value);
    form = { ...form, maneuvers: maneuvers.slice(0, 2) };
    expect(previewLevel(fighter, form).error).toMatch(/3 maniobras/i);
    form = { ...form, maneuvers: maneuvers.slice(0, 4) };
    expect(previewLevel(fighter, form).error).toMatch(/3 maniobras/i);
    form = { ...form, maneuvers: maneuvers.slice(0, 3) };
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.maneuvers).toEqual(maneuvers.slice(0, 3));
    expect(preview.next.levelHistory.at(-1)).toContain('Maniobras:');

    const veteran = base('Guerrero (Maestro de Batalla) 6', 6, {
      fightingStyles: ['Defensa'], maneuvers: ['Emboscada', 'Cambio de posición ventajoso', 'Parada'],
    });
    preview = previewLevel(veteran, levelForm(veteran, 'Guerrero'));
    expect(groupOf(preview, 'maneuvers')).toMatchObject({ needed: 2, selected: [] });
    expect(groupOf(preview, 'maneuvers').options.some((option) => option.value === 'Emboscada')).toBe(false);
    expect(preview.error).toMatch(/2 maniobras/i);
  });

  it('exige invocaciones del Brujo y valida sus prerrequisitos', () => {
    const warlock = base('Brujo 1', 1, { invocations: ['Pacto del filo'] });
    let form = levelForm(warlock, 'Brujo');
    let preview = previewLevel(warlock, form);
    expect(groupOf(preview, 'invocations')).toMatchObject({ needed: 2, selected: [] });
    expect(preview.error).toMatch(/invocaci/i);
    const picks = optionsOf(preview, 'invocations').slice(0, 2).map((option) => option.value);
    form = { ...form, invocations: picks };
    preview = previewLevel(warlock, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.invocations).toEqual(['Pacto del filo', ...picks]);
    expect(preview.next.preparedSpells).toHaveLength(1);

    const old = base('Brujo 11', 11, {
      invocations: ['Pacto de la hoja', 'Pacto de la cadena', 'Pacto del tomo',
        'Armadura de sombras', 'Mente sobrenatural', 'Visión del diablo', 'Lanza sobrenatural'],
    });
    const context = { name: 'Brujo', classLevel: 12, subclass: 'El Infernal', afterLine: 'Brujo (El Infernal) 12', targetLevel: 12 };
    const blocked = levelDecisionPlan(old, { invocations: ['Hoja devoradora'] }, context);
    expect(blocked.groups.find((group) => group.field === 'invocations').options
      .find((option) => option.value === 'Hoja devoradora').desc).toContain('Requiere Filo sediento');
    expect(levelDecisionPlan(old, { invocations: ['Hoja devoradora'] }, context).error)
      .toMatch(/Filo sediento/);
    expect(levelDecisionPlan(old, { invocations: ['Filo sediento'] }, context).error).toBe('');
    expect(levelDecisionPlan(old, {}, context).groups.find((group) => group.field === 'invocations')
      .existing).toContain('Pacto del filo');
  });

  it('permite repetir invocaciones repetibles y rechaza duplicar las demás', () => {
    const warlock = base('Brujo 1', 1, { invocations: ['Pacto del filo'] });
    let form = { ...levelForm(warlock, 'Brujo'), invocations: ['Descarga agónica', 'Descarga agónica'] };
    let preview = previewLevel(warlock, form);
    const group = groupOf(preview, 'invocations');
    expect(group.needed).toBe(2);
    expect(group.selected).toEqual(['Descarga agónica', 'Descarga agónica']);
    expect(group.options.find((option) => option.value === 'Descarga agónica').repeatable).toBe(true);
    expect(group.options.find((option) => option.value === 'Pacto del filo')).toBeUndefined();
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.invocations).toEqual(['Pacto del filo', 'Descarga agónica', 'Descarga agónica']);

    const duplicate = { ...levelForm(warlock, 'Brujo'), invocations: ['Pacto de la cadena', 'Pacto de la cadena'] };
    expect(previewLevel(warlock, duplicate).error).toMatch(/más de una vez/i);
  });

  it('exige metamagia del Hechicero y respeta las opciones ya elegidas', () => {
    const sorcerer = base('Hechicero 1', 1);
    let form = levelForm(sorcerer, 'Hechicero');
    let preview = previewLevel(sorcerer, form);
    expect(preview.error).toMatch(/metamagia/i);
    const metamagic = optionsOf(preview, 'metamagic').slice(0, 2).map((option) => option.value);
    form = { ...form, metamagic };
    preview = previewLevel(sorcerer, form);
    expect(preview.error).toMatch(/2 conjuros/i);
    form = { ...form, spells: spellOptions(preview).slice(0, 2).map((option) => option.value) };
    preview = previewLevel(sorcerer, form);
    expect(preview.error).toBe('');
    expect(preview.next.metamagic).toEqual(metamagic);
    expect(preview.next.preparedSpells).toHaveLength(2);
    expect(preview.next.levelHistory.at(-1)).toContain('Metamagia:');

    const higher = base('Hechicero 9', 9, { metamagic: ['Cuidadoso', 'Distante'] });
    preview = previewLevel(higher, levelForm(higher, 'Hechicero'));
    const group = groupOf(preview, 'metamagic');
    expect(group.needed).toBe(2);
    expect(group.options.every((option) => !['Cuidadoso', 'Distante'].includes(option.value))).toBe(true);
    expect(preview.error).toMatch(/2 opciones de metamagia/i);
  });

  it('exige pericias según clase, competencia y nivel sin inventar competencias', () => {
    const rogue = base('Mago 1', 1, { skills: { sigilo: 1, percepcion: 1, acrobacias: 1 } });
    let form = levelForm(rogue, 'Pícaro');
    let preview = previewLevel(rogue, form);
    expect(groupOf(preview, 'expertise').needed).toBe(2);
    expect(optionsOf(preview, 'expertise').map((option) => option.value).sort())
      .toEqual(['acrobacias', 'percepcion', 'sigilo']);
    expect(preview.error).toMatch(/2 pericias/i);
    form = { ...form, expertise: ['sigilo', 'acrobacias'] };
    preview = previewLevel(rogue, form);
    expect(preview.error).toBe('');
    expect(preview.next.expertise).toEqual(['sigilo', 'acrobacias']);
    expect(preview.next.skills.sigilo).toBe(2);
    expect(preview.next.skills.acrobacias).toBe(2);

    const bard = base('Bardo 1', 1, { skills: { engaño: 1, 'persuasión': 1, perspicacia: 1 } });
    form = levelForm(bard, 'Bardo');
    preview = previewLevel(bard, form);
    expect(groupOf(preview, 'expertise').needed).toBe(2);
    form = { ...form, expertise: ['engaño', 'persuasión'] };
    preview = previewLevel(bard, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(bard, form);
    expect(preview.error).toBe('');
    expect(preview.next.expertise).toHaveLength(2);

    const wizard = base('Mago 1', 1, {
      skills: { atletismo: 1, percepcion: 1, historia: 1, 'investigación': 1, 'religión': 1 },
    });
    form = levelForm(wizard, 'Mago');
    preview = previewLevel(wizard, form);
    const options = optionsOf(preview, 'expertise').map((option) => option.value);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((key) => KNOWLEDGE.has(key))).toBe(true);
    expect(options).toEqual(expect.arrayContaining(['historia', 'investigación', 'religión']));
    form = { ...form, expertise: ['historia'] };
    preview = previewLevel(wizard, form);
    expect(preview.error).toMatch(/conjuro/i);
    form = { ...form, spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(wizard, form);
    expect(preview.error).toBe('');
    expect(preview.next.expertise).toEqual(['historia']);
    expect(preview.next.skills.historia).toBe(2);

    const legacy = base('Mago 1', 1, { skills: undefined });
    form = levelForm(legacy, 'Mago');
    preview = previewLevel(legacy, form);
    const fallback = optionsOf(preview, 'expertise').map((option) => option.value);
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback.every((key) => KNOWLEDGE.has(key))).toBe(true);
    form = { ...form, expertise: [fallback[0]], spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(legacy, form);
    expect(preview.error).toBe('');
    expect(preview.next.skills[fallback[0]]).toBe(2);
  });

  it('exige conjuros y trucos nuevos según la clase, nivel y catálogo disponible', () => {
    const existing = SPELLS.find((spell) => spell.classes?.includes('Mago') && spell.level === 1);
    const wizard = base('Mago 1', 1, { preparedSpells: [existing.id] });
    let preview = previewLevel(wizard, levelForm(wizard, 'Mago'));
    expect(preview.decisions.spells.cantrips.needed).toBe(0);
    expect(preview.decisions.spells.spells.options.some((option) => option.value === existing.id)).toBe(false);
    let form = {
      ...levelForm(wizard, 'Mago'),
      expertise: [optionsOf(preview, 'expertise')[0].value],
      spells: [spellOptions(preview)[0].value],
    };
    preview = previewLevel(wizard, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toEqual([existing.id, spellOptions(preview)[0].value]);

    const highWizard = base('Mago 4', 4);
    preview = previewLevel(highWizard, levelForm(highWizard, 'Mago'));
    expect(groupOf(preview, 'expertise')).toBeUndefined();
    expect(preview.decisions.spells.spells.needed).toBe(2);
    expect(preview.decisions.spells.spells.options.every((option) =>
      SPELLS.find((spell) => spell.id === option.value).level <= 3)).toBe(true);

    const fighter = base('Guerrero 2', 2, { fightingStyles: ['Defensa'] });
    form = { ...levelForm(fighter, 'Guerrero'), subclass: 'Caballero Arcano' };
    preview = previewLevel(fighter, form);
    expect(preview.decisions.spells.cantrips.needed).toBe(2);
    expect(preview.decisions.spells.spells.needed).toBe(3);
    expect(cantripOptions(preview).every((option) =>
      SPELLS.find((spell) => spell.id === option.value).level === 0)).toBe(true);
    expect(spellOptions(preview).every((option) =>
      SPELLS.find((spell) => spell.id === option.value).classes?.includes('Mago'))).toBe(true);
    expect(preview.error).toMatch(/2 trucos/i);
    form = {
      ...form,
      cantrips: cantripOptions(preview).slice(0, 2).map((option) => option.value),
      spells: spellOptions(preview).slice(0, 3).map((option) => option.value),
    };
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.casting).toBe('int');
    expect(preview.next.preparedSpells).toHaveLength(5);
  });

  it('exige las elecciones de orden de Clérigo y Druida cuando corresponden', () => {
    const cleric = base('Mago 1', 1, { skills: { historia: 1 } });
    let form = levelForm(cleric, 'Clérigo');
    let preview = previewLevel(cleric, form);
    expect(preview.decisions.features.map((feature) => feature.key)).toEqual(['divineOrder']);
    expect(preview.decisions.features[0].selected).toBe('');
    expect(preview.error).toMatch(/orden divina/i);
    form = {
      ...form,
      classFeatureChoices: { divineOrder: 'Protector' },
      cantrips: cantripOptions(preview).slice(0, 3).map((option) => option.value),
      spells: spellOptions(preview).slice(0, 4).map((option) => option.value),
    };
    preview = previewLevel(cleric, form);
    expect(preview.error).toBe('');
    expect(preview.next.classFeatureChoices).toMatchObject({ divineOrder: 'Protector' });
    expect(preview.next.levelHistory.at(-1)).toContain('Orden divina');

    const oldCleric = base('Clérigo 1', 1);
    preview = previewLevel(oldCleric, levelForm(oldCleric, 'Clérigo'));
    expect(preview.decisions.features).toEqual([]);
    form = { ...levelForm(oldCleric, 'Clérigo'), spells: [spellOptions(preview)[0].value] };
    preview = previewLevel(oldCleric, form);
    expect(preview.error).toBe('');
    expect(preview.next.classFeatureChoices).toBeUndefined();

    const highCleric = base('Clérigo 6', 6, { classFeatureChoices: { divineOrder: 'Protector' } });
    preview = previewLevel(highCleric, levelForm(highCleric, 'Clérigo'));
    expect(preview.decisions.features.map((feature) => feature.key)).toEqual(['blessedStrikes']);
    expect(preview.error).toMatch(/golpes benditos/i);
    form = {
      ...levelForm(highCleric, 'Clérigo'),
      classFeatureChoices: { blessedStrikes: 'Lanzamiento potente' },
      spells: [spellOptions(preview)[0].value],
    };
    preview = previewLevel(highCleric, form);
    expect(preview.error).toBe('');
    expect(preview.next.classFeatureChoices).toEqual({
      divineOrder: 'Protector', blessedStrikes: 'Lanzamiento potente',
    });
    expect(preview.decisions.features.find((feature) => feature.key === 'blessedStrikes').options
      .map((option) => option.value)).toEqual(['Golpe divino', 'Lanzamiento potente']);

    const druid = base('Bárbaro 1', 1, { skills: { naturaleza: 1 } });
    preview = previewLevel(druid, levelForm(druid, 'Druida'));
    expect(preview.decisions.features.map((feature) => feature.key)).toEqual(['primalOrder']);
    expect(preview.decisions.features[0].options.map((option) => option.value))
      .toEqual(['Guardián', 'Naturalista']);
    expect(preview.error).toMatch(/orden primigenia/i);

    const highDruid = base('Druida 6', 6, { classFeatureChoices: { primalOrder: 'Guardián' } });
    preview = previewLevel(highDruid, levelForm(highDruid, 'Druida'));
    expect(preview.decisions.features.find((feature) => feature.key === 'elementalFury').options
      .map((option) => option.value)).toEqual(['Golpe primordial', 'Lanzamiento potente']);
  });

  it('añade el truco extra de Taumaturgo y Naturalista y el de Mano de Mago del Bribón Arcano', () => {
    const cleric = base('Mago 1', 1);
    let form = {
      ...levelForm(cleric, 'Clérigo'),
      classFeatureChoices: { divineOrder: 'Taumaturgo' },
    };
    let preview = previewLevel(cleric, form);
    expect(preview.decisions.features[0].selected).toBe('Taumaturgo');
    expect(preview.decisions.spells.cantrips.needed).toBe(4);
    expect(preview.error).toMatch(/4 trucos/i);
    form = {
      ...form,
      cantrips: cantripOptions(preview).slice(0, 4).map((option) => option.value),
      spells: spellOptions(preview).slice(0, 4).map((option) => option.value),
    };
    preview = previewLevel(cleric, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toHaveLength(8);

    const druid = base('Bárbaro 1', 1);
    form = {
      ...levelForm(druid, 'Druida'),
      classFeatureChoices: { primalOrder: 'Naturalista' },
    };
    preview = previewLevel(druid, form);
    expect(preview.decisions.spells.cantrips.needed).toBe(3);
    expect(preview.error).toMatch(/3 trucos/i);

    const mageHand = SPELLS.find((spell) => spell.name === 'Mano de Mago');
    const rogue = base('Pícaro 2', 2, { skills: { sigilo: 2, percepcion: 2 } });
    form = { ...levelForm(rogue, 'Pícaro'), subclass: 'Bribón Arcano' };
    preview = previewLevel(rogue, form);
    expect(preview.decisions.spells.cantrips.needed).toBe(2);
    expect(preview.decisions.spells.cantrips.auto).toEqual([mageHand.id]);
    expect(cantripOptions(preview).some((option) => option.value === mageHand.id)).toBe(false);
    expect(preview.error).toMatch(/2 trucos/i);
    form = {
      ...form,
      cantrips: cantripOptions(preview).slice(0, 2).map((option) => option.value),
      spells: spellOptions(preview).slice(0, 3).map((option) => option.value),
    };
    preview = previewLevel(rogue, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toContain(mageHand.id);
    expect(preview.next.preparedSpells).toHaveLength(6);
  });

  it('conserva fichas antiguas sin campos nuevos y no exige decisiones de niveles pasados', () => {
    const champion = base('Guerrero 2', 2);
    let preview = previewLevel(champion, { ...levelForm(champion, 'Guerrero'), subclass: 'Campeón' });
    expect(preview.decisions.groups.some((group) => group.field === 'fightingStyles')).toBe(false);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toBeUndefined();

    const oldChampion = base('Guerrero (Campeón) 6', 6);
    preview = previewLevel(oldChampion, levelForm(oldChampion, 'Guerrero'));
    expect(groupOf(preview, 'fightingStyles')).toMatchObject({ needed: 1, selected: [] });
    expect(preview.error).toMatch(/estilo de combate/i);

    const oldBard = base('Bardo 2', 2);
    preview = previewLevel(oldBard, { ...levelForm(oldBard, 'Bardo'), subclass: 'Colegio del Conocimiento' });
    expect(groupOf(preview, 'expertise')).toBeUndefined();
    expect(preview.error).toMatch(/conjuro/i);
    const form = {
      ...levelForm(oldBard, 'Bardo'), subclass: 'Colegio del Conocimiento',
      spells: [spellOptions(preview)[0].value],
    };
    preview = previewLevel(oldBard, form);
    expect(preview.error).toBe('');
    expect(preview.next.expertise).toBeUndefined();
    expect(preview.next.preparedSpells).toHaveLength(1);

    const oldWarlock = base('Brujo 2', 2, {
      invocations: ['Pacto de la hoja', 'Pacto de la cadena', 'Pacto del tomo'], preparedSpells: [1],
      skills: { engaño: 2 },
    });
    preview = previewLevel(oldWarlock, { ...levelForm(oldWarlock, 'Brujo'), subclass: 'El Infernal' });
    expect(groupOf(preview, 'invocations')).toBeUndefined();
    expect(preview.decisions.spells.spells.needed).toBe(1);
    const warlockForm = {
      ...levelForm(oldWarlock, 'Brujo'), subclass: 'El Infernal',
      spells: [spellOptions(preview)[0].value],
    };
    preview = previewLevel(oldWarlock, warlockForm);
    expect(preview.error).toBe('');
    expect(preview.next.invocations).toEqual(['Pacto de la hoja', 'Pacto de la cadena', 'Pacto del tomo']);
    expect(preview.next.preparedSpells).toEqual([1, spellOptions(preview)[0].value]);
    expect(preview.next.skills).toEqual({ engaño: 2 });
  });
});

describe('Sustituciones opcionales al subir de nivel', () => {
  it('no preselecciona y exige completar o vaciar la sustitución de estilo de combate', () => {
    const fighter = base('Guerrero 1', 1, { fightingStyles: ['Defensa'] });
    let form = levelForm(fighter, 'Guerrero');
    let preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Defensa']);
    let replacement = preview.decisions.replacements.find((entry) => entry.id === 'fightingStyle');
    expect(replacement).toMatchObject({ from: '', to: '' });
    expect(replacement.fromOptions.map((option) => option.value)).toEqual(['Defensa']);
    expect(replacement.toOptions.map((option) => option.value)).toContain('Duelo');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Defensa');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Guerrero bendito');

    form = { ...form, replacements: { fightingStyle: { from: 'Defensa' } } };
    expect(previewLevel(fighter, form).error).toMatch(/Completa la sustitución de estilo de combate/i);
    form = { ...form, replacements: { fightingStyle: { from: 'Defensa', to: 'Guerrero bendito' } } };
    expect(previewLevel(fighter, form).error).toMatch(/Revisa la opción nueva/i);
    form = { ...form, replacements: { fightingStyle: { from: 'Defensa', to: 'Duelo' } } };
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Duelo']);
    expect(preview.next.levelHistory.at(-1)).toContain('Estilo de combate sustituido: Defensa → Duelo');
  });

  it('sustituye maniobras del Maestro de Batalla solo al aprender maniobras nuevas', () => {
    const fighter = base('Guerrero (Maestro de Batalla) 6', 6, {
      maneuvers: ['Aremetida', 'Ataque preciso', 'Ataque y derribo'],
    });
    let form = withLevelChoices(fighter, levelForm(fighter, 'Guerrero'));
    let preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    const replacement = preview.decisions.replacements.find((entry) => entry.id === 'maneuver');
    expect(replacement).toBeTruthy();
    expect(replacement.toOptions.map((option) => option.value)).toContain('Ataque provocador');
    const target = replacement.toOptions.find((option) => option.value === 'Ataque provocador').value;
    form = { ...form, replacements: { maneuver: { from: 'Aremetida', to: target } } };
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.maneuvers).toContain(target);
    expect(preview.next.maneuvers).not.toContain('Aremetida');
    expect(preview.next.maneuvers).toHaveLength(5);
    expect(preview.next.levelHistory.at(-1)).toContain('Maniobra sustituida');

    const veteran = base('Guerrero (Maestro de Batalla) 4', 4, {
      maneuvers: ['Aremetida', 'Ataque preciso', 'Ataque y derribo'],
    });
    preview = previewLevel(veteran, withLevelChoices(veteran, levelForm(veteran, 'Guerrero')));
    expect(preview.decisions.replacements.some((entry) => entry.id === 'maneuver')).toBe(false);
  });

  it('sustituye invocaciones sin quitar prerrequisitos y valida la nueva', () => {
    const warlock = base('Brujo 4', 4, {
      invocations: ['Pacto del filo', 'Filo sediento', 'Descarga agónica'],
    });
    let form = withLevelChoices(warlock, levelForm(warlock, 'Brujo'));
    let preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    const replacement = preview.decisions.replacements.find((entry) => entry.id === 'invocation');
    expect(replacement.fromOptions.map((option) => option.value)).not.toContain('Pacto del filo');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Pacto del filo');
    expect(replacement.fromOptions.map((option) => option.value)).toContain('Descarga agónica');

    form = { ...form, replacements: { invocation: { from: 'Pacto del filo', to: 'Armadura de sombras' } } };
    expect(previewLevel(warlock, form).error).toMatch(/requisito de otra invocación/i);
    form = { ...form, replacements: { invocation: { from: 'Descarga agónica', to: 'Pacto del filo' } } };
    expect(previewLevel(warlock, form).error).toMatch(/Ya tienes la invocación/i);
    form = { ...form, replacements: { invocation: { from: 'Descarga agónica' } } };
    expect(previewLevel(warlock, form).error).toMatch(/Completa la sustitución de invocación/i);
    form = { ...form, replacements: { invocation: { from: 'Descarga agónica', to: 'Mente sobrenatural' } } };
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.invocations).toContain('Mente sobrenatural');
    expect(preview.next.invocations.filter((value) => value === 'Descarga agónica')).toHaveLength(0);
    expect(preview.next.invocations).toContain('Filo sediento');
    expect(preview.next.levelHistory.at(-1)).toContain('Invocación sustituida');

    const missing = base('Brujo 4', 4, {
      invocations: ['Pacto de la cadena', 'Armadura de sombras', 'Descarga agónica'],
    });
    form = withLevelChoices(missing, levelForm(missing, 'Brujo'));
    form = { ...form, replacements: { invocation: { from: 'Pacto de la cadena', to: 'Filo sediento' } } };
    expect(previewLevel(missing, form).error).toMatch(/La invocación Filo sediento requiere Pacto del filo/i);
  });

  it('sustituye metamagia por otra opción no conocida ni elegida en el nivel', () => {
    const sorcerer = base('Hechicero 3', 3, { metamagic: ['Cuidadoso', 'Distante'] });
    let form = withLevelChoices(sorcerer, { ...levelForm(sorcerer, 'Hechicero'), asiMode: 'none' });
    let preview = previewLevel(sorcerer, form);
    expect(preview.error).toBe('');
    const replacement = preview.decisions.replacements.find((entry) => entry.id === 'metamagic');
    expect(replacement.toOptions.map((option) => option.value)).toContain('Potenciado');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Cuidadoso');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Distante');
    form = { ...form, replacements: { metamagic: { from: 'Cuidadoso', to: 'Potenciado' } } };
    preview = previewLevel(sorcerer, form);
    expect(preview.error).toBe('');
    expect(preview.next.metamagic).toEqual(['Potenciado', 'Distante']);
    expect(preview.next.levelHistory.at(-1)).toContain('Metamagia sustituida');
  });

  it('sustituye trucos y conjuros preparados de Bardo sin preseleccionar nada', () => {
    const viciousMockery = SPELLS.find((spell) => spell.name === 'Burla Viciosa');
    const dancingLights = SPELLS.find((spell) => spell.name === 'Luces Danzantes');
    const cureWounds = SPELLS.find((spell) => spell.name === 'Curar Heridas');
    const healingWord = SPELLS.find((spell) => spell.name === 'Palabra de Curación');
    const bard = base('Bardo 1', 1, { preparedSpells: [viciousMockery.id, cureWounds.id] });
    let form = withLevelChoices(bard, levelForm(bard, 'Bardo'));
    let preview = previewLevel(bard, form);
    expect(preview.error).toBe('');
    let cantrip = preview.decisions.replacements.find((entry) => entry.id === 'cantrip');
    let spell = preview.decisions.replacements.find((entry) => entry.id === 'spell');
    expect(cantrip).toMatchObject({ from: '', to: '' });
    expect(spell).toMatchObject({ from: '', to: '', title: 'Sustituir conjuro preparado' });
    expect(cantrip.fromOptions.map((option) => option.value)).toEqual([String(viciousMockery.id)]);
    expect(spell.fromOptions.map((option) => option.value)).toEqual([String(cureWounds.id)]);

    form = { ...form, replacements: { cantrip: { from: String(viciousMockery.id) } } };
    expect(previewLevel(bard, form).error).toMatch(/Completa la sustitución de truco/i);
    form = { ...form, replacements: { spell: { from: String(cureWounds.id) } } };
    expect(previewLevel(bard, form).error).toMatch(/Completa la sustitución de conjuro preparado/i);
    form = {
      ...form,
      replacements: {
        cantrip: { from: String(viciousMockery.id), to: String(dancingLights.id) },
        spell: { from: String(cureWounds.id), to: String(healingWord.id) },
      },
    };
    preview = previewLevel(bard, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toContain(dancingLights.id);
    expect(preview.next.preparedSpells).not.toContain(viciousMockery.id);
    expect(preview.next.preparedSpells).toContain(healingWord.id);
    expect(preview.next.preparedSpells).not.toContain(cureWounds.id);
    expect(preview.next.levelHistory.at(-1)).toContain('Conjuro sustituido');
    expect(preview.next.levelHistory.at(-1)).toContain('Truco sustituido');
  });

  it('limita los trucos del Bribón Arcano y permite los de Guerrero bendito y druídico', () => {
    const mageHand = SPELLS.find((spell) => spell.name === 'Mano de Mago');
    const minorIllusion = SPELLS.find((spell) => spell.name === 'Ilusión Menor');
    const rogue = base('Pícaro (Bribón Arcano) 3', 3, { preparedSpells: [mageHand.id, minorIllusion.id] });
    let form = withLevelChoices(rogue, { ...levelForm(rogue, 'Pícaro'), asiMode: 'none' });
    let preview = previewLevel(rogue, form);
    expect(preview.error).toBe('');
    const rogueCantrip = preview.decisions.replacements.find((entry) => entry.id === 'cantrip');
    expect(rogueCantrip.fromOptions.map((option) => option.value)).not.toContain(String(mageHand.id));
    expect(rogueCantrip.toOptions.map((option) => option.value)).not.toContain(String(mageHand.id));
    expect(rogueCantrip.fromOptions.map((option) => option.value)).toContain(String(minorIllusion.id));

    const guidingBolt = SPELLS.find((spell) => spell.name === 'Guía');
    const sacredFlame = SPELLS.find((spell) => spell.name === 'Llama Sagrada');
    const resistance = SPELLS.find((spell) => spell.name === 'Resistencia');
    const paladin = base('Paladín 3', 3, {
      fightingStyles: ['Guerrero bendito'], preparedSpells: [guidingBolt.id, sacredFlame.id],
    });
    form = withLevelChoices(paladin, { ...levelForm(paladin, 'Paladín'), asiMode: 'none' });
    preview = previewLevel(paladin, form);
    expect(preview.error).toBe('');
    const paladinCantrip = preview.decisions.replacements.find((entry) => entry.id === 'cantrip');
    expect(paladinCantrip.fromOptions.map((option) => option.value)).toEqual(
      [String(guidingBolt.id), String(sacredFlame.id)].sort((a, b) => SPELLS.find((s) => String(s.id) === a).name.localeCompare(SPELLS.find((s) => String(s.id) === b).name, 'es')),
    );
    form = {
      ...form,
      replacements: { cantrip: { from: String(guidingBolt.id), to: String(resistance.id) } },
    };
    preview = previewLevel(paladin, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toContain(resistance.id);
    expect(preview.next.preparedSpells).not.toContain(guidingBolt.id);
  });

  it('no ofrece sustituciones de conjuros preparados a Clérigo, Druida, Paladín, Explorador ni Mago', () => {
    const cleric = base('Clérigo 3', 3);
    let preview = previewLevel(cleric, withLevelChoices(cleric, levelForm(cleric, 'Clérigo')));
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('spell');

    const druid = base('Druida 3', 3);
    preview = previewLevel(druid, withLevelChoices(druid, levelForm(druid, 'Druida')));
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('spell');

    const paladin = base('Paladín 3', 3);
    preview = previewLevel(paladin, withLevelChoices(paladin, levelForm(paladin, 'Paladín')));
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('spell');

    const ranger = base('Explorador 3', 3);
    preview = previewLevel(ranger, withLevelChoices(ranger, levelForm(ranger, 'Explorador')));
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('spell');

    const wizard = base('Mago 3', 3, { preparedSpells: [SPELLS.find((spell) => spell.name === 'Proyectil Mágico').id] });
    preview = previewLevel(wizard, withLevelChoices(wizard, levelForm(wizard, 'Mago')));
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('spell');
    expect(preview.decisions.replacements.map((entry) => entry.id)).not.toContain('cantrip');
  });

  it('conserva fichas antiguas sin campos de sustitución y permite omitirlas', () => {
    const oldFighter = base('Guerrero 1', 1);
    let preview = previewLevel(oldFighter, levelForm(oldFighter, 'Guerrero'));
    expect(preview.error).toBe('');
    expect(preview.decisions.replacements).toEqual([]);
    expect(preview.next.fightingStyles).toBeUndefined();

    const oldBard = base('Bardo 1', 1);
    let form = withLevelChoices(oldBard, levelForm(oldBard, 'Bardo'));
    preview = previewLevel(oldBard, form);
    expect(preview.error).toBe('');
    expect(preview.decisions.replacements).toEqual([]);
    expect(preview.next.preparedSpells).toHaveLength(1);

    const fighter = base('Guerrero 1', 1, { fightingStyles: ['Defensa'] });
    form = levelForm(fighter, 'Guerrero');
    preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Defensa']);
  });
});

describe('Alias de estilos de combate 2024', () => {
  it('reconoce los nombres anteriores en fichas guardadas sin duplicar estilos', () => {
    const fighter = base('Guerrero 1', 1, {
      fightingStyles: ['Arquería', 'Lucha sin armas'],
    });
    let form = { ...levelForm(fighter, 'Guerrero'), replacements: { fightingStyle: { from: 'Arquería', to: 'Duelo' } } };
    let preview = previewLevel(fighter, form);
    expect(preview.error).toBe('');
    const replacement = preview.decisions.replacements.find((entry) => entry.id === 'fightingStyle');
    expect(replacement.fromOptions.map((option) => option.value)).toEqual([
      'Tiro con arco', 'Combate sin armas',
    ]);
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Tiro con arco');
    expect(replacement.toOptions.map((option) => option.value)).not.toContain('Combate sin armas');
    expect(preview.next.fightingStyles).toEqual(['Duelo', 'Combate sin armas']);
    expect(preview.next.levelHistory.at(-1)).toContain('Tiro con arco → Duelo');

    const champion = base('Guerrero (Campeón) 6', 6, {
      fightingStyles: ['Arquería'],
    });
    form = levelForm(champion, 'Guerrero');
    preview = previewLevel(champion, form);
    const newStyles = optionsOf(preview, 'fightingStyles').map((option) => option.value);
    expect(newStyles).not.toContain('Tiro con arco');
    expect(newStyles).toContain('Combate con dos armas');
    form = { ...form, fightingStyles: ['Combate con armas grandes'] };
    preview = previewLevel(champion, form);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual([
      'Tiro con arco', 'Combate con armas a dos manos',
    ]);
  });

  it('conserva el nombre anterior en fichas que no cambian de estilo', () => {
    const oldFighter = base('Guerrero 1', 1, { fightingStyles: ['Lucha sin armas'] });
    let preview = previewLevel(oldFighter, levelForm(oldFighter, 'Guerrero'));
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Lucha sin armas']);
    expect(oldFighter.fightingStyles).toEqual(['Lucha sin armas']);

    const oldPaladin = base('Paladín 3', 3, { fightingStyles: ['Lucha a ciegas'] });
    let paladinForm = { ...levelForm(oldPaladin, 'Paladín'), asiMode: 'none' };
    preview = previewLevel(oldPaladin, paladinForm);
    paladinForm = {
      ...paladinForm,
      spells: spellOptions(preview).slice(0, 1).map((option) => option.value),
    };
    preview = previewLevel(oldPaladin, paladinForm);
    expect(preview.error).toBe('');
    expect(preview.next.fightingStyles).toEqual(['Lucha a ciegas']);
  });
});

describe('Pacto del grimorio al subir de nivel', () => {
  it('exige 3 trucos y 2 conjuros rituales de nivel 1 de cualquier clase y los guarda preparados', () => {
    const warlock = base('Brujo 1', 1, { invocations: ['Pacto del filo'] });
    let form = {
      ...levelForm(warlock, 'Brujo'),
      invocations: ['Pacto del grimorio', 'Mente sobrenatural'],
    };
    let preview = previewLevel(warlock, form);
    expect(preview.next).toBeNull();
    const cantripGroup = groupOf(preview, 'tomeCantrips');
    const ritualGroup = groupOf(preview, 'tomeRituals');
    expect(cantripGroup).toMatchObject({ needed: 3, selected: [] });
    expect(ritualGroup).toMatchObject({ needed: 2, selected: [] });
    expect(preview.error).toMatch(/Libro de las sombras/i);
    const cantripOptions = cantripGroup.options;
    const ritualOptions = ritualGroup.options;
    expect(cantripOptions.find((option) => option.value === SPELLS.find((s) => s.name === 'Llama Sagrada').id)).toBeTruthy();
    expect(cantripOptions.find((option) => option.value === SPELLS.find((s) => s.name === 'Druidismo').id)).toBeTruthy();
    expect(cantripOptions.find((option) => option.value === SPELLS.find((s) => s.name === 'Prestidigitación').id)).toBeTruthy();
    expect(ritualOptions.map((option) => option.value).sort()).toEqual(
      SPELLS.filter((spell) => spell.level === 1 && spell.ritual).map((spell) => spell.id).sort(),
    );
    expect(ritualOptions.some((option) => /Ritual/.test(option.desc))).toBe(true);

    form = { ...form, cantrips: [], spells: [] };
    preview = previewLevel(warlock, form);
    form = {
      ...form,
      tomeCantrips: cantripOptions.slice(0, 3).map((option) => option.value),
      tomeRituals: ritualOptions.slice(0, 2).map((option) => option.value),
      spells: spellOptions(preview).slice(0, 1).map((option) => option.value),
    };
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toHaveLength(6);
    for (const option of [...cantripOptions.slice(0, 3), ...ritualOptions.slice(0, 2)]) {
      expect(preview.next.preparedSpells).toContain(option.value);
    }
    expect(preview.next.tomeCantrips).toBeUndefined();
    expect(preview.next.tomeRituals).toBeUndefined();
    expect(preview.next.levelHistory.at(-1)).toContain('Conjuros rituales del Libro de las sombras');
    expect(preview.next.levelHistory.at(-1)).toContain('Trucos del Libro de las sombras');
  });

  it('bloquea si falta parte de la elección y libera si no se elige el Pacto del grimorio', () => {
    const warlock = base('Brujo 1', 1, { invocations: ['Pacto del filo'] });
    let form = {
      ...levelForm(warlock, 'Brujo'),
      invocations: ['Pacto del grimorio', 'Mente sobrenatural'],
    };
    let preview = previewLevel(warlock, form);
    const cantripOptions = groupOf(preview, 'tomeCantrips').options;
    const ritualOptions = groupOf(preview, 'tomeRituals').options;
    form = {
      ...form,
      tomeCantrips: cantripOptions.slice(0, 3).map((option) => option.value),
      tomeRituals: [],
    };
    preview = previewLevel(warlock, form);
    expect(preview.error).toMatch(/Elige 2 conjuros rituales para el Libro de las sombras/i);

    form = {
      ...form,
      invocations: ['Mente sobrenatural', 'Armadura de sombras'],
      tomeCantrips: cantripOptions.slice(0, 3).map((option) => option.value),
      tomeRituals: ritualOptions.slice(0, 2).map((option) => option.value),
    };
    preview = previewLevel(warlock, form);
    expect(preview.decisions.groups.some((group) => group.field === 'tomeCantrips')).toBe(false);
    expect(preview.decisions.groups.some((group) => group.field === 'tomeRituals')).toBe(false);
    expect(preview.next).toBeNull();
    expect(preview.error).toMatch(/Elige 1 conjuro/i);
    form = { ...form, spells: spellOptions(preview).slice(0, 1).map((option) => option.value) };
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.preparedSpells).toHaveLength(1);
    expect(preview.next.preparedSpells).not.toContain(cantripOptions[0].value);
  });

  it('también exige las elecciones cuando se obtiene al sustituir una invocación', () => {
    const warlock = base('Brujo 4', 4, {
      invocations: ['Pacto de la cadena', 'Armadura de sombras', 'Descarga agónica'],
    });
    let form = {
      ...levelForm(warlock, 'Brujo'),
      replacements: { invocation: { from: 'Pacto de la cadena', to: 'Pacto del grimorio' } },
    };
    let preview = previewLevel(warlock, form);
    expect(groupOf(preview, 'tomeCantrips')).toMatchObject({ needed: 3, selected: [] });
    expect(groupOf(preview, 'tomeRituals')).toMatchObject({ needed: 2, selected: [] });
    form = withLevelChoices(warlock, form);
    preview = previewLevel(warlock, form);
    expect(preview.error).toBe('');
    expect(preview.next.invocations).toContain('Pacto del grimorio');
    expect(preview.next.invocations).not.toContain('Pacto de la cadena');
    for (const id of [...form.tomeCantrips, ...form.tomeRituals]) {
      expect(preview.next.preparedSpells).toContain(id);
    }
  });
});
