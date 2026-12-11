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
