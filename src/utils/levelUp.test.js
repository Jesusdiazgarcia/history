import { describe, expect, it } from 'vitest';
import { CLASSES, DEFAULT_CHARACTERS, SUBCLASSES } from '../data/dndData';
import { levelChoices, levelForm, previewLevel } from './levelUp';
import { buildProgressionTree } from './progressionTree';
import { getSpellAccess } from './spellcasting';
import { withLevelChoices } from './levelChoiceTestHelper';

const hero = {
  id: 'test', level: 3, classLine: 'Humana · Guerrero 3', exp: 2700,
  hp: { current: 21, max: 28, temp: 2 }, hitDice: '3d10', hitDiceSpentByType: { 10: 2 },
  stats: { fue: 11, des: 14, con: 15, int: 14, sab: 12, car: 16 },
};
const plan = (c, name, changes = {}, milestones = false) =>
  previewLevel(c, withLevelChoices(c, { ...levelForm(c, name), ...changes }, milestones), milestones);

describe('Asistente de nivel', () => {
  it('ofrece una vez cada clase y comprueba las actuales y la nueva solo al añadir otra', () => {
    const choices = levelChoices(hero);
    expect(choices[0]).toMatchObject({ name: 'Guerrero', level: 3 });
    expect(new Set(choices.map(c => c.name)).size).toBe(CLASSES.length);
    expect(choices).toHaveLength(CLASSES.length);
    expect(plan(hero, 'Mago').next).toBeTruthy(); // Destreza basta para guerrero.
    for (const name of ['Paladín', 'Monje', 'Explorador']) expect(plan(hero, name).next).toBeNull();
    const multi = { ...hero, classLine: 'Guerrero 1 / Mago 2', stats: { ...hero.stats, int: 12 } };
    expect(plan(multi, 'Bardo').choice.requirements.find(r => !r.met).text).toContain('Mago');
    expect(plan(multi, 'Guerrero').next.level).toBe(4);
  });

  it('cuenta los PG de Constitución por nivel total y mantiene el daño y los dados usados', () => {
    const result = plan(hero, 'Guerrero', { asiMode: '+1+1', attr1: 'con', attr2: 'des' });
    expect(result.conBonus).toBe(4);
    expect(result.gain).toBe(12);
    expect(result.next).toMatchObject({ level: 4, hp: { current: 33, max: 40, temp: 2 },
      hitDice: '4d10', hitDiceSpentByType: { 10: 2 }, exp: 2700, stats: { con: 16, des: 15 } });
    expect(hero.hp.max).toBe(28);
    expect(result.after).toBe(result.next);
  });

  it('impide perder puntos, repetir una dote o usar un dado de otra clase', () => {
    const c = { ...hero, stats: { ...hero.stats, con: 19 }, traits: [{ name: 'Dote: Duro (Tough)' }] };
    for (const invalid of [{}, { asiMode: '+2', attr1: 'con' },
      { asiMode: '+1+1', attr1: 'con', attr2: 'con' }, { asiMode: 'feat', featId: 'duro' }]) {
      expect(plan(c, 'Guerrero', invalid).next).toBeFalsy();
    }
    expect(plan(c, 'Mago', { hpMode: 'roll', rolledDie: 10 }).next).toBeFalsy();
    expect(plan(c, 'Mago', { hpMode: 'roll', rolledDie: 3 }).gain).toBe(9);
  });

  it('muestra dotes por entrenamiento de armadura y permite repetir Habilidoso con sus elecciones', () => {
    const baseAtAsi = (classLine, extra = {}) => ({
      ...hero, level: 3, classLine, exp: 2700, ...extra,
    });
    const available = (char, className = 'Guerrero') => plan(char, className).feats.map(feat => feat.id);

    const fighter = available(baseAtAsi('Guerrero 3'));
    expect(fighter).toEqual(expect.arrayContaining([
      'maestro-armadura-pesada', 'maestro-armadura-media', 'moderadamente-acorazado',
    ]));
    const wizard = available(baseAtAsi('Mago 3'), 'Mago');
    for (const feat of ['maestro-armadura-pesada', 'maestro-armadura-media', 'moderadamente-acorazado']) {
      expect(wizard).not.toContain(feat);
    }
    const multiclass = available(baseAtAsi('Mago 1 / Guerrero 2'));
    expect(multiclass).not.toContain('maestro-armadura-pesada');
    expect(multiclass).toContain('maestro-armadura-media');

    const alreadySkilled = baseAtAsi('Guerrero 3', {
      traits: [{ name: 'Dote: Habilidoso' }],
    });
    expect(available(alreadySkilled)).toContain('diestro');
    expect(available(alreadySkilled)).not.toContain('habilidoso-general');
    const repeated = plan(alreadySkilled, 'Guerrero', {
      asiMode: 'feat', featId: 'diestro',
      featSkills: ['acrobacias', 'historia'],
      featTools: ['Herramientas de alquimista'],
    });
    expect(repeated.next?.stats).toEqual(alreadySkilled.stats);
    expect(repeated.next?.skills).toMatchObject({ acrobacias: 1, historia: 1 });
    expect(repeated.next?.toolProficiencies).toContain('Herramientas de alquimista');
    expect(repeated.next?.traits.at(-1)).toMatchObject({ featId: 'diestro', name: 'Dote: Habilidoso' });
    expect(repeated.next?.traits.filter(trait => trait.name === 'Dote: Habilidoso')).toHaveLength(2);
  });

  it('añade un lanzador con dado y atributo propios sin regalar mejoras del nivel total', () => {
    const result = plan(hero, 'Mago', { asiMode: '+2', attr1: 'con' });
    expect(result.next).toMatchObject({ level: 4, classLine: 'Humana · Guerrero 3 / Mago 1', hitDice: '3d10 + 1d6', casting: 'int',
      stats: hero.stats, slots: { 1: [true, true] } });
    expect(result.promotion).toMatchObject({ className: 'Mago', classLevel: 1, die: 6 });
    expect(result.next.levelHistory[0]).toContain('Mago 1');
    expect(result.next.levelHistory[0]).toContain('Recuperación arcana');
    expect(previewLevel(result.next, levelForm(hero, 'Mago')).next).toBeFalsy();
  });

  it('la clase secundaria gana su subclase y luego su mejora, sin recuperar magia gastada', () => {
    const c = { ...hero, classLine: 'Mago 1 / Guerrero 2', hitDice: '1d6 + 2d10', slots: { 1: [false, true] } };
    expect(plan(c, 'Guerrero').next).toBeFalsy();
    const result = plan(c, 'Guerrero', { subclass: 'Caballero Arcano' });
    expect(result.next.classLine).toBe('Mago 1 / Guerrero (Caballero Arcano) 3');
    expect(result.next.slots[1]).toEqual([false, true, true]);
    expect(result.next.hitDice).toBe('1d6 + 3d10');
    expect(result.promotion.abilities.flat().join(' ')).toContain('Vincula un arma');
    const next = plan({ ...result.next, exp: 6500 }, 'Guerrero', { asiMode: '+2', attr1: 'con' });
    expect(next.asi).toBe(true);
    expect(next.conBonus).toBe(5);
    expect(next.next.level).toBe(5);
  });

  it('conserva subclases antiguas y magia de pacto usada al gastar un hito', () => {
    const c = { ...DEFAULT_CHARACTERS[0], milestones: 1, pactSlots: [false, true] };
    const result = plan(c, 'Brujo', {}, true);
    expect(result.next.classLine).toContain('Brujo (Filo Maldito) 3');
    expect(result.next.pactSlots).toEqual([false, true]);
    expect(result.next.milestones).toBe(0);
    expect(plan(result.next, 'Brujo', {}, true).next).toBeFalsy();
  });

  it('no promete ataque extra si otra clase ya lo concede', () => {
    const c = { ...hero, classLine: 'Guerrero 4 / Bárbaro 5', level: 9, exp: 64000 };
    expect(buildProgressionTree(c).next.map(n => n.title)).not.toContain('Ataque extra');
    expect(plan(c, 'Guerrero').promotion.abilities.flat()).not.toContain('Ataque extra');
  });

  it('normaliza clases antiguas para el grimorio y bloquea fichas ambiguas o sin progreso', () => {
    const c = { ...hero, classLine: 'Elfa · Pícara (Bribón Arcano) 3' };
    const next = plan(c, 'Pícaro', { asiMode: 'none' }).next;
    expect(next.classLine).toBe('Elfa · Pícara (Bribón Arcano) 4');
    expect(getSpellAccess(next).classLimits.get('Mago')).toBe(1);
    for (const bad of [{ exp: 0 }, { classLine: 'Mago 2' }, { classLine: 'Mago 1 / Mago 2' },
      { level: 20, classLine: 'Mago 20', exp: 400000 }]) {
      expect(plan({ ...hero, ...bad }, 'Mago').next).toBeFalsy();
    }
  });

  it('recorre las doce clases hasta nivel 20, con sus dados, hitos y desbloqueos', () => {
    for (const { name, die } of CLASSES) {
      let c = { ...hero, level: 1, classLine: name + ' 1', hitDice: '1d' + die, milestones: 19 };
      for (let i = 2; i <= 20; i++) {
        const result = plan(c, name, { subclass: SUBCLASSES[name][0], asiMode: 'none' }, true);
        expect(result.error, name + ' ' + i).toBe('');
        c = result.next;
        expect(c.level).toBe(i);
        expect(c.hitDice).toBe(i + 'd' + die);
        expect(c.levelHistory.at(-1)).toContain(name + ' ' + i);
        expect(c.milestones).toBe(20 - i);
      }
    }
  });
});
