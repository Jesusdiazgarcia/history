import { describe, expect, it } from 'vitest';
import { adventureRoutes } from './adventureRoutes';

const mage = { id: 'p1', name: 'Luna', classLine: 'Mago 3', preparedSpells: ['Luz'] };
const fighter = { id: 'p2', name: 'Kael', classLine: 'Guerrero 1' };
const mobile = { mobile: true, hero: mage };
const paths = routes => routes.map(([path]) => path);

describe('Navegación de aventura', () => {
  it('mantiene cuatro rutas y Más, con la mesa siempre en el centro', () => {
    const { links, more } = adventureRoutes(mobile);
    expect(paths(links)).toEqual(['/', '/hoja/p1', '/mesa', '/grimorio/p1']);
    expect(paths(more)).toEqual(expect.arrayContaining(['/#personajes', '/forja', '/cuenta', '/hoja/p1#equipo']));
    expect(paths(adventureRoutes({ ...mobile, dm: true }).links)).toEqual(['/', '/dm', '/mesa', '/combate']);
  });
  it('evita accesos duplicados cuando no hay magia o todavía no hay ficha', () => {
    expect(paths(adventureRoutes({ ...mobile, hero: fighter }).links)).toEqual(['/', '/hoja/p2', '/mesa', '/#personajes']);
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
  it('conserva los accesos de escritorio', () => {
    expect(paths(adventureRoutes({ hero: mage }).links)).toEqual(['/', '/#personajes', '/mesa', '/grimorio/p1']);
    expect(paths(adventureRoutes({ hero: fighter }).links)).toEqual(['/', '/#personajes', '/mesa', '/hoja/p2']);
  });
});
