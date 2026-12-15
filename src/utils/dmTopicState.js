import { mergeSyncValues } from './syncStatus.js';

export function reconcileDmTopics(entry, remote) {
  if (entry?.status !== 'pending') return { value: remote, conflicts: [] };
  // Las copias antiguas no tienen una base fiable. Requieren una decisión explícita.
  if (!entry.base) return { value: entry.value, conflicts: ['legacy'], alternative: remote };
  const merged = mergeSyncValues(entry.base, entry.value, remote);
  if (!merged.conflicts.length) return merged;
  return {
    value: mergeSyncValues(entry.base, remote, entry.value).value,
    alternative: merged.value,
    conflicts: merged.conflicts,
  };
}

export const PUBLIC_DM_TOPIC_KEYS = [
  'attendance',
  'playerRecap',
  'playerBoard',
  'playerQuests',
  'playerNpcs',
  'publishedRecaps',
  'campaignDecisions',
  'worldConsequences',
];

export function splitDmTopics(topics) {
  const source = topics && typeof topics === 'object' && !Array.isArray(topics) ? topics : {};
  const publicTopics = Object.fromEntries(
    PUBLIC_DM_TOPIC_KEYS.map((key) => [key, source[key]]),
  );
  const privateTopics = { ...source };
  PUBLIC_DM_TOPIC_KEYS.forEach((key) => delete privateTopics[key]);
  return { privateTopics, publicTopics };
}
