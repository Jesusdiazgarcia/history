import { comparePending } from './syncStatus.js';

export function reconcileDmTopics(entry, remote, choices) {
  if (entry?.status !== 'pending') return { value: remote, conflicts: [], differences: [] };
  const pending = { baseSnapshot: entry.base, state: entry.value };
  const merged = comparePending('private', pending, remote, choices);
  if (!merged.conflicts.length) return merged;
  // Hasta la revisión se muestran las ediciones locales con los cambios compatibles.
  return {
    ...merged,
    value: comparePending('private', pending, remote, merged.differences.map(() => 'local')).value,
    alternative: merged.value,
    conflicts: entry.base ? merged.conflicts : ['legacy'],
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
