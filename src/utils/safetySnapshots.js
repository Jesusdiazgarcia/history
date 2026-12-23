import { createCampaignBackup, normalizeCampaignBackup } from './campaignBackup';

export const MAX_SAFETY_SNAPSHOTS = 5;
const STORAGE_PREFIX = 'death-plays-safety-snapshots:';

export const safetySnapshotStorageKey = (campaignId) =>
  `${STORAGE_PREFIX}${String(campaignId || 'default')}`;

export function appendSafetySnapshot(existing = [], snapshot, maxItems = MAX_SAFETY_SNAPSHOTS) {
  const list = Array.isArray(existing) ? existing.filter((item) => item && typeof item === 'object' && item.backup) : [];
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.backup) return list.slice(0, maxItems);
  return [snapshot, ...list].slice(0, Math.max(1, maxItems));
}

export function buildSafetySnapshot({
  campaign,
  characters,
  campaignState,
  privateCampaignState,
  reason = 'Punto seguro automático',
  createdAt = new Date().toISOString(),
}) {
  const backup = createCampaignBackup({
    campaign,
    characters,
    campaignState,
    privateCampaignState,
    exportedAt: createdAt,
  });
  return {
    id: crypto.randomUUID(),
    reason: String(reason || 'Punto seguro automático').trim(),
    createdAt,
    backup,
  };
}

export function parseSafetySnapshotBackup(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.backup) return null;
  return normalizeCampaignBackup(snapshot.backup);
}

export function loadCampaignSafetySnapshots(campaignId, storage = globalThis.localStorage) {
  if (!storage?.getItem) return [];
  try {
    const raw = storage.getItem(safetySnapshotStorageKey(campaignId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item) => item && typeof item === 'object' && item.id && item.backup)
      .slice(0, MAX_SAFETY_SNAPSHOTS);
  } catch {
    return [];
  }
}

export function saveCampaignSafetySnapshot({
  campaign,
  characters,
  campaignState,
  privateCampaignState,
  reason,
  storage = globalThis.localStorage,
}) {
  if (!storage?.setItem) {
    return { ok: false, error: 'El almacenamiento local no está disponible en este navegador.', snapshots: [] };
  }
  const campaignId = campaign?.id || 'default';
  const snapshot = buildSafetySnapshot({ campaign, characters, campaignState, privateCampaignState, reason });
  const existing = loadCampaignSafetySnapshots(campaignId, storage);
  const snapshots = appendSafetySnapshot(existing, snapshot, MAX_SAFETY_SNAPSHOTS);
  try {
    storage.setItem(safetySnapshotStorageKey(campaignId), JSON.stringify(snapshots));
    return { ok: true, snapshot, snapshots };
  } catch {
    return {
      ok: false,
      error: 'No se pudo guardar el punto seguro automático por falta de espacio en el navegador.',
      snapshots: existing,
    };
  }
}
