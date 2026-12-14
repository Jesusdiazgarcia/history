// Avisos de un toque del jugador al DM durante la mesa.
export const TABLE_CALL_OPTIONS = [
  { kind: 'ready', label: 'Listo', action: 'avisó que está listo' },
  { kind: 'question', label: 'Pregunta', action: 'avisó que tiene una pregunta' },
  { kind: 'help', label: 'Ayuda', action: 'pidió ayuda al DM' },
];

const CALL_KINDS = new Set(TABLE_CALL_OPTIONS.map((option) => option.kind));

export const tableCallLabel = (kind) =>
  TABLE_CALL_OPTIONS.find((option) => option.kind === kind)?.label || 'Aviso';

export function normalizeTableCalls(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([characterId, call]) => characterId && call && CALL_KINDS.has(call.kind))
      .map(([characterId, call]) => [characterId, {
        characterId,
        kind: call.kind,
        name: typeof call.name === 'string' && call.name ? call.name : 'Aventurero',
        at: typeof call.at === 'string' ? call.at : '',
      }]),
  );
}

export function setTableCall(calls, characterId, kind, name, at) {
  const current = normalizeTableCalls(calls);
  if (!characterId || !CALL_KINDS.has(kind)) return current;
  return {
    ...current,
    [characterId]: {
      characterId,
      kind,
      name: name || 'Aventurero',
      at: at || new Date().toISOString(),
    },
  };
}

export function clearTableCall(calls, characterId) {
  const current = normalizeTableCalls(calls);
  delete current[characterId];
  return current;
}
