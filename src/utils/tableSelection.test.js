import { describe, expect, it } from 'vitest';
import { resolveTableSelection, tableStorageKey } from './tableSelection';

const a = { id: 'a' };
const b = { id: 'b' };
const choose = options => resolveTableSelection({ characters: [a, b], ...options });

describe('Personaje de la mesa', () => {
  it('solo elige automáticamente cuando hay una única ficha válida y no había otra elegida', () => {
    expect(choose().playing).toBeNull();
    expect(choose({ attendance: { b: false } }).playing).toBe(a);
    expect(choose({ selectedId: 'b' }).playing).toBe(b);
    expect(choose({ characters: [] }).playing).toBeNull();
  });
  it('no sustituye a un personaje ausente, borrado o desasignado', () => {
    expect(choose({ selectedId: 'b', attendance: { b: false } }).playing).toBeNull();
    expect(choose({ selectedId: 'b', characters: [a] }).playing).toBeNull();
    expect(choose({ selectedId: 'b', member: true, status: 'ready', assignments: [{ character_id: 'a', user_id: 'u' }], userId: 'u' }).playing).toBeNull();
  });
  it('comprueba la asignación del usuario antes de sugerir una ficha o un turno', () => {
    const remote = { member: true, userId: 'u', assignments: [{ user_id: 'x', character_id: 'b' }, { user_id: 'u', character_id: 'a' }] };
    for (const status of ['idle', 'loading', 'error']) {
      expect(choose({ ...remote, status, selectedId: 'a' }).presentCharacters).toEqual([]);
    }
    expect(choose({ ...remote, status: 'ready' })).toEqual({ presentCharacters: [a], playing: a });
    expect(choose({ ...remote, status: 'ready', assignments: [] }).playing).toBeNull();
    expect(choose({ ...remote, status: 'unavailable', selectedId: 'b' }).playing).toBe(b);
  });
  it('mantiene la clave local y separa las preferencias por cuenta y campaña', () => {
    expect(tableStorageKey('c')).toBe('dd5e-table-character-c');
    expect(tableStorageKey('c', 'u')).not.toBe(tableStorageKey('c', 'v'));
    expect(tableStorageKey('c', 'u')).not.toBe(tableStorageKey('d', 'u'));
  });
});
