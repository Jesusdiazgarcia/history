import { describe, expect, it, vi } from 'vitest';
import { announceCritical, announceRest, cardClass, gameStage, portraitClass } from './gameArt';
import { bossTitle } from './combatNavigation';
import { CLASSES } from '../data/dndData';

describe('presentación de la aventura', () => {
  it('reconoce las clases con arte y la primera clase de una ficha multiclase', () => {
    for (const c of CLASSES) {
      expect(portraitClass({ classLine: 'Humano · ' + c.name + ' 3' })).toBe(c.name);
      expect(c.art).toBeTruthy();
    }
    expect(portraitClass({ shortClass: 'Semielfo · Paladín 5 / Brujo 2' })).toBe('Paladín');
    expect(portraitClass({ classLine: 'Elfa · Pícara (Asesina) 7' })).toBe('Pícaro');
    expect(portraitClass({})).toBeNull();
  });
  it('diferencia las ocho escuelas, las armas y las acciones', () => {
    const schools = ['Evocación', 'Adivinación', 'Ilusión', 'Abjuración', 'Encantamiento', 'Nigromancia', 'Conjuración', 'Transmutación'];
    expect(new Set(schools.map(school => cardClass({ spell: { school } }))).size).toBe(8);
    expect(cardClass({ attack: { name: 'Arco largo' } })).toBe('Explorador');
    expect(cardClass({ action: 'attack' })).toBe('Guerrero');
    expect(cardClass({ spell: { school: 'Personalizada' } })).toBe('Mago');
  });
  it('distingue la mesa activa y da prioridad al descanso', () => {
    expect(gameStage('/mesa', {})).toBe('Exploración');
    expect(gameStage('/mesa', { liveTable: {} })).toBe('Combate');
    expect(gameStage('/combate', { camp: {} })).toBe('Descanso');
    expect(gameStage('/combate', {})).toBe('Combate');
  });
  it('separa las señales de descanso de la celebración de un crítico', () => {
    const events = [];
    vi.stubGlobal('window', { dispatchEvent: e => events.push([e.type, e.detail]) });
    try {
      announceRest('short');
      announceRest('long');
      announceCritical();
      expect(events).toEqual([
        ['table-stage', 'Descanso corto'], ['table-stage', 'Descanso largo'],
        ['table-event', '¡Golpe crítico!'],
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('reserva los títulos especiales para enemigos, sin incluir aliados ni la acción de guarida', () => {
    const foe = { kind: 'npc', id: 'a' };
    const lair = { kind: 'npc', id: 'b', lair: true, lairOwner: 'a' };
    expect(bossTitle(foe, [])).toBe('');
    expect(bossTitle(foe, [lair])).toBe('Señor de la guarida');
    expect(bossTitle(lair, [foe])).toBe('');
    expect(bossTitle({ ...foe, side: 'ally' }, [lair])).toBe('');
    for (const profile of [{ legendary: 1 }, { phase: 25 }, { boss: true }]) {
      expect(bossTitle({ ...foe, profile }, [])).toBeTruthy();
    }
  });
});
