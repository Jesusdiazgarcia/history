export const participants = action => action.kind === 'strategy'
  ? [action.leaderId] : [action.leaderId, action.allyId];

export const ready = action => Array.isArray(action.readyBy) &&
  participants(action).every(id => id && action.readyBy.includes(id));

export const closed = action => ['resuelta', 'cancelada'].includes(action.status);

export const cooperativeStatus = action => closed(action)
  ? action.status : ready(action) ? 'lista' : 'preparada';
