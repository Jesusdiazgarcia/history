import { expect, it } from 'vitest';
import { combatSnapshot, reverseCombatOperation, reserveOperation, completeOperation, canCommitOperation } from './combatIntegrity';

const encounter = { entries: [{ id: 'a', movementUsed: false }], round: 1, activeId: 'a', log: [] };
const moved = { ...encounter, entries: [{ id: 'a', movementUsed: true }] };
const hero = { id: 'a', inspiration: true, hp: 12 };
const before = combatSnapshot(encounter, [hero]);

it('deshace el movimiento conservando inspiración gastada, altas, recibos y CD', () => {
  const after = combatSnapshot(moved, [hero]);
  const live = { ...moved, receipts: ['op'], privateDC: { a: 15 } };
  const result = reverseCombatOperation({ before, after }, live, [{ ...hero, inspiration: false }, { id: 'b' }]);
  expect(result.updates).toEqual([]);
  expect(result.encounter).toEqual({ ...live, entries: encounter.entries });
  expect(result.turnChanged).toBe(false);
});

it('revierte solo los campos afectados y rechaza un conflicto sin reversión parcial', () => {
  const after = combatSnapshot(moved, [{ ...hero, hp: 8 }]);
  const current = { ...hero, hp: 8, inspiration: false };
  const result = reverseCombatOperation({ before, after }, moved, [current]);
  expect(result.updates).toEqual([{ ...current, hp: 12 }]);
  const conflict = reverseCombatOperation({ before, after }, moved, [{ ...current, hp: 5 }]);
  expect(conflict).toEqual({ conflicts: ['characters[a].hp'] });
});

it('exige renovar el turno al deshacer el paso de ronda', () => {
  const next = { ...encounter, round: 2 };
  const after = combatSnapshot(next, [hero]);
  expect(reverseCombatOperation({ before, after }, next, [hero]).turnChanged).toBe(true);
});

it.each(['proposal', 'request'])('reserva exclusiva y recuperación tras reconexión de %s', type => {
  const key = type === 'proposal' ? 'proposals' : 'requests';
  const session = { [key]: { a: { id: 'a' } } };
  const op = { id: 'a', token: 'first', device: 'dm', type };
  const other = { ...op, token: 'second' };
  const pending = JSON.parse(JSON.stringify(reserveOperation(session, op)));
  expect(reserveOperation(pending, other)).toBe(pending);
  expect(completeOperation(pending, other, () => ({}))).toBe(pending);
  expect(canCommitOperation(pending, op, 'dm', [], false)).toBe(false);
  expect(canCommitOperation(pending, op, 'other', [], true)).toBe(false);
  expect(canCommitOperation(pending, op, 'dm', ['a'], true)).toBe(false);
  expect(canCommitOperation(pending, op, 'dm', [], true)).toBe(true);
  const done = completeOperation(pending, op, s => ({ ...s, [key]: { a: { id: 'a', closed: true } } }));
  expect(canCommitOperation(done, op, 'dm', [], true)).toBe(false);
  expect(reserveOperation(done, op)).toBe(done);
});
