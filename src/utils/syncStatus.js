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

export const mergeSyncValues = (base, local, remote) => {
  const conflicts = [];

  const merge = (baseValue, localValue, remoteValue, path) => {
    if (sameValue(localValue, baseValue)) return remoteValue;
    if (sameValue(remoteValue, baseValue) || sameValue(localValue, remoteValue)) return localValue;

    const records = [baseValue, localValue, remoteValue];
    if (
      records.some(isRecord) &&
      records.every((value) => value === ABSENT || isRecord(value))
    ) {
      const keys = new Set(records.flatMap((value) =>
        value === ABSENT ? [] : Object.keys(value),
      ));
      const result = {};
      for (const key of keys) {
        const merged = merge(
          baseValue === ABSENT || !Object.prototype.hasOwnProperty.call(baseValue, key)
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
        if (merged !== ABSENT) result[key] = merged;
      }
      return result;
    }

    if (records.every((value) => value === ABSENT || hasStableIds(value))) {
      const byId = (value) => new Map(
        (value === ABSENT ? [] : value).map((item) => [item.id, item]),
      );
      const baseItems = byId(baseValue);
      const localItems = byId(localValue);
      const remoteItems = byId(remoteValue);
      const ids = [...new Set([
        ...remoteItems.keys(),
        ...localItems.keys(),
        ...baseItems.keys(),
      ])];
      return ids.flatMap((id) => {
        const merged = merge(
          baseItems.has(id) ? baseItems.get(id) : ABSENT,
          localItems.has(id) ? localItems.get(id) : ABSENT,
          remoteItems.has(id) ? remoteItems.get(id) : ABSENT,
          `${path}[${id}]`,
        );
        return merged === ABSENT ? [] : [merged];
      });
    }

    conflicts.push(path || 'campaign');
    return remoteValue;
  };

  const value = merge(base, local, remote, '');
  return {
    value: value === ABSENT ? undefined : value,
    conflicts: [...new Set(conflicts)],
  };
};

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
