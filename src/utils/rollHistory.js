export const ROLL_HISTORY_LIMIT = 80;

export function normalizeRollEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const player = typeof entry.player === 'string' ? entry.player.trim().slice(0, 60) : '';
  const label = typeof entry.label === 'string' ? entry.label.trim().slice(0, 120) : '';
  const total = Number(entry.total);
  if (!player || !label || !Number.isFinite(total)) return null;

  return {
    id: typeof entry.id === 'string' ? entry.id : '',
    player,
    characterId: typeof entry.characterId === 'string' ? entry.characterId : null,
    label,
    total,
    detail: typeof entry.detail === 'string' ? entry.detail.slice(0, 100) : '',
    kind: typeof entry.kind === 'string' ? entry.kind : 'normal',
    createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : '',
  };
}

export function normalizeRollHistory(history) {
  if (!Array.isArray(history)) return [];
  const entries = [];
  const ids = new Set();
  for (const candidate of history) {
    const entry = normalizeRollEntry(candidate);
    if (!entry || !entry.id || ids.has(entry.id)) continue;
    ids.add(entry.id);
    entries.push(entry);
    if (entries.length >= ROLL_HISTORY_LIMIT) break;
  }
  return entries;
}

export function appendRollHistory(history, candidate) {
  const entry = normalizeRollEntry(candidate);
  if (!entry || !entry.id) return normalizeRollHistory(history);
  const previous = normalizeRollHistory(history);
  if (previous.some((item) => item.id === entry.id)) return previous;
  return [entry, ...previous].slice(0, ROLL_HISTORY_LIMIT);
}
