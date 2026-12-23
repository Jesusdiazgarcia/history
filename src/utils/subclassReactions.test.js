import { describe, expect, it } from 'vitest';
import { actionPlan, resolveSubclassAction, subclassKits } from './subclassActions';
import { attackStillHits, modifierOptionsFor } from './subclassReactions';

const hero = (classLine, level = 6, extra = {}) => ({
  id: 'a', name: 'A', level, classLine,
  stats: { fue: 12, des: 14, con: 12, int: 16, sab: 14, car: 16 },
  hp: { current: 30, max: 30, temp: 0 }, resources: [], traits: [], attacks: [], ...extra,
});
const actionOf = (character, title) => subclassKits(character).flatMap(k => k.actions).find(a => a.title === title);
const titles = (character, context) => modifierOptionsFor(character, context).map(option => option.action.title);
const apply = (character, title, input = {}) => {
  const action = actionOf(character, title);
  const plan = actionPlan(character, action, input);
  return resolveSubclassAction([character], character.id, {
    id: input.id || 'op', key: action?.key,
    rolls: input.rolls || plan.dice.map(() => 1), ...input,
  }, []);
};

describe('Reacciones y modificadores de subclase', () => {
  it('ofrece cada modificador solo en su evento y respeta si la tirada es propia o ajena', () => {
    const bard = hero('Bardo (Colegio del Conocimiento)', 6);
    expect(titles(bard, { kind: 'attack', self: false, succeeded: true })).toContain('Palabras cortantes');
    expect(titles(bard, { kind: 'attack', self: true, succeeded: true })).not.toContain('Palabras cortantes');
    expect(titles(bard, { kind: 'damage', self: false, incomingAttack: true })).toContain('Palabras cortantes');
    expect(titles(bard, { kind: 'damage', self: true, incomingAttack: true })).toContain('Palabras cortantes');

    const cleric = hero('Clérigo (Dominio de la Guerra)', 6);
    const own = modifierOptionsFor(cleric, { kind: 'attack', self: true, missed: true });
    expect(own.map(o => o.action.title)).toContain('Golpe guiado');
    expect(own.find(o => o.action.title === 'Golpe guiado').needsReaction).toBe(false);
    const ally = modifierOptionsFor(cleric, { kind: 'attack', self: false, missed: true });
    expect(ally.find(o => o.action.title === 'Golpe guiado').needsReaction).toBe(true);
    expect(titles(cleric, { kind: 'attack', self: true, missed: false })).not.toContain('Golpe guiado');

    const fighter = hero('Guerrero (Maestro de Batalla)', 6);
    expect(titles(fighter, { kind: 'attack', self: true, missed: true })).toContain('Ataque de precisión');
    expect(titles(fighter, { kind: 'attack', self: false, missed: true })).not.toContain('Ataque de precisión');

    const wild = hero('Hechicero (Magia Salvaje)', 6);
    const wildOpts = modifierOptionsFor(wild, { kind: 'ability', self: false, succeeded: true });
    expect(wildOpts.find(o => o.action.title === 'Torcer la suerte')?.choices).toEqual(['bonus', 'penalty']);
    expect(titles(wild, { kind: 'ability', self: true, mode: 'normal' })).not.toContain('Torcer la suerte');

    const fiend = hero('Brujo (El Infernal)', 6);
    expect(titles(fiend, { kind: 'ability', self: true })).toContain('Suerte del Oscuro');
    expect(titles(fiend, { kind: 'save', self: true })).toContain('Suerte del Oscuro');
    expect(titles(fiend, { kind: 'attack', self: true })).not.toContain('Suerte del Oscuro');

    const psi = hero('Guerrero (Guerrero Psiónico)', 6);
    expect(titles(psi, { kind: 'damage', self: true, incomingAttack: true })).toContain('Campo protector');
    const clockwork = hero('Hechicero (Hechicería Mecánica)', 6);
    expect(titles(clockwork, { kind: 'damage', self: true })).toContain('Bastión de la ley');
    expect(titles(clockwork, { kind: 'ability', self: true, mode: 'adv', beforeRoll: true })).toContain('Restaurar el equilibrio');
    expect(titles(clockwork, { kind: 'ability', self: true, mode: 'normal', beforeRoll: true })).not.toContain('Restaurar el equilibrio');
    const illusion = hero('Mago (Escuela de Ilusión)', 10);
    expect(titles(illusion, { kind: 'damage', self: true, incomingAttack: true })).toContain('Yo ilusorio');
    expect(titles(illusion, { kind: 'damage', self: false, incomingAttack: true })).not.toContain('Yo ilusorio');
  });

  it('no ofrece un rasgo sin recurso disponible', () => {
    const bard = hero('Bardo (Colegio del Conocimiento)', 6, {
      resources: [{ name: 'Inspiración Bárdica', current: 0, max: 1, resetOn: 'short' }],
    });
    expect(titles(bard, { kind: 'damage', self: false, incomingAttack: true })).not.toContain('Palabras cortantes');
  });

  it('Palabras cortantes resta a la tirada o al daño y gasta una Inspiración Bárdica', () => {
    const bard = hero('Bardo (Colegio del Conocimiento)', 6);
    const roll = apply(bard, 'Palabras cortantes', { rolls: [3], roll: 18 });
    expect(roll.error).toBeUndefined();
    expect(roll.modifier).toMatchObject({ kind: 'roll', before: 18, delta: -3, after: 15 });
    expect(roll.message).toContain('15');
    expect(roll.characters[0].resources.find(r => r.name === 'Inspiración Bárdica').current)
      .toBe(bard.resources.length ? 0 : roll.characters[0].resources[0].max - 1);
    expect(bard.resources).toEqual([]);
    const damage = apply(bard, 'Palabras cortantes', { rolls: [4], damage: 12 });
    expect(damage.modifier).toMatchObject({ kind: 'damage', before: 12, reduction: 4, after: 8 });
  });

  it('Golpe guiado convierte un fallo con +10 y gasta Canalizar Divinidad', () => {
    const cleric = hero('Clérigo (Dominio de la Guerra)', 6);
    const result = apply(cleric, 'Golpe guiado', { roll: 13 });
    expect(result.modifier).toMatchObject({ kind: 'roll', delta: 10, after: 23 });
    expect(result.characters[0].resources.find(r => r.name === 'Canalizar Divinidad').current).toBeLessThan(
      result.characters[0].resources.find(r => r.name === 'Canalizar Divinidad').max);
  });

  it('Ataque de precisión suma el dado de superioridad y Torcer la suerte exige suma o resta', () => {
    const fighter = hero('Guerrero (Maestro de Batalla)', 6);
    const precision = apply(fighter, 'Ataque de precisión', { rolls: [5], roll: 12 });
    expect(precision.modifier).toMatchObject({ kind: 'roll', delta: 5, after: 17 });
    expect(precision.characters[0].resources.find(r => r.name === 'Dados de superioridad').current).toBeTruthy();

    const wild = hero('Hechicero (Magia Salvaje)', 6);
    expect(apply(wild, 'Torcer la suerte', { rolls: [2], roll: 15 }).error).toMatch(/sumas o restas/i);
    expect(apply(wild, 'Torcer la suerte', { rolls: [2], roll: 15, choice: 'penalty' }).modifier)
      .toMatchObject({ after: 13 });
    expect(apply(wild, 'Torcer la suerte', { rolls: [2], roll: 15, choice: 'bonus' }).modifier)
      .toMatchObject({ after: 17 });
  });

  it('Suerte del Oscuro suma 1d10 a una prueba o salvación propia', () => {
    const fiend = hero('Brujo (El Infernal)', 6);
    const result = apply(fiend, 'Suerte del Oscuro', { rolls: [7], roll: 11 });
    expect(result.modifier).toMatchObject({ kind: 'roll', delta: 7, after: 18 });
    expect(result.message).toContain('Tirada 11 → 18');
  });

  it('Campo protector reduce el daño por dado + Inteligencia con un mínimo de 1', () => {
    const psi = hero('Guerrero (Guerrero Psiónico)', 6);
    const result = apply(psi, 'Campo protector', { rolls: [4], damage: 20 });
    expect(result.modifier).toMatchObject({ kind: 'damage', before: 20, reduction: 7, after: 13 });
    const weak = hero('Guerrero (Guerrero Psiónico)', 6, {
      stats: { fue: 12, des: 14, con: 12, int: 1, sab: 14, car: 16 },
    });
    expect(apply(weak, 'Campo protector', { rolls: [1], damage: 20 }).modifier)
      .toMatchObject({ reduction: 1, after: 19 });
  });

  it('Bastión de la ley gasta los puntos elegidos y reduce el daño con sus d8', () => {
    const clockwork = hero('Hechicero (Hechicería Mecánica)', 6);
    const result = apply(clockwork, 'Bastión de la ley', { count: 2, rolls: [4, 3], damage: 12 });
    expect(result.modifier).toMatchObject({ kind: 'damage', reduction: 7, after: 5 });
    const points = result.characters[0].resources.find(r => r.name === 'Puntos de Hechicería');
    expect(points.current).toBe(points.max - 2);
  });

  it('Yo ilusorio anula el impacto y Restaurar el equilibrio anula ventaja o desventaja', () => {
    const illusion = hero('Mago (Escuela de Ilusión)', 10);
    const negated = apply(illusion, 'Yo ilusorio', { damage: 25 });
    expect(negated.modifier).toMatchObject({ kind: 'damage', before: 25, reduction: 25, after: 0, negated: true });
    const clockwork = hero('Hechicero (Hechicería Mecánica)', 6);
    const balanced = apply(clockwork, 'Restaurar el equilibrio', { mode: 'adv' });
    expect(balanced.modifier).toMatchObject({ kind: 'mode', before: 'adv', after: 'normal' });
    expect(balanced.message).toMatch(/Ventaja y desventaja anuladas/);
  });

  it('recalcula si un ataque sigue impactando tras modificar su total', () => {
    expect(attackStillHits(20, 5, 30)).toBe(true);
    expect(attackStillHits(8, 12, 18, true)).toBe(true);
    expect(attackStillHits(1, 40, 10)).toBe(false);
    expect(attackStillHits(12, 18, 17)).toBe(true);
    expect(attackStillHits(12, 16, 17)).toBe(false);
  });
});
