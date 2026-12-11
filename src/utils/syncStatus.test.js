import { describe, expect, it } from 'vitest';
import {
  areSyncValuesEqual,
  formatLastSyncedAt,
  getSyncStatusLabel,
  hasRemoteVersionConflict,
  mergeSyncValues,
} from './syncStatus';

describe('sync status helpers', () => {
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
