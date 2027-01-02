import { areSyncValuesEqual, mergeSyncValues } from './syncStatus';

// Solo el estado de juego es reversible. Los recibos y las CD privadas no lo son.
export function combatSnapshot(encounter, characters) {
  const { entries, activeId, round, log } = encounter;
  const snapshot = { entries, activeId, round, log };
  for (const key of ['terrain', 'participants', 'encounterId', 'sceneRef', 'granted', 'attackRecords']) {
    if (encounter[key] !== undefined) snapshot[key] = encounter[key];
  }
  return { encounter: snapshot, characters };
}

export function reverseCombatOperation(operation, encounter, characters) {
  const { before, after } = operation;
  const current = combatSnapshot(encounter, characters);
  const { value, conflicts } = mergeSyncValues(after, before, current);
  if (conflicts.length) return { conflicts };
  const updates = value.characters.filter(hero =>
    !areSyncValuesEqual(hero, characters.find(item => item.id === hero.id)));
  return {
    conflicts,
    updates,
    encounter: { ...encounter, terrain: undefined, participants: undefined, encounterId: undefined, sceneRef: undefined, granted: undefined,
      attackRecords: undefined, ...value.encounter },
    turnChanged: operation.turnBefore !== operation.turnAfter ||
      value.encounter.activeId !== encounter.activeId || value.encounter.round !== encounter.round,
  };
}

export function reserveOperation(session, operation) {
  const { id, type } = operation;
  const item = type === 'proposal' ? session.proposals[id] : session.requests[id];
  if (!item || item.closed || item.status || session.reservations?.[id]) return session;
  return { ...session, reservations: { ...session.reservations, [id]: operation } };
}

export function completeOperation(session, operation, patch) {
  if (session.reservations?.[operation.id]?.token !== operation.token) return session;
  const next = patch(session);
  const reservations = { ...next.reservations };
  delete reservations[operation.id];
  return { ...next, reservations };
}

export function canCommitOperation(session, operation, device, receipts, synced) {
  return Boolean(synced && operation.device === device && !receipts.includes(operation.id) &&
    session.reservations?.[operation.id]?.token === operation.token);
}
