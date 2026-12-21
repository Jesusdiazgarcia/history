import { describe, expect, it } from 'vitest';
import {
  areSyncValuesEqual,
  formatLastSyncedAt,
  getSyncStatusLabel,
  hasRemoteVersionConflict,
  mergeSyncValues,
  comparePending,
  resolvePending,
} from './syncStatus';

describe('sync status helpers', () => {
  it('elige por campo, combina cambios independientes y vuelve a detectar ediciones posteriores', () => {
    const base = { id: '1', hp: { current: 10 }, notes: '', coins: { po: 5 }, exp: 0 };
    const pending = { version: 'v1', baseSnapshot: { characters: [base], state: {} },
      characters: [{ ...base, hp: { current: 6 }, notes: 'a', exp: 25 }], state: {} };
    const remote = { characters: [{ ...base, hp: { current: 2 }, notes: 'b', coins: { po: 8 } }], state: {} };
    const { differences } = comparePending('campaign', pending, remote);
    expect(differences).toEqual([
      { path: 'characters[1].hp.current', local: 6, remote: 2 },
      { path: 'characters[1].notes', local: 'a', remote: 'b' },
    ]);
    const review = { scope: 'campaign', version: 'v1', differences, remote, updatedAt: 't1' };
    const choices = ['local', 'remote'];
    expect(resolvePending(review, pending, ['local'])).toBeNull();
    expect(resolvePending(review, { ...pending, version: 'v2' }, choices)).toBeNull();
    const next = resolvePending(review, pending, choices);
    expect(next.characters[0]).toMatchObject({ hp: { current: 6 }, notes: 'b', coins: { po: 8 }, exp: 25 });
    expect(next.baseSnapshot).toEqual(remote);
    expect(comparePending('campaign', next, { ...remote, characters: [{ ...remote.characters[0], hp: { current: 3 } }] })
      .conflicts).toEqual(['characters[1].hp.current']);
  });

  it('una eliminación frente a una edición se resuelve sin crear fichas parciales', () => {
    const hero = { id: 'h', name: 'Ana', level: 1 };
    const remote = [{ ...hero, level: 2 }];
    expect(mergeSyncValues([hero], [], remote).conflicts).toEqual(['[h]']);
    expect(mergeSyncValues([hero], [], remote, ['local']).value).toEqual([]);
    expect(mergeSyncValues([hero], [], remote, ['remote']).value).toEqual(remote);
  });

  it('compara las notas privadas antiguas sin base común sin adjudicar campos ausentes', () => {
    const pending = { version: 'a', state: { notes: 'local', onlyHere: 2 } };
    const remote = { notes: 'remota', onlyThere: 3 };
    const { differences } = comparePending('private', pending, remote);
    expect(differences).toHaveLength(3);
    const next = resolvePending({ scope: 'private', remote, differences, version: 'a' }, pending, ['local', 'local', 'remote']);
    expect(next.state).toEqual({ notes: 'local', onlyHere: 2, onlyThere: 3 });
    expect(next.characters).toBeUndefined();
  });
  it('compares saved snapshots regardless of object key order', () => {
    expect(areSyncValuesEqual(
      { characters: [{ name: 'Lyra', stats: { wis: 12, dex: 14 } }] },
      { characters: [{ stats: { dex: 14, wis: 12 }, name: 'Lyra' }] },
    )).toBe(true);
    expect(areSyncValuesEqual({ count: 1 }, { count: 2 })).toBe(false);
  });

  it('detects a changed remote version only when a base version was recorded', () => {
    expect(hasRemoteVersionConflict({ baseUpdatedAt: 'one' }, 'two')).toBe(true);
    expect(hasRemoteVersionConflict({ baseUpdatedAt: 'one' }, 'one')).toBe(false);
    expect(hasRemoteVersionConflict({}, 'two')).toBe(false);
  });

  it('merges concurrent edits to different character fields and ID-backed lists', () => {
    const result = mergeSyncValues(
      {
        characters: [{ id: 'hero-1', hp: { current: 12 }, notes: 'old' }],
        journal: [],
      },
      {
        characters: [{ id: 'hero-1', hp: { current: 8 }, notes: 'old' }],
        journal: [{ id: 'local-note', text: 'local' }],
      },
      {
        characters: [{ id: 'hero-1', hp: { current: 12 }, notes: 'remote' }],
        journal: [{ id: 'remote-note', text: 'remote' }],
      },
    );

    expect(result.conflicts).toEqual([]);
    expect(result.value).toEqual({
      characters: [{ id: 'hero-1', hp: { current: 8 }, notes: 'remote' }],
      journal: [
        { id: 'remote-note', text: 'remote' },
        { id: 'local-note', text: 'local' },
      ],
    });
  });

  it('flags simultaneous edits to the same scalar instead of choosing a winner', () => {
    const result = mergeSyncValues(
      { sharedNotes: 'base' },
      { sharedNotes: 'local edit' },
      { sharedNotes: 'remote edit' },
    );

    expect(result.conflicts).toEqual(['sharedNotes']);
    expect(result.value.sharedNotes).toBe('remote edit');
  });

  it('explains each synchronization state in plain language', () => {
    expect(getSyncStatusLabel('offline')).toBe('Sin conexión');
    expect(getSyncStatusLabel('syncing')).toBe('Sincronizando…');
    expect(getSyncStatusLabel('synced', 2)).toBe('Guardado · 2 en línea');
    expect(getSyncStatusLabel('error')).toBe('Error · cambios guardados aquí');
  });

  it('formats the last successful synchronization time', () => {
    expect(formatLastSyncedAt('not a date')).toBe('');
    expect(formatLastSyncedAt('2026-12-11T03:00:00.000Z')).not.toBe('');
  });
});
