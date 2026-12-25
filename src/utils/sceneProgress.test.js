import { describe, expect, it } from 'vitest';
import { latestEncounterForScene, normalizeSceneStatus, sceneStatusLabel } from './sceneProgress';

describe('progreso de escenas', () => {
  it('normaliza valores antiguos o desconocidos como pendientes', () => {
    expect(normalizeSceneStatus('in_progress')).toBe('in_progress');
    expect(normalizeSceneStatus('completed')).toBe('completed');
    expect(normalizeSceneStatus(undefined)).toBe('pending');
    expect(normalizeSceneStatus('invalid')).toBe('pending');
    expect(sceneStatusLabel('completed')).toBe('Completa');
  });

  it('encuentra el cierre de combate más reciente vinculado a esa escena', () => {
    const results = [
      { id: 'old', createdAt: '2025-01-01T00:00:00Z', sceneRef: { bookId: 'book', sceneId: 'crypt' } },
      { id: 'other', createdAt: '2026-01-01T00:00:00Z', sceneRef: { bookId: 'book', sceneId: 'hall' } },
      { id: 'latest', createdAt: '2025-02-01T00:00:00Z', sceneRef: { bookId: 'book', sceneId: 'crypt' } },
    ];
    expect(latestEncounterForScene(results, { bookId: 'book', sceneId: 'crypt' })?.id).toBe('latest');
    expect(latestEncounterForScene(results, { bookId: 'book', sceneId: 'missing' })).toBeNull();
    expect(latestEncounterForScene(results, { bookId: 'other', sceneId: 'crypt' })).toBeNull();
  });
});
