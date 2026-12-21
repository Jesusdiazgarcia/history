export const DEED_TYPES = {
  damage: { label: 'Daño', icon: 'swords', tone: 'danger' },
  decisive: { label: 'Golpe decisivo', icon: 'military_tech', tone: 'gold' },
  heal: { label: 'Curación', icon: 'favorite', tone: 'hp' },
  rescue: { label: 'Rescate', icon: 'volunteer_activism', tone: 'hp' },
  assist: { label: 'Asistencia', icon: 'handshake', tone: 'magic' },
  great: { label: 'Gran momento', icon: 'auto_awesome', tone: 'gold' },
};

const MAX_DEEDS = 80;

export function appendDeed(map, heroId, deed) {
  if (!heroId || !deed || !DEED_TYPES[deed.type]) return map || {};
  const current = map && typeof map === 'object' && !Array.isArray(map) ? map : {};
  const list = Array.isArray(current[heroId]) ? current[heroId] : [];
  if (deed.operationId && list.some(item => item.operationId === deed.operationId &&
      item.type === deed.type && item.targetId === deed.targetId)) return current;
  const entry = {
    ...deed,
    id: deed.id || (typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`),
    createdAt: deed.createdAt || new Date().toISOString(),
  };
  return { ...current, [heroId]: [entry, ...list].slice(0, MAX_DEEDS) };
}

export function recordHpDeeds(map, { heroId, operationId, targetId, before, after, label, critical, enemy }) {
  if (!heroId || !operationId || !targetId || heroId === targetId) return map;
  const amount = Math.abs(after - before);
  if (!Number.isFinite(amount) || !amount || (enemy ? after >= before : after <= before)) return map;
  const event = { operationId, targetId, amount, label };
  let result = appendDeed(map, heroId, { ...event, type: enemy ? 'damage' : 'heal' });
  if (enemy && after === 0) result = appendDeed(result, heroId, { ...event, type: 'decisive' });
  if (enemy && critical) result = appendDeed(result, heroId, { ...event, type: 'great', label: 'Golpe crítico · ' + label });
  if (!enemy && before === 0) result = appendDeed(result, heroId, { ...event, type: 'rescue' });
  return result;
}

export function removeOperationDeeds(map, operationId) {
  if (!operationId || !map) return map;
  let result = map;
  for (const [id, list] of Object.entries(map)) {
    if (!Array.isArray(list) || !list.some(item => item.operationId === operationId)) continue;
    result = { ...result, [id]: list.filter(item => item.operationId !== operationId) };
  }
  return result;
}

export function summarizeDeeds(deeds = []) {
  const list = Array.isArray(deeds) ? deeds : [];
  return list.reduce(
    (acc, deed) => {
      const amount = Math.max(0, Number(deed?.amount) || 0);
      if (deed?.type === 'damage') acc.damage += amount;
      if (deed?.type === 'heal') acc.healing += amount;
      if (deed?.type === 'decisive') acc.decisive += 1;
      if (deed?.type === 'rescue') acc.rescues += 1;
      if (deed?.type === 'assist') acc.assists += 1;
      if (deed?.type === 'great') acc.great += 1;
      return acc;
    },
    { damage: 0, healing: 0, decisive: 0, rescues: 0, assists: 0, great: 0 },
  );
}
