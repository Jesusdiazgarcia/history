import { describe, expect, it } from 'vitest';
import {
  MAX_SAFETY_SNAPSHOTS,
  appendSafetySnapshot,
  buildSafetySnapshot,
  loadCampaignSafetySnapshots,
  parseSafetySnapshotBackup,
  safetySnapshotStorageKey,
  saveCampaignSafetySnapshot,
} from './safetySnapshots';

function memoryStorage(initial = {}, failSet = false) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => {
      if (failSet) throw new Error('QuotaExceededError');
      map.set(key, String(value));
    },
  };
}

describe('safetySnapshots', () => {
  it('conserva solo los últimos 5 snapshots rotativos en orden más reciente primero', () => {
    let list = [];
    for (let i = 1; i <= 7; i += 1) {
      const snap = buildSafetySnapshot({
        campaign: { id: 'c1', name: 'Prueba' },
        characters: [{ id: `h${i}`, name: `Hero ${i}` }],
        campaignState: {},
        privateCampaignState: {},
        reason: `Paso ${i}`,
      });
      list = appendSafetySnapshot(list, snap);
    }
    expect(list).toHaveLength(MAX_SAFETY_SNAPSHOTS);
    expect(list[0].reason).toBe('Paso 7');
    expect(list.at(-1).reason).toBe('Paso 3');
  });

  it('guarda y restaura ida y vuelta separando estado compartido y privado', () => {
    const storage = memoryStorage();
    const saved = saveCampaignSafetySnapshot({
      campaign: { id: 'c-roundtrip', name: 'Campaña' },
      characters: [{ id: 'lyra', name: 'Lyra' }],
      campaignState: { sharedNotes: ['Público'] },
      privateCampaignState: { dmTopics: { director: { secret: 'Solo DM' } } },
      reason: 'Antes de re-importar PDF',
      storage,
    });
    expect(saved.ok).toBe(true);
    const loaded = loadCampaignSafetySnapshots('c-roundtrip', storage);
    expect(loaded).toHaveLength(1);
    const restored = parseSafetySnapshotBackup(loaded[0]);
    expect(restored.characters).toEqual([{ id: 'lyra', name: 'Lyra' }]);
    expect(restored.campaignState.sharedNotes).toEqual(['Público']);
    expect(restored.privateCampaignState.dmTopics.director.secret).toBe('Solo DM');
  });

  it('maneja almacenamiento corrupto o lleno sin romper la campaña', () => {
    const corrupt = memoryStorage({ [safetySnapshotStorageKey('c-bad')]: '{json-roto' });
    expect(loadCampaignSafetySnapshots('c-bad', corrupt)).toEqual([]);

    const full = memoryStorage({}, true);
    const res = saveCampaignSafetySnapshot({
      campaign: { id: 'c-full', name: 'Full' },
      characters: [],
      campaignState: {},
      privateCampaignState: {},
      reason: 'Antes de restaurar',
      storage: full,
    });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/espacio/i);
  });
});
