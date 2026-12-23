const asLines = (value) =>
  Array.isArray(value)
    ? value.map((line) => (typeof line === 'string' ? line.trim() : '')).filter(Boolean)
    : [];

const normalizeText = (value) =>
  typeof value === 'string'
    ? value.trim().toLocaleLowerCase('es-ES').replace(/\s+/g, ' ')
    : '';

const parseTimestamp = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const getArchiveTimestamp = (archive) =>
  parseTimestamp(archive?.endedAt) ??
  parseTimestamp(archive?.savedAt) ??
  parseTimestamp(archive?.startedAt);

const dedupeStrings = (lines) => {
  const seen = new Set();
  const out = [];
  for (const line of lines) {
    const clean = typeof line === 'string' ? line.trim() : '';
    const key = normalizeText(clean);
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
};

const sortByTimestampAsc = (items, getTime) =>
  items
    .map((item, index) => ({ item, index, time: getTime(item) }))
    .sort((a, b) => {
      if (a.time !== null && b.time !== null && a.time !== b.time) return a.time - b.time;
      if (a.time !== null && b.time === null) return -1;
      if (a.time === null && b.time !== null) return 1;
      return b.index - a.index;
    })
    .map(({ item }) => item);

const formatAttendance = (present, absent) =>
  [
    present.length ? `Presentes: ${present.join(', ')}` : '',
    absent.length ? `Ausentes: ${absent.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

const formatCoinParts = (source = {}) =>
  [
    ['PO', source.po],
    ['PP', source.pp],
    ['PC', source.pc],
  ]
    .filter(([, amount]) => Number(amount) > 0)
    .map(([unit, amount]) => `${Number(amount)} ${unit}`);

const matchesSessionLabel = (rawLabel, session, sessionNumber) => {
  const label = normalizeText(rawLabel);
  if (!label || label === 'actual' || label === 'campaña') return null;
  const sessionTitle = normalizeText(session?.title);
  if (sessionTitle && label === sessionTitle) return true;
  if (sessionNumber > 0) {
    const numMatch = label.match(/^(?:#|sesi[oó]n\s*#?)(\d+)$/);
    if (numMatch) return Number(numMatch[1]) === sessionNumber;
  }
  return null;
};

const classifyItemForSession = (item, { sessionId, session, sessionNumber, windowStart, windowEnd, getTime }) => {
  if (item?.sessionId && sessionId) {
    return item.sessionId === sessionId ? 'session' : 'other';
  }
  const labelMatch = matchesSessionLabel(item?.session, session, sessionNumber);
  if (labelMatch === true) return 'session';
  if (labelMatch === false) return 'other';

  const timestamp = getTime(item);
  if (timestamp === null) return 'undated';
  if (windowStart !== null && timestamp < windowStart) return 'other';
  if (windowEnd !== null && timestamp > windowEnd) return 'other';
  if (windowStart !== null || windowEnd !== null) return 'session';
  return 'session';
};

const dedupeRecords = (items, keyFn) => {
  const seenIds = new Set();
  const seenKeys = new Set();
  const result = [];
  for (const item of items) {
    const id = typeof item?.id === 'string' && item.id.trim() ? item.id.trim() : '';
    const contentKey = keyFn(item);
    if ((id && seenIds.has(id)) || (contentKey && seenKeys.has(contentKey))) continue;
    if (id) seenIds.add(id);
    if (contentKey) seenKeys.add(contentKey);
    result.push(item);
  }
  return result;
};

const resolveAttendance = (session, topics, characters) => {
  const captured = Array.isArray(session?.attendees) && session.attendees.length > 0
    ? session.attendees
    : null;
  if (captured) {
    const present = captured.filter((entry) => entry && entry.present !== false && entry.name).map((entry) => entry.name);
    const absent = captured.filter((entry) => entry && entry.present === false && entry.name).map((entry) => entry.name);
    return {
      source: 'captured',
      present,
      absent,
      text: formatAttendance(present, absent),
    };
  }
  const attendance = topics?.attendance || {};
  const list = Array.isArray(characters) ? characters : [];
  const present = list.filter((character) => attendance[character.id] !== false).map((character) => character.name);
  const absent = list.filter((character) => attendance[character.id] === false).map((character) => character.name);
  return {
    source: 'current',
    present,
    absent,
    text: formatAttendance(present, absent),
  };
};

const summarizeEncounterRewards = (results) => {
  let xp = 0;
  let po = 0;
  let pp = 0;
  let pc = 0;
  let milestones = 0;
  const items = [];
  for (const result of results) {
    const rows = Array.isArray(result?.rows) ? result.rows : [];
    for (const row of rows) {
      if (Number(row?.xp) > 0) xp += Number(row.xp);
      if (Number(row?.po) > 0) po += Number(row.po);
      if (Number(row?.pp) > 0) pp += Number(row.pp);
      if (Number(row?.pc) > 0) pc += Number(row.pc);
      if (row?.milestone) milestones += 1;
      if (Array.isArray(row?.items)) {
        for (const item of row.items) {
          if (typeof item === 'string' && item.trim()) items.push(item.trim());
          else if (item && typeof item.name === 'string' && item.name.trim()) items.push(item.name.trim());
        }
      }
    }
  }
  const parts = [];
  if (xp > 0) parts.push(`${xp} PX`);
  if (milestones > 0) parts.push(`${milestones} hito${milestones === 1 ? '' : 's'}`);
  parts.push(...formatCoinParts({ po, pp, pc }));
  parts.push(...dedupeStrings(items));
  return { xp, po, pp, pc, milestones, items: dedupeStrings(items), text: parts.join(', ') };
};

export function formatPublicSharePreview(publicPreview) {
  if (!publicPreview || typeof publicPreview !== 'object') return '';
  const title = typeof publicPreview.sessionTitle === 'string' ? publicPreview.sessionTitle.trim() : '';
  const summary = typeof publicPreview.summary === 'string' ? publicPreview.summary.trim() : '';
  const rewards = typeof publicPreview.rewards === 'string' ? publicPreview.rewards.trim() : '';
  const sections = [];
  if (title) sections.push(title);
  if (summary) sections.push(summary);
  if (rewards) sections.push(`Recompensas confirmadas: ${rewards}`);
  return sections.join('\n\n');
}

export function formatPublicShareText(publicPreview, format = 'plain') {
  if (format !== 'discord') return formatPublicSharePreview(publicPreview);
  if (!publicPreview || typeof publicPreview !== 'object') return '';
  const title = typeof publicPreview.sessionTitle === 'string' ? publicPreview.sessionTitle.trim() : '';
  const summary = typeof publicPreview.summary === 'string' ? publicPreview.summary.trim() : '';
  const rewards = typeof publicPreview.rewards === 'string' ? publicPreview.rewards.trim() : '';
  const sections = [];
  if (title) sections.push(`**${title}**`);
  if (summary) {
    const formattedSummary = summary
      .split('\n')
      .map((line) => line.replace(/^\s*•\s*/, '- '))
      .join('\n');
    sections.push(formattedSummary);
  }
  if (rewards) sections.push(`**Recompensas confirmadas:** ${rewards}`);
  return sections.join('\n\n');
}

export function analyzeSessionWrapUp({ topics, characters, campaignState, sessionNumber }) {
  const safeTopics = topics && typeof topics === 'object' ? topics : {};
  const safeState = campaignState && typeof campaignState === 'object' ? campaignState : {};
  const recap = safeTopics.playerRecap && typeof safeTopics.playerRecap === 'object'
    ? safeTopics.playerRecap
    : {};
  const session = safeTopics.session && typeof safeTopics.session === 'object'
    ? safeTopics.session
    : {};
  const archives = Array.isArray(safeTopics.sessionArchives) ? safeTopics.sessionArchives : [];
  const publishedRecaps = Array.isArray(safeTopics.publishedRecaps) ? safeTopics.publishedRecaps : [];
  const allDecisions = Array.isArray(safeTopics.campaignDecisions)
    ? safeTopics.campaignDecisions.filter((item) => item && typeof item.text === 'string' && item.text.trim())
    : [];
  const allJournal = Array.isArray(safeState.sharedJournal)
    ? safeState.sharedJournal.filter((entry) => entry && typeof entry.text === 'string' && entry.text.trim())
    : [];
  const allEncounters = Array.isArray(safeState.encounterResults)
    ? safeState.encounterResults.filter((entry) => entry && typeof entry === 'object')
    : [];

  const resolvedNumber = Math.max(1, Number(sessionNumber) || archives.length + 1 || 1);
  const recapTitle = typeof recap.sessionTitle === 'string' ? recap.sessionTitle.trim() : '';
  const sessionTitle = (typeof session.title === 'string' && session.title.trim()) ||
    recapTitle ||
    `Sesión ${resolvedNumber}`;
  const recapSummary = typeof recap.summary === 'string' ? recap.summary.trim() : '';
  const recapRewards = typeof recap.rewards === 'string' ? recap.rewards.trim() : '';

  const previousArchiveTimes = archives
    .map(getArchiveTimestamp)
    .filter((value) => value !== null)
    .sort((a, b) => b - a);
  const previousEndedAt = previousArchiveTimes.length ? previousArchiveTimes[0] : null;
  const startedAt = parseTimestamp(session.startedAt);
  const endedAt = parseTimestamp(session.endedAt);
  const windowStart = startedAt ?? (previousEndedAt !== null ? previousEndedAt + 1 : null);
  const windowEnd = endedAt;
  const sessionId = typeof session.id === 'string' && session.id.trim() ? session.id.trim() : '';

  const hasSessionBoundaries = Boolean(
    sessionId ||
    startedAt !== null ||
    endedAt !== null ||
    session.status === 'active' ||
    (Array.isArray(session.attendees) && session.attendees.length > 0) ||
    archives.length > 0 ||
    allDecisions.length > 0 ||
    allEncounters.length > 0 ||
    allJournal.some((entry) => entry.sessionId || parseTimestamp(entry.createdAt) !== null),
  );

  const bounds = { sessionId, session, sessionNumber: resolvedNumber, windowStart, windowEnd };

  const publishedTexts = new Set(
    [recapSummary, ...publishedRecaps.map((item) => item?.summary)]
      .map(normalizeText)
      .filter(Boolean),
  );
  const isTextAlreadyPublished = (text) => {
    const normalized = normalizeText(text);
    if (!normalized) return false;
    for (const published of publishedTexts) {
      if (published === normalized || published.includes(normalized)) return true;
    }
    return false;
  };

  // Classify journal entries without slicing to 5 items.
  const journalSessionRaw = [];
  const journalOther = [];
  const journalUndated = [];
  for (const entry of allJournal) {
    const bucket = classifyItemForSession(entry, {
      ...bounds,
      getTime: (item) => parseTimestamp(item.createdAt),
    });
    if (bucket === 'undated' && hasSessionBoundaries) journalUndated.push(entry);
    else if (bucket === 'other') journalOther.push(entry);
    else journalSessionRaw.push(entry);
  }
  const sessionJournal = sortByTimestampAsc(
    dedupeRecords(journalSessionRaw, (item) => `${normalizeText(item.text)}|${parseTimestamp(item.createdAt) ?? ''}`),
    (item) => parseTimestamp(item.createdAt),
  );
  const undatedJournal = dedupeRecords(journalUndated, (item) => normalizeText(item.text));
  const newJournalEntries = sessionJournal.filter((entry) => !isTextAlreadyPublished(entry.text));
  const alreadyPublishedJournal = sessionJournal.filter((entry) => isTextAlreadyPublished(entry.text));

  // Classify decisions (private DM field).
  const decisionsSessionRaw = [];
  const decisionsUndated = [];
  for (const decision of allDecisions) {
    const bucket = classifyItemForSession(decision, {
      ...bounds,
      getTime: (item) => parseTimestamp(item.createdAt),
    });
    if (bucket === 'undated' && hasSessionBoundaries) decisionsUndated.push(decision);
    else if (bucket === 'session') decisionsSessionRaw.push(decision);
  }
  const sessionDecisions = sortByTimestampAsc(
    dedupeRecords(decisionsSessionRaw, (item) => `${normalizeText(item.text)}|${parseTimestamp(item.createdAt) ?? ''}`),
    (item) => parseTimestamp(item.createdAt),
  );
  const undatedDecisions = dedupeRecords(decisionsUndated, (item) => normalizeText(item.text));

  // Classify confirmed encounter rewards vs accumulated shared party loot.
  const encounterSessionRaw = [];
  const encounterUndated = [];
  for (const encounter of allEncounters) {
    const bucket = classifyItemForSession(encounter, {
      ...bounds,
      getTime: (item) => parseTimestamp(item.createdAt),
    });
    if (bucket === 'undated' && hasSessionBoundaries) encounterUndated.push(encounter);
    else if (bucket === 'session') encounterSessionRaw.push(encounter);
  }
  const sessionEncounters = sortByTimestampAsc(
    dedupeRecords(encounterSessionRaw, (item) => item.id || `${parseTimestamp(item.createdAt) ?? ''}|${JSON.stringify(item.rows || [])}`),
    (item) => parseTimestamp(item.createdAt),
  );
  const encounterRewardSummary = summarizeEncounterRewards(sessionEncounters);
  const confirmedParts = dedupeStrings([
    recapRewards,
    encounterRewardSummary.text,
  ]);
  const confirmedText = confirmedParts.join('\n');

  const sharedLoot = safeState.sharedPartyLoot && typeof safeState.sharedPartyLoot === 'object'
    ? safeState.sharedPartyLoot
    : {};
  const coinSummary = formatCoinParts(sharedLoot);
  const lootItems = asLines(sharedLoot.items);
  const poolContent = [...coinSummary, ...lootItems].join(', ');
  const accumulatedText = poolContent
    ? `Fondo común acumulado (no equivale a ganancia exclusiva de esta sesión): ${poolContent}`
    : '';
  const reliableMovements = sessionEncounters.length > 0 || Boolean(recapRewards);

  const attendance = resolveAttendance(session, safeTopics, characters);
  const objectives = dedupeStrings(asLines(session.objectives));
  const privateClues = dedupeStrings(asLines(session.clues));
  const pending = dedupeStrings([...objectives, ...privateClues]);

  const recapMatchesPrevious = Boolean(
    recapSummary && publishedRecaps.some(
      (item) => item?.id && normalizeText(item.summary) === normalizeText(recapSummary) &&
        normalizeText(item.sessionTitle) !== normalizeText(sessionTitle),
    ),
  );
  const publishedSummary = recapMatchesPrevious ? '' : recapSummary;

  const newFactLines = newJournalEntries.map((entry) => `• ${entry.text.trim()}`);
  const summaryLines = hasSessionBoundaries
    ? [publishedSummary, ...newFactLines].filter(Boolean)
    : [recapSummary, ...sessionJournal.map((entry) => `• ${entry.text.trim()}`)].filter(Boolean);

  const legacyRewardsText = poolContent ? `Botín compartido: ${poolContent}` : '';
  const draftRewards = hasSessionBoundaries
    ? [
        confirmedText ? `Recompensas confirmadas de la sesión: ${confirmedText}` : '',
        accumulatedText,
      ].filter(Boolean).join('\n')
    : [recapRewards, legacyRewardsText].filter(Boolean).join('\n');

  const draft = {
    title: hasSessionBoundaries ? sessionTitle : (recapTitle || `Sesión ${resolvedNumber}`),
    summary: summaryLines.join('\n\n'),
    decisions: sessionDecisions.map((item) => `• ${item.text.trim()}`).join('\n'),
    rewards: draftRewards,
    pending: pending.join('\n'),
    attendance: attendance.text,
  };

  const privatePreview = {
    title: draft.title,
    publishedSummary,
    newFacts: newJournalEntries.map((entry) => entry.text.trim()),
    alreadyPublishedCount: alreadyPublishedJournal.length,
    decisions: sessionDecisions.map((item) => item.text.trim()),
    pending: objectives,
    privateClues,
    confirmedRewards: confirmedText,
    accumulatedPoolLabel: accumulatedText,
    reliableMovements,
    attendance: attendance.text,
    attendanceSource: attendance.source,
    reviewCount: undatedJournal.length + undatedDecisions.length + encounterUndated.length,
  };

  const publicPreview = {
    sessionTitle: draft.title,
    summary: summaryLines.join('\n\n'),
    rewards: confirmedText,
    attendanceSummary: attendance.text,
  };

  return {
    draft,
    privatePreview,
    publicPreview,
    attendance,
    journal: {
      sessionEntries: sessionJournal,
      newEntries: newJournalEntries,
      alreadyPublishedEntries: alreadyPublishedJournal,
      otherSessionEntries: journalOther,
    },
    decisions: {
      sessionDecisions,
    },
    pending: objectives,
    privateClues,
    rewards: {
      confirmedText,
      confirmedTotals: encounterRewardSummary,
      accumulatedText,
      accumulatedPool: { po: Number(sharedLoot.po) || 0, pp: Number(sharedLoot.pp) || 0, pc: Number(sharedLoot.pc) || 0, items: lootItems },
      reliableMovements,
    },
    reviewItems: {
      undatedJournal,
      undatedDecisions,
      undatedEncounters: encounterUndated,
      hasRecapFromPreviousSession: recapMatchesPrevious,
    },
    hasSessionBoundaries,
  };
}

export function buildSessionArchiveDraft(params) {
  return analyzeSessionWrapUp(params).draft;
}
