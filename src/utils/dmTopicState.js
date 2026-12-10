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
