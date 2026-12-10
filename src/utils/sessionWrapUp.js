const asLines = (value) =>
  Array.isArray(value) ? value.filter((line) => typeof line === 'string' && line.trim()) : [];

export function buildSessionArchiveDraft({ topics, characters, campaignState, sessionNumber }) {
  const recap = topics?.playerRecap || {};
  const session = topics?.session || {};
  const recapTitle = typeof recap.sessionTitle === 'string' ? recap.sessionTitle.trim() : '';
  const recapSummary = typeof recap.summary === 'string' ? recap.summary.trim() : '';
  const recapRewards = typeof recap.rewards === 'string' ? recap.rewards.trim() : '';
  const journal = Array.isArray(campaignState?.sharedJournal)
    ? campaignState.sharedJournal.filter((entry) => entry && typeof entry.text === 'string')
    : [];
  const recentJournal = journal
    .slice(0, 5)
    .reverse()
    .map((entry) => `• ${entry.text.trim()}`)
    .filter((line) => line.length > 2);
  const attendance = topics?.attendance || {};
  const present = characters
    .filter((character) => attendance[character.id] !== false)
    .map((character) => character.name);
  const absent = characters
    .filter((character) => attendance[character.id] === false)
    .map((character) => character.name);
  const sharedLoot = campaignState?.sharedPartyLoot || {};
  const coinSummary = [
    ['PO', sharedLoot.po],
    ['PP', sharedLoot.pp],
    ['PC', sharedLoot.pc],
  ]
    .filter(([, amount]) => Number(amount) > 0)
    .map(([unit, amount]) => `${Number(amount)} ${unit}`);
  const lootItems = Array.isArray(sharedLoot.items)
    ? sharedLoot.items.filter((item) => typeof item === 'string' && item.trim())
    : [];
  const lootSummary = [
    recapRewards,
    coinSummary.length || lootItems.length
      ? `Botín compartido: ${[...coinSummary, ...lootItems].join(', ')}`
      : '',
  ].filter(Boolean);

  return {
    title: recapTitle || `Sesión ${Math.max(1, Number(sessionNumber) || 1)}`,
    summary: [recapSummary, ...recentJournal].filter(Boolean).join('\n\n'),
    decisions: '',
    rewards: lootSummary.join('\n'),
    pending: [...asLines(session.objectives), ...asLines(session.clues)].join('\n'),
    attendance: [
      present.length ? `Presentes: ${present.join(', ')}` : '',
      absent.length ? `Ausentes: ${absent.join(', ')}` : '',
    ].filter(Boolean).join('\n'),
  };
}
