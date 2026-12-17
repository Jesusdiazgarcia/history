import { describe, expect, it } from 'vitest';
import { combatPhase, recentReward } from './combatNavigation';

describe('navegación por fase', () => {
  const hero = { kind: 'hero', id: 'hero' };
  const foe = { kind: 'npc', id: 'ogre', hp: 5 };
  it('distingue preparación, iniciativa y turnos', () => {
    expect(combatPhase({ entries: [hero] })).toBe('prepare');
    expect(combatPhase({ entries: [hero, foe] })).toBe('initiative');
    expect(combatPhase({ entries: [hero, foe], activeId: hero.id })).toBe('turn');
  });
  it('destaca finalizar incluso con una guarida y un compañero vivos', () => {
    const helpers = [{ ...foe, name: 'Acción de Guarida' }, { ...foe, companionOf: 'hero' }];
    expect(combatPhase({ entries: helpers })).toBe('prepare');
    expect(combatPhase({ entries: [...helpers, { ...foe, hp: 0 }], activeId: 'hero' })).toBe('finish');
    expect(combatPhase({ entries: [foe, { ...foe, hp: 0 }], activeId: 'hero' })).toBe('turn');
  });
  it('solo avisa al destinatario de premios recientes', () => {
    const now = Date.parse('2026-12-16T00:00:00Z');
    const result = { createdAt: new Date(now).toISOString(), rows: [{ id: 'a', po: 2 }, { id: 'b', xp: 0 }] };
    expect(recentReward([result], 'a', now)).toBe(result);
    expect(recentReward([result], 'b', now)).toBeNull();
    expect(recentReward([result], 'c', now)).toBeNull();
    expect(recentReward([result], 'a', now + 86400000)).toBeNull();
  });
});
