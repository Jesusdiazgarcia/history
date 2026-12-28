const DM_AREAS = new Set(['preparar', 'director', 'mesa']);
const STORAGE_PREFIX = 'dd5e-dm-area-v1-';

export function isDmArea(value) {
  return DM_AREAS.has(value);
}

export function readDmArea(campaignId) {
  if (!campaignId || typeof window === 'undefined') return null;
  try {
    const value = window.sessionStorage.getItem(STORAGE_PREFIX + campaignId);
    return isDmArea(value) ? value : null;
  } catch {
    return null;
  }
}

export function rememberDmArea(campaignId, area) {
  if (!campaignId || !isDmArea(area) || typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(STORAGE_PREFIX + campaignId, area);
  } catch {
    // La ruta y el estado del componente siguen disponibles si el navegador bloquea sessionStorage.
  }
}

export function resolveDmArea(searchParams, campaignId, accountArea) {
  const requested = searchParams?.get('area');
  if (isDmArea(requested)) return requested;
  const sessionArea = readDmArea(campaignId);
  if (sessionArea) return sessionArea;
  return isDmArea(accountArea) ? accountArea : 'preparar';
}
