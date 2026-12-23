import { describe, expect, it } from 'vitest';
import { CLASSES, SPELLS, SUBCLASSES } from '../data/dndData';
import { profBonus } from './character';
import { classInfo } from './progression';
import { resourceOptions } from './classResources';
import { subclassKits, actionPlan, isRaging } from './subclassActions';
import { levelForm, previewLevel, subclassChoices } from './levelUp';
import { grantedSpells, preparedIdsFor } from './subclassSpells';
import { withLevelChoices } from './levelChoiceTestHelper';

// Valores esperados escritos a partir de las tablas 2024, no derivados de las funciones comprobadas.
const CLASS_DIE = {
  Bárbaro: 12, Bardo: 8, Brujo: 8, Clérigo: 8, Druida: 8, Explorador: 10,
  Guerrero: 10, Hechicero: 6, Mago: 6, Monje: 8, Paladín: 10, Pícaro: 8,
};
const ASI = {
  Guerrero: [4, 6, 8, 12, 14, 16, 19],
  Pícaro: [4, 8, 10, 12, 16, 19],
};
const asiLevels = name => ASI[name] || [4, 8, 12, 16, 19];
const expectedPb = level => level <= 4 ? 2 : level <= 8 ? 3 : 4;
const conMod = 2;
const stats14 = { fue: 14, des: 14, con: 14, int: 14, sab: 14, car: 14 };

const baseResources = (name, level) => {
  const list = [];
  if (name === 'Bárbaro') list.push(['Furia', level >= 6 ? 4 : level >= 3 ? 3 : 2, null, 'long']);
  if (name === 'Bardo') list.push(['Inspiración Bárdica', 2, null, level >= 5 ? 'short' : 'long']);
  if (name === 'Brujo' && level >= 2) list.push(['Astucia mágica', 1, null, 'long']);
  if (name === 'Clérigo' && level >= 2) list.push(['Canalizar Divinidad', level >= 6 ? 3 : 2, null, 'long']);
  if (name === 'Druida' && level >= 2) list.push(['Forma salvaje', level >= 6 ? 3 : 2, null, 'long']);
  if (name === 'Explorador') list.push(['Marca del cazador', 2 + Math.floor((level - 1) / 4), null, 'long']);
  if (name === 'Guerrero') {
    list.push(['Segundo aliento', level >= 10 ? 4 : level >= 4 ? 3 : 2, null, 'long']);
    if (level >= 2) list.push(['Acción Súbita', 1, null, 'short']);
    if (level >= 9) list.push(['Indomable', 1, null, 'long']);
  }
  if (name === 'Hechicero') {
    list.push(['Hechicería innata', 2, null, 'long']);
    if (level >= 2) list.push(['Puntos de Hechicería', level, null, 'long']);
    if (level >= 5) list.push(['Restauración mágica', 1, null, 'long']);
  }
  if (name === 'Mago') list.push(['Recuperación arcana', 1, null, 'long']);
  if (name === 'Monje' && level >= 2) list.push(['Puntos de concentración', level, null, 'short']);
  if (name === 'Paladín') {
    list.push(['Imposición de Manos (PG)', level * 5, null, 'long']);
    if (level >= 3) list.push(['Canalizar Divinidad (Paladín)', 2, null, 'long']);
  }
  return list;
};

const subclassResources = (sub, level) => {
  const list = [];
  const add = (name, max, die, resetOn) => list.push([name, max, die, resetOn]);
  if (sub === 'Senda del Fanático' && level >= 3) add('Guerrero de los dioses', level >= 6 ? 5 : 4, 12, 'long');
  if (sub === 'El Celestial' && level >= 3) add('Luz curativa', level + 1, 6, 'long');
  if (sub === 'El Archifey' && level >= 3) add('Pasos feéricos', 2, null, 'long');
  if (sub === 'El Infernal' && level >= 6) add('Suerte del Oscuro', 2, null, 'long');
  if (sub === 'Dominio de la Luz' && level >= 3) add('Destello protector', 2, null, level >= 6 ? 'short' : 'long');
  if (sub === 'Dominio de la Guerra' && level >= 3) add('Sacerdote de guerra', 2, null, 'short');
  if (sub === 'Maestro de Batalla' && level >= 3) add('Dados de superioridad', level >= 7 ? 5 : 4, level >= 10 ? 10 : 8, 'short');
  if (sub === 'Acechador de las Sombras' && level >= 3) add('Golpe aterrador', 2, null, 'long');
  if (sub === 'Hechicería Mecánica' && level >= 3) add('Restaurar el equilibrio', 2, null, 'long');
  if (sub === 'Camino de la Mano Abierta' && level >= 6) add('Plenitud corporal', 2, null, 'long');
  if (sub === 'Escuela de Ilusión' && level >= 10) add('Yo ilusorio', 1, null, 'short');
  if (sub === 'Cuchillo del Alma' && level >= 3) {
    add('Susurros psíquicos gratuitos', 1, null, 'long');
    add('Dados de energía psiónica (Pícaro)', level >= 9 ? 8 : level >= 5 ? 6 : 4, level >= 5 ? 8 : 6, 'long');
  }
  if (sub === 'Guerrero Psiónico' && level >= 3) {
    add('Dados de energía psiónica (Guerrero)', level >= 9 ? 8 : level >= 5 ? 6 : 4, level >= 5 ? 8 : 6, 'long');
  }
  return list;
};

const expectedResources = (name, sub, level) => [...baseResources(name, level), ...subclassResources(sub, level)]
  .map(([n, max, die, resetOn]) => ({ name: n, max, die, resetOn }))
  .sort((a, b) => a.name.localeCompare(b.name));

const buildChar = (name, sub, level) => ({
  id: 'scenario', name: 'Prueba', race: 'Humano', level,
  classLine: level >= 3 ? name + ' (' + sub + ') ' + level : name + ' ' + level,
  stats: { ...stats14 }, hp: { current: 10, max: 10, temp: 0 },
  hitDice: level + 'd' + CLASS_DIE[name], slots: {}, attacks: [], ac: 12,
  resources: [], traits: [], milestones: 1,
  levelHistory: level >= 3 ? [name + ' 3 · ' + sub] : [],
});

const actionOf = (kit, title) => kit.actions.find(a => a.title === title);

const scenarios = Object.entries(SUBCLASSES).flatMap(([name, subs]) =>
  subs.flatMap(sub => Array.from({ length: 10 }, (_, i) => [name, sub, i + 1])));

describe('Progresión 2024 nivel 1–10 · 48 subclases × 10 niveles (480 escenarios)', () => {
  it('cubre las 12 clases y las 48 subclases', () => {
    expect(scenarios).toHaveLength(480);
    expect(CLASSES).toHaveLength(12);
    expect(Object.values(SUBCLASSES).flat()).toHaveLength(48);
  });

  it.each(scenarios)('%s · %s · nivel %i', (name, sub, level) => {
    const c = buildChar(name, sub, level);
    expect(classInfo(c).valid).toBe(true);
    expect(profBonus(level)).toBe(expectedPb(level));

    // Niveles 1–2: la subclase todavía no existe ni puede elegirse.
    if (level < 3) {
      expect(subclassKits(c)).toEqual([]);
      expect(subclassChoices(c)).toEqual([]);
      expect(grantedSpells(c).size).toBe(0);
    } else {
      const kits = subclassKits(c);
      expect(kits).toHaveLength(1);
      expect(kits[0].sub).toBe(sub);
      expect(subclassChoices(c)).toEqual([]);
      for (const id of grantedSpells(c)) {
        expect(SPELLS.some(spell => spell.id === id)).toBe(true);
      }
      const prepared = preparedIdsFor(c);
      for (const id of grantedSpells(c)) expect(prepared).toContain(id);
    }

    // Recursos de clase y subclase: nombre, máximo, dado y descanso.
    const actual = resourceOptions(c).available
      .map(r => ({ name: r.name, max: r.max, die: r.die ?? null, resetOn: r.resetOn }))
      .sort((a, b) => a.name.localeCompare(b.name));
    expect(actual).toEqual(expectedResources(name, sub, level));

    // Dados y parámetros mecánicos propios de cada subclase.
    if (level >= 3) {
      const kit = subclassKits(c)[0];
      const check = (title, fn) => {
        const action = actionOf(kit, title);
        expect(action, title).toBeTruthy();
        fn(action);
      };
      if (sub === 'Senda del Berserker') {
        check('Frenesí', a => {
          expect(a.dice).toEqual(Array(level >= 9 ? 3 : 2).fill(6));
          expect(a.needsRage).toBe(true);
          expect(a.bonus).toBe(0);
        });
      }
      if (sub === 'Senda del Árbol del Mundo') {
        check('Vitalidad del árbol', a => {
          expect(a.effect).toBe('temp');
          expect(a.bonus).toBe(level);
          expect(a.minutes).toBe(1);
        });
        check('Fuerza vital', a => {
          expect(a.dice).toEqual([6]);
          expect(a.bonus).toBe(level >= 9 ? 3 : 2);
          expect(a.needsRage).toBe(true);
        });
      }
      if (sub === 'Senda del Fanático') {
        check('Furia divina', a => {
          expect(a.dice).toEqual([6]);
          expect(a.bonus).toBe(Math.floor(level / 2));
        });
        check('Guerrero de los dioses', a => {
          expect(a.dice).toEqual([12]);
          expect(a.variable).toBe(Math.min(7, level >= 6 ? 5 : 4));
        });
      }
      if (sub === 'Errante Feérico') {
        check('Golpes temibles', a => {
          expect(a.dice).toEqual([4]);
          expect(a.oncePerTarget).toBe(true);
        });
      }
      if (sub === 'Acechador de las Sombras') {
        check('Golpe aterrador', a => {
          expect(a.dice).toEqual([6, 6]);
          expect(a.balance.max).toBe(2);
        });
      }
      if (sub === 'Maestro de Batalla') {
        check('Maniobra de daño', a => {
          expect(a.dice).toEqual([level >= 10 ? 10 : 8]);
          expect(a.pool).toBe('Dados de superioridad');
        });
      }
      if (sub === 'Camino de la Misericordia') {
        check('Mano sanadora', a => expect(a.dice).toEqual([level >= 5 ? 8 : 6]));
        check('Mano dañina', a => expect(a.dice).toEqual([level >= 5 ? 8 : 6]));
      }
      if (sub === 'Camino de los Elementos' && level >= 6) {
        check('Estallido elemental', a => expect(a.dice).toEqual(Array(3).fill(8)));
      }
      if (sub === 'Colegio de la Danza') {
        check('Golpe de danza', a => expect(a.dice).toEqual([level >= 10 ? 10 : level >= 5 ? 8 : 6]));
      }
      if (sub === 'Dominio de la Luz') {
        check('Resplandor del alba', a => {
          expect(a.dice).toEqual([10, 10]);
          expect(a.bonus).toBe(level);
        });
      }
      if (sub === 'Dominio de la Vida') {
        check('Preservar la vida', a => {
          expect(a.bonus).toBe(level * 5);
          expect(a.pool).toBe('Canalizar Divinidad');
        });
      }
      if (sub === 'Juramento de Devoción') {
        check('Arma sagrada', a => expect(a.minutes).toBe(10));
      }
      if (sub === 'Linaje Dracónido') {
        expect(kit.passive.join(' ')).toContain('+' + level + ' PG');
      }
      if (sub === 'Guerrero Psiónico') {
        check('Golpe psiónico', a => {
          expect(a.dice).toEqual([level >= 5 ? 8 : 6]);
          expect(a.separate).toBe(true);
          expect(a.balance.max).toBe(level >= 9 ? 8 : level >= 5 ? 6 : 4);
        });
      }
      if (sub === 'Cuchillo del Alma') {
        check('Hoja psíquica', a => expect(a.dice).toEqual([6]));
        check('Hoja secundaria', a => expect(a.dice).toEqual([4]));
      }
      // Las acciones de furia deben quedar bloqueadas si la ficha no está en furia.
      for (const action of kit.actions.filter(a => a.needsRage)) {
        expect(isRaging(c)).toBe(false);
        expect(actionPlan(c, action).error).toMatch(/furia/i);
        const raging = { ...c, conditions: ['Furia'] };
        expect(actionPlan(raging, actionOf(subclassKits(raging)[0], action.title)).error).toBeUndefined();
      }
    }

    // Transición nivel anterior → nivel actual: PG, dado de golpe, competencia y subclase.
    if (level >= 2) {
      const beforeLevel = level - 1;
      const before = buildChar(name, sub, beforeLevel);
      const form = {
        ...levelForm(before, name),
        subclass: level === 3 ? sub : '',
        asiMode: 'none',
        hpMode: 'avg',
      };
      const result = previewLevel(before, withLevelChoices(before, form, true), true);
      expect(result.error).toBe('');
      const die = CLASS_DIE[name];
      const draconic = name === 'Hechicero' && sub === 'Linaje Dracónido' && level >= 3
        ? (level === 3 ? 3 : 1) : 0;
      const gain = Math.floor(die / 2) + 1 + conMod + draconic;
      expect(result.next.level).toBe(level);
      expect(result.next.hitDice).toBe(level + 'd' + die);
      expect(result.gain).toBe(gain);
      expect(result.next.hp.max).toBe(before.hp.max + gain);
      expect(result.next.hp.current).toBe(before.hp.current + gain);
      expect(result.next.classLine).toContain(level >= 3 ? '(' + sub + ') ' + level : name + ' ' + level);
      expect(result.asi).toBe(asiLevels(name).includes(level));
      // El avance no crea contadores de recursos por sí solo ni gasta los existentes.
      expect(result.next.resources).toEqual([]);
    }
  });
});
