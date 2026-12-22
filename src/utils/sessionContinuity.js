const parseTime = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const archiveTime = (archive) =>
  parseTime(archive?.endedAt) ?? parseTime(archive?.savedAt) ?? parseTime(archive?.startedAt);

const sortArchivesLatestFirst = (archives) => {
  if (!Array.isArray(archives)) return [];
  return archives
    .filter((archive) => archive && typeof archive === 'object')
    .map((archive, index) => ({ archive, index, time: archiveTime(archive) }))
    .sort((a, b) => {
      if (a.time !== null && b.time !== null && a.time !== b.time) return b.time - a.time;
      if (a.time !== null && b.time === null) return -1;
      if (a.time === null && b.time !== null) return 1;
      return a.index - b.index;
    })
    .map(({ archive }) => archive);
};

export function buildSessionContinuityNotices(topics) {
  const source = topics && typeof topics === 'object' ? topics : {};
  const notices = [];
  const activeQuests = Array.isArray(source.quests)
    ? source.quests.filter((quest) => quest?.status === 'Activa')
    : [];
  const pendingClues = Array.isArray(source.session?.clues)
    ? source.session.clues.filter((clue) => typeof clue === 'string' && clue.trim())
    : [];
  // Solo miramos la sesión más reciente: si cerró sus pendientes, no resucitamos notas antiguas.
  const latestArchive = sortArchivesLatestFirst(source.sessionArchives)[0] || null;
  const latestPending = typeof latestArchive?.pending === 'string' ? latestArchive.pending.trim() : '';

  if (activeQuests.length) {
    notices.push({
      id: 'active-quests',
      text: `${activeQuests.length} misión${activeQuests.length === 1 ? '' : 'es'} activa${activeQuests.length === 1 ? '' : 's'} por continuar`,
      tab: 'quests',
    });
  }
  if (pendingClues.length) {
    notices.push({
      id: 'pending-clues',
      text: `${pendingClues.length} pista${pendingClues.length === 1 ? '' : 's'} privada${pendingClues.length === 1 ? '' : 's'} por revelar o revisar`,
      tab: 'session',
    });
  }
  if (latestPending) {
    notices.push({
      id: 'archive-pending',
      text: `Pendientes de «${latestArchive.title || 'la última sesión'}»: ${latestPending}`,
      tab: 'session',
    });
  }
  return notices;
}

export function buildSessionResumeBrief(topics) {
  const source = topics && typeof topics === 'object' ? topics : {};
  const latestFirst = sortArchivesLatestFirst(source.sessionArchives);
  const chronologicalArchives = [...latestFirst].reverse();
  const latestArchive = latestFirst[0] || null;
  const activeQuests = Array.isArray(source.quests)
    ? source.quests.filter((quest) => quest?.status === 'Activa')
    : [];
  const sessionObjectives = Array.isArray(source.session?.objectives)
    ? source.session.objectives.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
    : [];
  const privateClues = Array.isArray(source.session?.clues)
    ? source.session.clues.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean)
    : [];
  const pendingFromLatest = typeof latestArchive?.pending === 'string'
    ? latestArchive.pending.split('\n').map((line) => line.trim()).filter(Boolean)
    : [];
  const lastObjective =
    sessionObjectives[0] ||
    (typeof source.session?.objective === 'string' ? source.session.objective.trim() : '') ||
    (typeof source.playerRecap?.objective === 'string' ? source.playerRecap.objective.trim() : '') ||
    '';

  return {
    lastTitle: latestArchive?.title || source.session?.title || source.playerRecap?.sessionTitle || '',
    lastObjective,
    lastDecisions: typeof latestArchive?.decisions === 'string' ? latestArchive.decisions.trim() : '',
    pendingItems: pendingFromLatest,
    activeQuestsCount: activeQuests.length,
    privateCluesCount: privateClues.length,
    hasUndatedArchives: latestFirst.some((archive) => archiveTime(archive) === null),
    chronologicalArchives,
    latestArchive,
  };
}
