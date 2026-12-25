const SCENE_STATUSES = new Set(['pending', 'in_progress', 'completed']);

export function normalizeSceneStatus(status) {
  return SCENE_STATUSES.has(status) ? status : 'pending';
}

export function sceneStatusLabel(status) {
  return ({ pending: 'Pendiente', in_progress: 'En curso', completed: 'Completa' })[normalizeSceneStatus(status)];
}

export function latestEncounterForScene(results, sceneRef) {
  if (!Array.isArray(results) || !sceneRef?.sceneId || !sceneRef?.bookId) return null;
  return results
    .filter((result) => result.sceneRef?.sceneId === sceneRef.sceneId && result.sceneRef?.bookId === sceneRef.bookId)
    .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0))[0] || null;
}
