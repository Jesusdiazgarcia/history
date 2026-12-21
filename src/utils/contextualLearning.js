import { CONTEXTUAL_TIPS } from '../data/contextualTips';

const storageKey = (campaignId) => `dd5e-learned-mechanics-${campaignId || 'baldur'}`;
const memory = new Map();

export function queueTip(queue, learned, id) {
  if (!Object.hasOwn(CONTEXTUAL_TIPS, id) || learned.includes(id) || queue.includes(id)) return queue;
  return [...queue, id];
}

export function checkMechanic(kind) {
  return kind === 'attack' ? 'attack-roll' : kind === 'save' ? 'saving-throw' : 'ability-check';
}

export function readLearnedMechanics(campaignId) {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey(campaignId)) || '[]');
    const stored = Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
    return [...new Set([...stored, ...(memory.get(storageKey(campaignId)) || [])])];
  } catch {
    return memory.get(storageKey(campaignId)) || [];
  }
}

export function markMechanicLearned(campaignId, mechanicId) {
  const current = readLearnedMechanics(campaignId);
  if (!mechanicId || current.includes(mechanicId)) return current;
  const next = [...current, mechanicId];
  try {
    localStorage.setItem(storageKey(campaignId), JSON.stringify(next));
    memory.delete(storageKey(campaignId));
  } catch { memory.set(storageKey(campaignId), next); }
  return next;
}

export function announceMechanic(mechanicId) {
  if (!mechanicId || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('game-mechanic', { detail: mechanicId }));
}
