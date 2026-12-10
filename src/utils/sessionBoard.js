export function createLiveTableSnapshot({
  entries,
  activeId,
  round,
  nameOf,
  showInitiative = true,
  showHealth = true,
  showConditions = true,
  showHeroEffects = false,
}) {
  if (!Array.isArray(entries) || !activeId) return null;
  const activeIndex = entries.findIndex((entry) => entry.id === activeId);
  if (activeIndex < 0 || entries.length === 0) return null;

  const enemyLabels = new Map();
  let enemyCount = 0;
  entries.forEach((entry) => {
    if (entry.kind !== 'hero') enemyLabels.set(entry.id, `Enemigo ${++enemyCount}`);
  });
  const publicEntry = (entry) => ({
    id: entry.id,
    kind: entry.kind === 'hero' ? 'hero' : 'enemy',
    characterId: entry.kind === 'hero' ? entry.charId : null,
    name: entry.kind === 'hero' ? nameOf(entry) : enemyLabels.get(entry.id),
    initiative: showInitiative ? Number(entry.init) || 0 : null,
    active: entry.id === activeId,
    effects: entry.kind === 'hero' && showHeroEffects && Array.isArray(entry.effects)
      ? entry.effects
        .filter((effect) => effect && typeof effect.name === 'string')
        .map((effect) => ({
          id: effect.id,
          name: effect.name,
          remainingTurns: Number.isFinite(Number(effect.remainingTurns))
            ? Number(effect.remainingTurns)
            : null,
        }))
      : [],
  });
  const turns = Array.from({ length: Math.min(entries.length, 3) }, (_, offset) =>
    publicEntry(entries[(activeIndex + offset) % entries.length]),
  );
  const active = turns[0];

  return {
    round: Math.max(1, Number(round) || 1),
    activeCharacterId: active.characterId,
    activeName: active.name,
    activeKind: active.kind,
    turns,
    showInitiative,
    showHealth,
    showConditions,
    showHeroEffects,
    updatedAt: new Date().toISOString(),
  };
}

export function revealPendingClue(session, playerBoard, clueIndex) {
  const privateClues = Array.isArray(session?.clues) ? session.clues : [];
  const clue = privateClues[clueIndex];
  if (typeof clue !== 'string' || !clue.trim()) return null;

  const publicClues = Array.isArray(playerBoard?.clues) ? playerBoard.clues : [];
  return {
    session: {
      ...session,
      clues: privateClues.filter((_, index) => index !== clueIndex),
    },
    playerBoard: {
      ...playerBoard,
      clues: publicClues.includes(clue) ? publicClues : [...publicClues, clue],
    },
  };
}

export function normalizePlayerPoll(poll) {
  if (!poll || typeof poll !== 'object') return null;
  const question = typeof poll.question === 'string' ? poll.question.trim() : '';
  const options = Array.isArray(poll.options)
    ? poll.options
      .filter((option) => option && typeof option.id === 'string' && typeof option.label === 'string')
      .map((option) => ({ id: option.id, label: option.label.trim() }))
      .filter((option) => option.label)
    : [];
  if (!question || options.length < 2) return null;

  const allowedOptions = new Set(options.map((option) => option.id));
  const votes = Object.fromEntries(
    Object.entries(poll.votes || {}).filter(
      ([characterId, optionId]) =>
        characterId && typeof optionId === 'string' && allowedOptions.has(optionId),
    ),
  );

  return { ...poll, question, options, votes };
}

export function recordPlayerVote(poll, characterId, optionId) {
  const normalized = normalizePlayerPoll(poll);
  if (!normalized || !characterId || !normalized.options.some((option) => option.id === optionId)) {
    return normalized;
  }
  return {
    ...normalized,
    votes: { ...normalized.votes, [characterId]: optionId },
  };
}

export function countPlayerPollVotes(poll) {
  const normalized = normalizePlayerPoll(poll);
  if (!normalized) return {};
  return normalized.options.reduce((counts, option) => ({
    ...counts,
    [option.id]: Object.values(normalized.votes).filter((vote) => vote === option.id).length,
  }), {});
}
