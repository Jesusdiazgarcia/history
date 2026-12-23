import { describe, expect, it } from 'vitest';
import { SPELLS } from '../data/dndData';
import {
  applyRest, computeArmorAc, effectiveSpeed, getAttackBonus, passiveInvestigation,
  paladinAuraBonus, saveTotal, skillTotal, spellStats,
} from './character';
import { actionPlan, advanceFeatures, isRaging, resolveSubclassAction, subclassKits } from './subclassActions';
import { chooseSubclass, levelForm, previewLevel } from './levelUp';
import { grantedSpells, preparedIdsFor } from './subclassSpells';

const base = (classLine, level, extra = {}) => ({
  id: 'a', name: 'A', level, classLine, race: 'Humano',
  stats: { fue: 12, des: 14, con: 12, int: 12, sab: 14, car: 16 },
  hp: { current: 20, max: 30, temp: 0 }, hitDice: level + 'd8',
  slots: {}, attacks: [{ name: 'Espada', bonus: 4 }], ac: 13,
  inventory: [], resources: [], traits: [], preparedSpells: [], conditions: [],
  ...extra,
});
const actionOf = (hero, title) => subclassKits(hero).flatMap(k => k.actions).find(a => a.title === title);
const enemy = (id) => ({ id, name: id, kind: 'npc', hp: 20 });
const resolve = (hero, title, input = {}, allies = [], enemies = [enemy('ogre')]) =>
  resolveSubclassAction([hero, ...allies], hero.id, { id: 'op', key: actionOf(hero, title)?.key, ...input }, enemies);

describe('Regresiones de progresión 2024', () => {
  it('Senda del Árbol del Mundo: Fuerza vital usa 1d6 + daño de Furia y las furias duran 1 minuto', () => {
    for (const [level, bonus] of [[3, 2], [9, 3], [16, 4]]) {
      const raging = base('Bárbaro (Senda del Árbol del Mundo) ' + level, level, { conditions: ['Furia'] });
      const action = actionOf(raging, 'Fuerza vital');
      expect(actionPlan(raging, action)).toMatchObject({ dice: [6], formula: '1d6+' + bonus });
      const ally = base('Mago 3', 3, { id: 'b', name: 'B', hp: { current: 5, max: 20, temp: 0 } });
      const result = resolve(raging, 'Fuerza vital', { rolls: [4], targets: ['b'], turn: 't1' }, [ally]);
      expect(result.error).toBeUndefined();
      expect(result.characters[1].hp.temp).toBe(4 + bonus);
      expect(resolve(result.characters[0], 'Fuerza vital', { id: 'op2', rolls: [4], targets: ['b'], turn: 't1' }, [ally]).error)
        .toMatch(/turno/i);
    }
    const notRaging = base('Bárbaro (Senda del Árbol del Mundo) 3', 3);
    expect(actionPlan(notRaging, actionOf(notRaging, 'Fuerza vital')).error).toMatch(/furia/i);
    const hero = base('Bárbaro (Senda del Árbol del Mundo) 3', 3);
    const activated = resolve(hero, 'Vitalidad del árbol', {});
    expect(activated.error).toBeUndefined();
    expect(activated.characters[0].hp.temp).toBe(3);
    expect(activated.characters[0].subclassEffects.rage.remaining).toBe(10);
    expect(activated.characters[0].resources[0].current).toBe(2);
    expect(advanceFeatures(activated.characters[0], 9).subclassEffects.rage.remaining).toBe(1);
    expect(advanceFeatures(activated.characters[0], 10).subclassEffects.rage).toBeUndefined();
  });

  it('Senda del Corazón Salvaje: las opciones de furia duran 10 rondas y exigen recurso', () => {
    const hero = base('Bárbaro (Senda del Corazón Salvaje) 3', 3);
    expect(actionOf(hero, 'Furia · Oso').minutes).toBe(1);
    const result = resolve(hero, 'Furia · Oso', {});
    expect(result.characters[0].subclassEffects.rage.remaining).toBe(10);
    expect(result.characters[0].resources[0].current).toBe(2);
  });

  it('Senda del Fanático: Furia divina exige Furia y Guerrero de los dioses limita los dados al máximo disponible', () => {
    const without = base('Bárbaro (Senda del Fanático) 3', 3);
    expect(actionPlan(without, actionOf(without, 'Furia divina')).error).toMatch(/furia/i);
    const withRage = { ...without, conditions: ['Furia'] };
    expect(actionPlan(withRage, actionOf(withRage, 'Furia divina')).formula).toBe('1d6+1');
    for (const [level, max] of [[3, 4], [6, 5], [12, 6], [17, 7]]) {
      const c = base('Bárbaro (Senda del Fanático) ' + level, level);
      expect(actionOf(c, 'Guerrero de los dioses').variable).toBe(max);
      expect(actionPlan(c, actionOf(c, 'Guerrero de los dioses'), { count: max + 1 }).error).toBeTruthy();
    }
  });

  it('Acechador de las Sombras: Golpe aterrador hace 2d6 y pasa a 2d8 en nivel 11', () => {
    const lvl3 = base('Explorador (Acechador de las Sombras) 3', 3);
    const lvl11 = base('Explorador (Acechador de las Sombras) 11', 11);
    expect(actionOf(lvl3, 'Golpe aterrador').dice).toEqual([6, 6]);
    expect(actionOf(lvl11, 'Golpe aterrador').dice).toEqual([8, 8]);
  });

  it('Errante Feérico: Golpes temibles solo una vez por criatura y turno', () => {
    const hero = base('Explorador (Errante Feérico) 3', 3);
    const enemies = [enemy('ogre'), enemy('goblin')];
    const first = resolve(hero, 'Golpes temibles', { rolls: [4], enemy: 'ogre', turn: 't1' }, [], enemies);
    expect(first.error).toBeUndefined();
    const next = first.characters[0];
    expect(resolve(next, 'Golpes temibles', { id: 'op2', rolls: [4], enemy: 'ogre', turn: 't1' }, [], enemies).error)
      .toMatch(/objetivo|turno/i);
    expect(resolve(next, 'Golpes temibles', { id: 'op3', rolls: [4], enemy: 'goblin', turn: 't1' }, [], enemies).error)
      .toBeUndefined();
    expect(resolve(next, 'Golpes temibles', { id: 'op4', rolls: [4], enemy: 'ogre', turn: 't2' }, [], enemies).error)
      .toBeUndefined();
  });

  it('Aura de Protección: +CAR mínima +1 a salvaciones propias y aliados, sin acumular y desactivada si estás incapacitado', () => {
    const paladin = base('Paladín (Juramento de Devoción) 6', 6, {
      stats: { fue: 14, des: 12, con: 14, int: 10, sab: 14, car: 16 },
    });
    const paladin2 = base('Paladín (Juramento de Gloria) 6', 6, {
      id: 'p2', stats: { fue: 14, des: 12, con: 14, int: 10, sab: 14, car: 20 },
    });
    const ally = base('Guerrero 4', 4, { id: 'b', stats: { ...base('X', 1).stats, sab: 12, car: 12 } });
    expect(paladinAuraBonus(paladin)).toBe(3);
    expect(saveTotal(paladin, 'sab')).toBe(2 + 3);
    expect(saveTotal(ally, 'sab', [paladin])).toBe(1 + 3);
    expect(saveTotal(ally, 'sab', [paladin, paladin2])).toBe(1 + 5);
    const lowCar = { ...paladin, stats: { ...paladin.stats, car: 8 } };
    expect(paladinAuraBonus(lowCar)).toBe(1);
    const incap = { ...paladin, conditions: ['Incapacitado'] };
    expect(paladinAuraBonus(incap)).toBe(0);
    expect(saveTotal(ally, 'sab', [incap])).toBe(1);
    expect(saveTotal({ ...paladin, classLine: 'Paladín 5' }, 'sab')).toBe(2);
  });

  it('Aprendiz de todo: medio bonificador de competencia solo a habilidades sin competencia', () => {
    const bard = base('Bardo 2', 5, { stats: { ...base('X', 1).stats, int: 12 }, skills: { investigacion: 0 } });
    const trained = { ...bard, skills: { investigacion: 1 } };
    const wizard = { ...bard, classLine: 'Mago 5' };
    expect(skillTotal(bard, { key: 'investigacion', attr: 'int' })).toBe(1 + 1);
    expect(skillTotal(trained, { key: 'investigacion', attr: 'int' })).toBe(1 + 3);
    expect(skillTotal(wizard, { key: 'investigacion', attr: 'int' })).toBe(1);
    expect(passiveInvestigation(bard)).toBe(12);
  });

  it('Velocidad de clase: Bárbaro 5, Explorador 6 y Monje 2–10 se aplican según nivel de clase', () => {
    expect(effectiveSpeed(base('Bárbaro 5', 5, { speed: 9 }))).toBe(12);
    expect(effectiveSpeed(base('Bárbaro 4', 4, { speed: 9 }))).toBe(9);
    expect(effectiveSpeed(base('Explorador 6', 6, { speed: 9 }))).toBe(12);
    expect(effectiveSpeed(base('Monje 2', 2, { speed: 9 }))).toBe(12);
    expect(effectiveSpeed(base('Monje 10', 10, { speed: 9 }))).toBe(15);
    // Velocidad sin armadura del Monje y Movimiento rápido del Bárbaro son rasgos distintos y se suman.
    expect(effectiveSpeed(base('Monje 2 / Bárbaro 5', 7, { speed: 9 }))).toBe(15);
    expect(effectiveSpeed(base('Monje 2', 2, { speed: 9, conditions: ['Agarrado'] }))).toBe(0);
  });

  it('CA de subclase: Draconic y Danza no usan un mínimo 10+DES si CAR es negativo', () => {
    const draconic = base('Hechicero (Linaje Dracónido) 3', 3, {
      stats: { ...base('X', 1).stats, des: 14, car: 8 },
    });
    expect(computeArmorAc(draconic)).toBe(10 + 2 - 1);
    const dancer = base('Bardo (Colegio de la Danza) 3', 3, {
      stats: { ...base('X', 1).stats, des: 14, car: 8 },
    });
    expect(computeArmorAc(dancer)).toBe(10 + 2 - 1);
    const monk = base('Monje 2', 2, {
      stats: { ...base('X', 1).stats, des: 14, sab: 16, con: 10 },
    });
    expect(computeArmorAc(monk)).toBe(10 + 2 + 3);
  });

  it('Subida de nivel: recalcula la CA sin armadura e incluye la mejora de característica', () => {
    const monk = base('Monje 3', 3, {
      stats: { fue: 10, des: 14, con: 12, int: 10, sab: 16, car: 10 },
      ac: 15, exp: 2700, hp: { current: 20, max: 20, temp: 0 }, hitDice: '3d8', milestones: 0,
    });
    const result = previewLevel(monk, { ...levelForm(monk, 'Monje'), asiMode: '+2', attr1: 'sab' });
    expect(result.error).toBe('');
    expect(result.next.stats.sab).toBe(18);
    expect(result.next.ac).toBe(10 + 2 + 4);
  });

  it('Cambiar de subclase limpia efectos temporales y no deja rasgos de la anterior', () => {
    const old = base('Hechicero (Linaje Dracónido) 3', 3, {
      subclassEffects: { sacred: { weapon: 'Espada' }, rage: { remaining: 10 }, stars: { form: 'Arquero' } },
      combatInspiration: { name: 'A', die: 6 }, arcaneWard: 5, portents: [20],
      featureTurn: { id: 't1', used: ['x'] }, lastFeature: { id: 'op' },
    });
    const next = chooseSubclass(old, 'Hechicero', 'Magia Salvaje');
    expect(next.classLine).toContain('Magia Salvaje');
    expect(next.subclassEffects).toEqual({});
    expect(next.combatInspiration).toBeNull();
    expect(next.arcaneWard).toBeNull();
    expect(next.portents).toBeNull();
    expect(next.featureTurn).toBeNull();
    expect(next.lastFeature).toBeNull();
    expect(isRaging(next)).toBe(false);
  });

  it('Multiclase: el atributo mágico se elige por clase del conjuro y no por el nivel total', () => {
    const c = base('Brujo 3 / Clérigo 5', 8, {
      stats: { fue: 10, des: 12, con: 12, int: 10, sab: 18, car: 14 }, casting: 'car',
    });
    const eldritchBlast = SPELLS.find(s => s.classes.length === 1 && s.classes[0] === 'Brujo');
    const bless = SPELLS.find(s => s.name.startsWith('Bendición'));
    expect(spellStats(c, eldritchBlast)).toMatchObject({ ability: 'car', dc: 8 + 3 + 2, attack: 3 + 2 });
    expect(spellStats(c, bless)).toMatchObject({ ability: 'sab', dc: 8 + 3 + 4, attack: 3 + 4 });
    expect(getAttackBonus(c, { bonusSource: 'spell' }, eldritchBlast)).toBe(5);
    expect(getAttackBonus(c, { bonusSource: 'spell' }, bless)).toBe(7);
  });

  it('Conjuros de subclase siempre preparados no consumen el límite ni mutan los preparados', () => {
    const cleric = base('Clérigo (Dominio de la Vida) 3', 3, { preparedSpells: [1] });
    const granted = grantedSpells(cleric);
    expect(granted.size).toBeGreaterThan(0);
    const prepared = preparedIdsFor(cleric);
    for (const id of granted) expect(prepared).toContain(id);
    expect(cleric.preparedSpells).toEqual([1]);
    expect(applyRest(cleric, 'long').preparedSpells).toEqual([1]);
  });
});
