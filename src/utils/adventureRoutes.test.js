import { describe, expect, it } from 'vitest';
import { adventureRoutes, playerPrompt } from './adventureRoutes';

const mage = { id: 'p1', name: 'Luna', classLine: 'Mago 3', preparedSpells: ['Luz'] };
const fighter = { id: 'p2', name: 'Kael', classLine: 'Guerrero 1' };
const mobile = { mobile: true, hero: mage };
const paths = routes => routes.map(([path]) => path);

describe('Acción de Inicio y de la barra', () => {
  const table = { activeCharacterId: 'p1', turnId: 't', round: 3, turns: [{ id: 'turn' }], combatants: [] };
  const ask = { kind: 'reaction', turn: 't/3/turn', heroes: ['p1'], answers: {} };
  const state = request => ({ liveTable: table, combatSession: { mode: 'assisted', requests: { check: request } } });
  it('prioriza una solicitud vigente solo para el personaje convocado', () => {
    expect(playerPrompt(state(ask), mage)).toBe('Responder');
    expect(playerPrompt(state(ask), fighter)).toBeNull();
    expect(playerPrompt({ combatSession: state(ask).combatSession }, mage)).toBeNull();
    for (const change of [{ closed: true }, { answers: { p1: true } }, { turn: 'anterior' }]) {
      expect(playerPrompt(state({ ...ask, ...change }), mage)).toBe('Tu turno');
    }
  });
  it('no pide responder si la mesa ha pasado a manual o ya no muestra el combate', () => {
    const snapshot = state(ask);
    expect(playerPrompt({ ...snapshot, combatSession: { ...snapshot.combatSession, mode: 'manual' } }, mage)).toBe('Tu turno');
    expect(playerPrompt({ ...snapshot, liveTable: { ...table, combatants: null } }, mage)).toBe('Tu turno');
  });
  it('solo propone la salvación de un personaje inconsciente sin estabilizar', () => {
    const fallen = { ...mage, hp: { current: 0 } };
    expect(playerPrompt({ liveTable: table }, fallen)).toBe('Salvación');
    expect(playerPrompt({ liveTable: table }, { ...fallen, deathSaves: { stable: true } })).not.toBe('Salvación');
    expect(playerPrompt({ liveTable: table }, { ...fallen, dead: true })).not.toBe('Salvación');
  });
});

describe('Navegación de aventura', () => {
  it('mantiene cuatro rutas y Más, con la mesa siempre en el centro', () => {
    const { links, more } = adventureRoutes(mobile);
    expect(paths(links)).toEqual(['/', '/hoja/p1', '/mesa', '/grimorio/p1']);
    expect(paths(more)).toEqual(expect.arrayContaining(['/#personajes', '/campanas', '/aprender', '/cuenta']));
    expect(paths(more)).not.toContain('/forja');
    expect(paths(more)).not.toContain('/#gestion');
    expect(paths(more)).not.toContain('/hoja/p1#equipo');
    expect(more.length).toBeLessThanOrEqual(6);
    const dmRoutes = adventureRoutes({ ...mobile, dm: true });
    expect(paths(dmRoutes.links)).toEqual(['/', '/dm', '/mesa?preview=dm', '/combate']);
    expect(paths(dmRoutes.more)).toEqual(['/campanas', '/#personajes', '/aprender', '/cuenta']);
  });
  it('ofrece al DM una vista previa sin accesos de participación', () => {
    const dm = adventureRoutes({ ...mobile, dm: true, playing: mage, myTurn: true, save: true });
    expect(dm.links[2]).toEqual(['/mesa?preview=dm', 'Vista', 'visibility']);
    expect(paths(dm.more)).toEqual(['/campanas', '/#personajes', '/aprender', '/cuenta']);
    expect(adventureRoutes({ dm: true }).links[2][1]).toBe('Vista de mesa');
    expect(paths(adventureRoutes({ dm: true, dmArea: 'director' }).links)[1]).toBe('/dm?area=director');
  });
  it('da un acceso a aprender mientras el miembro solicita su ficha', () => {
    const routes = adventureRoutes({ member: true, mobile: true });
    expect(paths(routes.links)).toEqual(['/', '/#personajes', '/mesa', '/aprender']);
    expect(paths(routes.more)).not.toContain('/forja');
  });
  it('evita accesos duplicados cuando no hay magia o todavía no hay ficha', () => {
    expect(paths(adventureRoutes({ ...mobile, hero: fighter }).links)).toEqual(['/', '/hoja/p2', '/mesa', '/hoja/p2#equipo']);
    expect(paths(adventureRoutes({ mobile: true }).links)).toEqual(['/', '/#personajes', '/mesa', '/forja']);
  });
  it('muestra el turno y distingue las salvaciones de la ficha local', () => {
    const turn = { ...mobile, myTurn: true, playing: mage };
    expect(adventureRoutes(turn).links[2].slice(0, 2)).toEqual(['/mesa#acciones', 'Tu turno']);
    const saving = adventureRoutes({ ...turn, save: true });
    expect(saving.links[2][0]).toBe('/hoja/p1#salvacion');
    expect(paths(saving.more)).toContain('/mesa');
    expect(adventureRoutes({ ...turn, save: true, remote: true }).links[2][0]).toBe('/mesa#acciones');
    expect(adventureRoutes({ ...turn, onTable: true }).links[2][0]).toBe('/mesa#acciones');
    expect(adventureRoutes({ ...turn, onTable: true, mobile: false }).links[2][0]).toBe('/mesa#acciones');
    expect(adventureRoutes({ ...turn, save: true, mobile: false }).links[2][0]).toBe('/hoja/p1#salvacion');
  });
  it('mantiene la ficha y el cuarto destino al cambiar de dispositivo', () => {
    expect(paths(adventureRoutes({ hero: mage }).links)).toEqual(['/', '/hoja/p1', '/mesa', '/grimorio/p1']);
    expect(paths(adventureRoutes({ hero: fighter }).links)).toEqual(['/', '/hoja/p2', '/mesa', '/hoja/p2#equipo']);
    expect(paths(adventureRoutes({ hero: mage, mobile: true }).links))
      .toEqual(paths(adventureRoutes({ hero: mage, mobile: false }).links));
    expect(paths(adventureRoutes({ hero: fighter, mobile: true }).links))
      .toEqual(paths(adventureRoutes({ hero: fighter, mobile: false }).links));
    expect(paths(adventureRoutes({ hero: mage, mobile: false }).more)).toEqual(['/#personajes', '/campanas', '/aprender']);
  });
});
