import { recentJournalEntries } from './personalJournal.js';
import { cooperativeStatus } from './teamReadiness.js';

const stableStringify = (value) => {
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const entries = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
};

export const areSyncValuesEqual = (left, right) =>
  stableStringify(left) === stableStringify(right);

const ABSENT = Symbol('absent');
const UNKNOWN = Symbol('unknown');

const isRecord = (value) =>
  value !== ABSENT && value !== null && typeof value === 'object' && !Array.isArray(value);

const sameValue = (left, right) =>
  left === ABSENT || right === ABSENT
    ? left === right
    : areSyncValuesEqual(left, right);

const hasStableIds = (value) =>
  Array.isArray(value) &&
  value.every((item) =>
    item !== null &&
    typeof item === 'object' &&
    (typeof item.id === 'string' || typeof item.id === 'number'),
  ) &&
  new Set(value.map((item) => item.id)).size === value.length;

export const mergeSyncValues = (base, local, remote, choices = []) => {
  const conflicts = [];
  const differences = [];

  const merge = (baseValue, localValue, remoteValue, path) => {
    if (sameValue(localValue, remoteValue)) return localValue;
    if (baseValue !== UNKNOWN) {
      if (sameValue(localValue, baseValue)) return remoteValue;
      if (sameValue(remoteValue, baseValue)) return localValue;
    }

    // Cada participante confirma o retira su propia marca, incluso sin conexión.
    if (path.startsWith('state.cooperativeActions[') && path.endsWith('].readyBy') &&
        [baseValue, localValue, remoteValue].every(Array.isArray)) {
      return [...new Set([...remoteValue, ...localValue])].filter(id =>
        localValue.includes(id) === baseValue.includes(id) ? remoteValue.includes(id) : localValue.includes(id));
    }

    // Eliminar una ficha y editarla en paralelo se decide como una sola unidad.
    // Reconstruirla campo a campo podría dejar una ficha sin id o sin nombre.
    const records = [baseValue, localValue, remoteValue].filter(value => value !== UNKNOWN);
    const bothPresent = localValue !== ABSENT && remoteValue !== ABSENT;
    if (
      bothPresent &&
      records.some(isRecord) &&
      records.every((value) => value === ABSENT || isRecord(value))
    ) {
      const keys = new Set(records.flatMap((value) =>
        value === ABSENT ? [] : Object.keys(value),
      ));
      const result = {};
      for (const key of keys) {
        const merged = merge(
          baseValue === UNKNOWN ? UNKNOWN : baseValue === ABSENT || !Object.prototype.hasOwnProperty.call(baseValue, key)
            ? ABSENT
            : baseValue[key],
          localValue === ABSENT || !Object.prototype.hasOwnProperty.call(localValue, key)
            ? ABSENT
            : localValue[key],
          remoteValue === ABSENT || !Object.prototype.hasOwnProperty.call(remoteValue, key)
            ? ABSENT
            : remoteValue[key],
          path ? `${path}.${key}` : key,
        );
        if (merged !== ABSENT) Object.defineProperty(result, key, { value: merged, enumerable: true, writable: true, configurable: true });
      }
      if (path.startsWith('state.cooperativeActions[') && path.endsWith(']') && Array.isArray(result.readyBy)) {
        result.status = cooperativeStatus(result);
      }
      return result;
    }

    if (bothPresent && records.every((value) => value === ABSENT || hasStableIds(value))) {
      const byId = (value) => new Map(
        (value === ABSENT || value === UNKNOWN ? [] : value).map((item) => [item.id, item]),
      );
      const baseItems = byId(baseValue);
      const localItems = byId(localValue);
      const remoteItems = byId(remoteValue);
      const ids = [...new Set([
        ...remoteItems.keys(),
        ...localItems.keys(),
        ...baseItems.keys(),
      ])];
      const items = ids.flatMap((id) => {
        const merged = merge(
          baseValue === UNKNOWN ? UNKNOWN : baseItems.has(id) ? baseItems.get(id) : ABSENT,
          localItems.has(id) ? localItems.get(id) : ABSENT,
          remoteItems.has(id) ? remoteItems.get(id) : ABSENT,
          `${path}[${id}]`,
        );
        return merged === ABSENT ? [] : [merged];
      });
      return path.startsWith('state.personalJournals.') ? recentJournalEntries(items) : items;
    }

    const index = differences.length;
    differences.push({
      path: path || 'campaign',
      local: localValue === ABSENT ? undefined : localValue,
      remote: remoteValue === ABSENT ? undefined : remoteValue,
    });
    if (choices[index] === 'local') return localValue;
    if (choices[index] !== 'remote') conflicts.push(path || 'campaign');
    return remoteValue;
  };

  const value = merge(base, local, remote, '');
  return {
    value: value === ABSENT ? undefined : value,
    conflicts: [...new Set(conflicts)],
    differences,
  };
};

export function comparePending(scope, pending, remote, choices) {
  const local = scope === 'campaign' ? { characters: pending.characters, state: pending.state } : pending.state;
  // Las copias antiguas sin base común requieren una decisión para cada diferencia.
  return mergeSyncValues(pending.baseSnapshot ?? UNKNOWN, local, remote, choices);
}

export function resolvePending(review, pending, choices) {
  if (!pending || pending.version !== review.version || !Array.isArray(choices) ||
      choices.length !== review.differences.length) return null;
  const { scope, remote, updatedAt } = review;
  const result = comparePending(scope, pending, remote, choices);
  if (result.conflicts.length || !areSyncValuesEqual(result.differences, review.differences)) return null;
  return {
    version: crypto.randomUUID(),
    baseSnapshot: remote,
    baseUpdatedAt: updatedAt,
    ...(scope === 'campaign' ? result.value : { state: result.value }),
  };
}

export const hasRemoteVersionConflict = (pending, remoteUpdatedAt) =>
  typeof pending?.baseUpdatedAt === 'string' &&
  typeof remoteUpdatedAt === 'string' &&
  pending.baseUpdatedAt !== remoteUpdatedAt;

export const getSyncStatusLabel = (status, onlineCount = 1, lastSyncedAt) => {
  switch (status) {
    case 'local':
      return 'Solo este dispositivo';
    case 'offline':
      return 'Sin conexión';
    case 'pending':
      return 'Pendiente de sincronizar';
    case 'syncing':
      return 'Sincronizando…';
    case 'error':
      return 'Error · cambios guardados aquí';
    case 'synced': {
      const time = formatLastSyncedAt(lastSyncedAt);
      return `Guardado · ${time || `${onlineCount} en línea`}`;
    }
    default:
      return 'Conectando…';
  }
};

export const formatLastSyncedAt = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};
