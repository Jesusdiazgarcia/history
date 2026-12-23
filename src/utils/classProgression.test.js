import { describe, expect, it } from 'vitest';
import { CLASSES, SUBCLASSES } from '../data/dndData';
import { subclassIntro } from '../data/classAdvances';
import { auditBuilderState } from './builderGuidance';
import { buildProgressionTree } from './progressionTree';
import { applyRest, computeArmorAc } from './character';
import { chooseSubclass, levelForm, previewLevel, subclassChoices } from './levelUp';
import { addResource, resourceOptions } from './classResources';
import { withLevelChoices } from './levelChoiceTestHelper';

const hero = {
  id: 'sorc', classLine: 'Humana · Hechicero 2', level: 2, exp: 900, hitDice: '2d6',
  stats: { fue: 14, des: 14, con: 14, int: 12, sab: 13, car: 16 }, ac: 12,
  hp: { current: 9, max: 14, temp: 1 }, slots: { 1: [false, true, true] },
};

describe('Progresión por clase', () => {
  it.each(CLASSES)('$name ofrece cuatro subclases con descripción y respeta su elección hasta el nivel 20', cls => {
    const { name, die, skillCount = 2 } = cls;
    const options = SUBCLASSES[name];
    expect(new Set(options).size).toBe(4);
    const builder = { cls, level: 3, skillLimit: skillCount, pickedSkills: cls.skills.slice(0, skillCount) };
    expect(auditBuilderState(builder).canSave).toBe(false);
    for (const subclass of options) {
      expect(subclassIntro[subclass]?.length).toBeGreaterThan(15);
      expect(auditBuilderState({ ...builder, subclass }).canSave).toBe(true);
      let c = { ...hero, classLine: name + ' 2', hitDice: '2d' + die, milestones: 18 };
      for (let level = 3; level <= 20; level++) {
        const form = { ...levelForm(c), subclass: level === 3 ? subclass : '', asiMode: 'none' };
        const result = previewLevel(c, withLevelChoices(c, form, true), true);
        expect(result.error, subclass + ' ' + level).toBe('');
        c = result.next;
        expect(c.classLine).toBe(name + ' (' + subclass + ') ' + level);
        expect(subclassChoices(c)).toHaveLength(0);
        expect(c.milestones).toBe(20 - level);
      }
    }
    const late = { ...hero, level: 20, classLine: name + ' 20' };
    const counters = resourceOptions(late).available;
    expect(counters.length).toBeGreaterThan(0);
    expect(counters.every(r => r.owner === name)).toBe(true);
  });

  it('mantiene las especializaciones anteriores al catálogo de 2024 al subir de nivel', () => {
    for (const line of ['Bárbaro (Senda del Guerrero Totémico)', 'Clérigo (Dominio de la Tempestad)', 'Brujo (El Filo Maldito)']) {
      const c = { ...hero, classLine: line + ' 3', level: 3, exp: 2700 };
      expect(previewLevel(c, withLevelChoices(c, { ...levelForm(c), asiMode: 'none' })).next.classLine).toBe(line + ' 4');
    }
  });

  it.each([
    ['Druida', 'Forma salvaje', 2, 2, 6, 3],
    ['Explorador', 'Marca del cazador', 1, 2, 17, 6],
    ['Mago', 'Recuperación arcana', 1, 1, 20, 1],
    ['Brujo', 'Astucia mágica', 2, 1, 20, 1],
    ['Guerrero', 'Segundo aliento', 1, 2, 10, 4],
    ['Pícaro', 'Golpe de suerte', 20, 1, 20, 1],
  ])('%s desbloquea %s en su nivel de clase', (name, resource, start, min, end, max) => {
    const get = level => resourceOptions({ ...hero, classLine: name + ' ' + level, level })
      .available.find(p => p.name === resource);
    if (start > 1) expect(get(start - 1)).toBeUndefined();
    expect(get(start)?.max).toBe(min);
    expect(get(end)?.max).toBe(max);
  });

  it('separa los dados psiónicos de cada clase y oculta los de otras subclases', () => {
    const c = { ...hero, level: 12, classLine: 'Pícaro (Cuchillo del Alma) 3 / Guerrero (Guerrero Psiónico) 9' };
    const dice = char => resourceOptions(char).available.filter(p => p.name.includes('psiónica'));
    expect(dice(c).map(p => p.max)).toEqual([4, 8]);
    expect(dice({ ...c, classLine: 'Pícaro (Ladrón) 3 / Guerrero (Campeón) 9' })).toEqual([]);
  });

  it('recupera una subclase pendiente sin consumir hitos, PX ni espacios y sin permitir repetir', () => {
    const c = { ...hero, level: 4, classLine: 'Humana · Hechicera 3 / Paladín 1', milestones: 2 };
    expect(chooseSubclass(c, 'Paladín', 'Juramento de Devoción')).toBe(c);
    expect(chooseSubclass(c, 'Hechicero', 'Campeón')).toBe(c);
    const next = chooseSubclass(c, 'Hechicero', 'Magia Salvaje');
    expect(next).toMatchObject({ classLine: 'Humana · Hechicera (Magia Salvaje) 3 / Paladín 1',
      level: 4, exp: 900, milestones: 2, hp: c.hp, slots: c.slots });
    expect(chooseSubclass(next, 'Hechicero', 'Linaje Dracónido')).toBe(next);
    expect(subclassChoices(next)).toHaveLength(0);
  });

  it('permite rectificar la antigua primera opción, respetando subclases confirmadas o personalizadas', () => {
    const old = { ...hero, level: 3, classLine: 'Hechicero (Linaje Dracónido) 3' };
    expect(chooseSubclass(old, 'Hechicero', 'Linaje Dracónido').hp).toEqual(old.hp);
    const corrected = chooseSubclass(old, 'Hechicero', 'Linaje Dracónido', true);
    expect(corrected.hp.max).toBe(old.hp.max + 3);
    expect(chooseSubclass(corrected, 'Hechicero', 'Linaje Dracónido', true)).toBe(corrected);
    expect(chooseSubclass(old, 'Hechicero', 'Magia Salvaje').classLine).toBe('Hechicero (Magia Salvaje) 3');
    const current = previewLevel(hero, withLevelChoices(hero, { ...levelForm(hero), subclass: 'Linaje Dracónido' })).next;
    expect(subclassChoices(current)).toHaveLength(0);
    expect(subclassChoices({ ...old, classLine: 'Hechicero (Origen casero) 3' })).toHaveLength(0);
    const warrior = { ...old, classLine: 'Guerrero 3', slots: {}, casting: null };
    expect(chooseSubclass(warrior, 'Guerrero', 'Caballero Arcano')).toMatchObject({
      slots: { 1: [true, true] }, casting: 'int',
    });
  });

  it('filtra los recursos, evita duplicados y escala los máximos conservando lo gastado', () => {
    const points = 'Puntos de Hechicería';
    const hands = 'Imposición de Manos (PG)';
    const start = { ...hero, level: 1, classLine: 'Hechicero 1' };
    expect(resourceOptions(start).available.map(p => p.name)).toEqual(['Hechicería innata']);
    expect(addResource(start, hands)).toBe(start);
    expect(addResource(start, points)).toBe(start);
    const tracked = addResource(hero, points);
    expect(addResource(tracked, points)).toBe(tracked);
    const multi = addResource({ ...tracked, classLine: 'Hechicero 2 / Paladín 1', level: 3, exp: 2700 }, hands);
    multi.resources[0].current = 1;
    const { next } = previewLevel(multi, withLevelChoices(multi, { ...levelForm(multi), subclass: 'Magia Salvaje' }));
    expect(next.resources).toMatchObject([{ max: 3, current: 2 }, { max: 5, current: 5 }]);
    expect(multi.resources[0].current).toBe(1);
    const manual = { name: 'Reserva casera', max: 3, current: 1 };
    const legacy = { ...hero, resources: [...multi.resources, manual] };
    expect(resourceOptions(legacy).unrelated).toEqual([multi.resources[1]]);
    expect(previewLevel(legacy, withLevelChoices(legacy, { ...levelForm(legacy), subclass: 'Magia Salvaje' })).next.resources.slice(1))
      .toEqual([multi.resources[1], manual]);
  });

  it('respeta las recuperaciones parciales y el nivel de cada clase al descansar', () => {
    const c = { ...hero, level: 8, classLine: 'Clérigo 3 / Bardo 5' };
    const tracked = addResource(addResource(c, 'Canalizar Divinidad'), 'Inspiración Bárdica');
    tracked.resources.forEach(r => { r.current = 0; });
    expect(applyRest(tracked, 'short').resources).toMatchObject([{ current: 1, max: 2 }, { current: 3, max: 3 }]);
    expect(applyRest(tracked, 'long').resources).toMatchObject([{ current: 2 }, { current: 3 }]);
  });

  it('exige elección explícita en la Forja y rechaza borradores de otra clase', () => {
    expect(SUBCLASSES.Hechicero).toHaveLength(4);
    const audit = subclass => auditBuilderState({ cls: { name: 'Hechicero' }, level: 3, subclass,
      pickedSkills: ['engaño', 'perspicacia'], remaining: 0 });
    expect(audit('').canSave).toBe(false);
    expect(audit('Campeón').canSave).toBe(false);
    expect(audit('Magia Salvaje').canSave).toBe(true);
    for (const pickedSkills of [['engaño', 'engaño'], ['atletismo', 'engaño']]) {
      const cls = { name: 'Hechicero', skills: ['engaño', 'perspicacia'] };
      expect(auditBuilderState({ cls, pickedSkills }).canSave).toBe(false);
    }
  });

  it('el árbol distingue una subclase pendiente de una desbloqueada', () => {
    const tree = buildProgressionTree({ ...hero, level: 3, classLine: 'Hechicero 3' });
    expect(tree.branches[0].nodes.find(n => n.title === 'Subclase de Hechicero').pending).toBe(true);
    expect(tree.pendingCount).toBe(1);
    const max = buildProgressionTree({ classLine: 'Hechicero 10 / Guerrero 10', level: 20 });
    expect(max.pendingCount).toBe(2);
    expect(max.next).toEqual([]);
    const chosen = buildProgressionTree({ classLine: 'Hechicero (Magia Salvaje) 3', level: 3 });
    expect(chosen.pendingCount).toBe(0);
    expect(chosen.unlocked - chosen.pendingCount).toBe(tree.unlocked - tree.pendingCount + 1);
  });

  it('en las doce clases el nivel 3 exige una opción válida y la escribe una sola vez', () => {
    for (const [name, options] of Object.entries(SUBCLASSES)) {
      const c = { ...hero, classLine: name + ' 2' };
      const form = levelForm(c);
      expect(previewLevel(c, form).next).toBeNull();
      expect(previewLevel(c, { ...form, subclass: 'Falsa' }).next).toBeNull();
      for (const subclass of options) {
        const confirmed = withLevelChoices(c, { ...form, subclass });
        const { next } = previewLevel(c, confirmed);
        expect(next.classLine).toBe(name + ' (' + subclass + ') 3');
        expect(previewLevel(next, confirmed).next).toBeFalsy();
      }
    }
  });

  it('aplica la resistencia dracónica al elegirla y al subir Hechicero, sin duplicarla con otra clase', () => {
    const { next } = previewLevel(hero, withLevelChoices(hero, { ...levelForm(hero), subclass: 'Linaje Dracónido' }));
    expect(next.hp).toEqual({ current: 18, max: 23, temp: 1 });
    expect(next.ac).toBe(15);
    expect(previewLevel({ ...hero, ac: 19 }, withLevelChoices({ ...hero, ac: 19 }, { ...levelForm(hero), subclass: 'Linaje Dracónido' })).next.ac).toBe(19);
    const armored = { ...next, inventory: [{ name: 'Armadura de cuero', equipped: true, slot: 'body' }] };
    expect(computeArmorAc(armored)).toBe(13);
    expect(computeArmorAc(next)).toBe(15);
    const lvl3 = { ...next, exp: 2700 };
    expect(previewLevel(lvl3, withLevelChoices(lvl3, { ...levelForm(lvl3), asiMode: 'none' })).gain).toBe(7);
    expect(previewLevel(lvl3, withLevelChoices(lvl3, levelForm(lvl3, 'Paladín'))).gain).toBe(8);
    expect(hero.hp.max).toBe(14);
  });
});
