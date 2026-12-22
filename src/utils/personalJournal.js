export const JOURNAL_CATEGORIES = {
  discovery: { label: 'Descubrimiento', icon: 'explore', tone: 'gold' },
  relationship: { label: 'Relación', icon: 'handshake', tone: 'magic' },
  event: { label: 'Acontecimiento', icon: 'auto_awesome', tone: 'hp' },
};

const MAX_ENTRIES = 100;

const textOf = (value) => (typeof value === 'string' ? value.trim() : '');

function journalCategory(tag) {
  if (tag === 'PNJ') return 'relationship';
  if (tag === 'Misión') return 'event';
  return 'discovery';
}

export function collectJournalEvents(campaignState = {}, publishedAt = new Date().toISOString()) {
  const events = [];
  const playerInfo = campaignState?.playerInfo && typeof campaignState.playerInfo === 'object'
    ? campaignState.playerInfo
    : {};
  const sharedJournal = Array.isArray(campaignState?.sharedJournal) ? campaignState.sharedJournal : [];

  sharedJournal.forEach((entry) => {
    const text = textOf(entry?.text);
    if (!text) return;
    const sourceId = `journal:${entry.id || `${entry.createdAt || ''}:${text}`}`;
    events.push({
      sourceId,
      category: journalCategory(entry.tag),
      title: entry.tag || 'Diario',
      text,
      createdAt: entry.createdAt || publishedAt,
    });
  });

  (Array.isArray(playerInfo.campaignDecisions) ? playerInfo.campaignDecisions : []).forEach((decision) => {
    const text = textOf(decision?.text);
    if (!text) return;
    events.push({
      sourceId: `decision:${decision.id || text}`,
      category: 'event',
      title: 'Decisión de la party',
      text,
      createdAt: decision.createdAt || publishedAt,
    });
  });

  (Array.isArray(playerInfo.worldConsequences) ? playerInfo.worldConsequences : []).forEach((item) => {
    const text = textOf(item?.text);
    if (!text) return;
    events.push({
      sourceId: `world:${item.id || text}`,
      category: 'event',
      title: 'Cambio en el mundo',
      text,
      createdAt: item.createdAt || publishedAt,
    });
  });

  (Array.isArray(playerInfo.playerNpcs) ? playerInfo.playerNpcs : []).forEach((npc) => {
    const name = textOf(npc?.name);
    if (!name) return;
    events.push({
      sourceId: `npc:${npc.id || name}:${npc.updatedAt || ''}`,
      category: 'relationship',
      title: `Conociste a ${name}`,
      text: textOf(npc.description) || 'Personaje conocido en la campaña.',
      createdAt: npc.updatedAt || publishedAt,
    });
  });

  const board = playerInfo.playerBoard && typeof playerInfo.playerBoard === 'object'
    ? playerInfo.playerBoard
    : {};
  (Array.isArray(board.clues) ? board.clues : []).forEach((clue) => {
    const text = textOf(clue);
    if (!text) return;
    events.push({
      sourceId: `clue:${text}`,
      category: 'discovery',
      title: 'Pista descubierta',
      text,
      createdAt: publishedAt,
    });
  });
  const sceneTitle = textOf(board.sceneTitle);
  if (sceneTitle) {
    events.push({
      sourceId: `scene:${board.sceneId || sceneTitle}`,
      category: 'discovery',
      title: `Escena: ${sceneTitle}`,
      text: textOf(board.sceneText) || 'Nueva escena presenciada.',
      createdAt: publishedAt,
    });
  }

  return events;
}

export function recentJournalEntries(entries) {
  const seen = new Set();
  return entries.filter(entry => {
    if (!entry?.sourceId || seen.has(entry.sourceId)) return false;
    seen.add(entry.sourceId);
    return true;
  }).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, MAX_ENTRIES);
}

// Solo las publicaciones nuevas cuentan para la asistencia de este momento.
// Hidratar una campaña o volver a la mesa no debe reproducir su historial.
export function syncPersonalJournals(campaignState, characterIds, previous, publishedAt = new Date().toISOString()) {
  const current = campaignState?.personalJournals &&
    typeof campaignState.personalJournals === 'object' &&
    !Array.isArray(campaignState.personalJournals)
    ? campaignState.personalJournals
    : {};
  const before = new Map(collectJournalEvents(previous, publishedAt).map(event => [event.sourceId, event]));
  const events = collectJournalEvents(campaignState, publishedAt).filter(event => {
    const prior = before.get(event.sourceId);
    return !prior || prior.text !== event.text || prior.title !== event.title || prior.category !== event.category;
  });
  if (!events.length) return current;
  let next = current;
  for (const characterId of new Set(characterIds)) {
    if (!characterId || campaignState.playerInfo?.attendance?.[characterId] === false) continue;
    const list = Array.isArray(current[characterId]) ? current[characterId] : [];
    const stored = new Map(list.map(entry => [entry.sourceId, entry]));
    const additions = events.map(event => {
      const prior = stored.get(event.sourceId);
      if (prior && prior.text === event.text && prior.title === event.title && prior.category === event.category) return prior;
      return { ...event, id: prior?.id || 'pj:' + characterId + ':' + event.sourceId, createdAt: prior?.createdAt || event.createdAt };
    });
    const recent = recentJournalEntries([...additions, ...list]);
    if (recent.length === list.length && recent.every((entry, index) => entry === list[index])) continue;
    if (next === current) next = { ...current };
    next[characterId] = recent;
  }
  return next;
}

export function recordJournalChanges(previous, next, roster, publishedAt) {
  const oldInfo = previous.playerInfo;
  const info = next.playerInfo;
  if (previous.sharedJournal === next.sharedJournal &&
      ['campaignDecisions', 'worldConsequences', 'playerNpcs', 'playerBoard'].every(key => oldInfo?.[key] === info?.[key])) return next;
  const journals = syncPersonalJournals(next, roster.map(hero => hero.id), previous, publishedAt);
  return journals === next.personalJournals || !Object.keys(journals).length ? next : { ...next, personalJournals: journals };
}

const normalizeSearch = (value) =>
  textOf(value)
    .toLocaleLowerCase('es-ES')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');

const uniqueStrings = (values) => {
  const seen = new Set();
  const out = [];
  for (const value of values) {
    const clean = textOf(value);
    const key = normalizeSearch(clean);
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
};

/**
 * Extrae únicamente referencias públicas ya conocidas por los jugadores
 * (sesiones publicadas, misiones compartidas, PNJ conocidos y lugares/escenas públicos).
 * Nunca lee datos privados del DM.
 */
export function buildJournalKnownReferences(campaignState = {}) {
  const info = campaignState?.playerInfo && typeof campaignState.playerInfo === 'object'
    ? campaignState.playerInfo
    : {};
  const sharedJournal = Array.isArray(campaignState?.sharedJournal) ? campaignState.sharedJournal : [];
  const publishedRecaps = Array.isArray(info.publishedRecaps) ? info.publishedRecaps : [];
  const quests = Array.isArray(info.playerQuests) ? info.playerQuests : [];
  const npcs = Array.isArray(info.playerNpcs) ? info.playerNpcs : [];
  const board = info.playerBoard && typeof info.playerBoard === 'object' ? info.playerBoard : {};
  const recap = info.playerRecap && typeof info.playerRecap === 'object' ? info.playerRecap : {};

  return {
    sessions: uniqueStrings([
      recap.sessionTitle,
      ...publishedRecaps.map((item) => item?.sessionTitle || item?.title),
      ...sharedJournal.map((item) => item?.session),
    ]),
    quests: uniqueStrings(quests.map((item) => item?.title)),
    characters: uniqueStrings(npcs.map((item) => item?.name)),
    places: uniqueStrings([
      board.sceneTitle,
      ...sharedJournal
        .filter((item) => item?.tag === 'Lugar')
        .map((item) => String(item?.text || '').split(/[.,:;\n]/)[0]),
    ]),
  };
}

export function matchJournalEntryReferences(entry, refs = {}) {
  const haystack = normalizeSearch([entry?.title, entry?.text, entry?.session].filter(Boolean).join(' '));
  if (!haystack) return [];
  const matches = [];
  const addMatches = (kind, label, list) => {
    for (const item of Array.isArray(list) ? list : []) {
      const needle = normalizeSearch(item);
      if (needle.length >= 3 && haystack.includes(needle)) {
        matches.push({ kind, label, value: item });
      }
    }
  };
  addMatches('session', 'Sesión', refs.sessions);
  addMatches('quest', 'Misión', refs.quests);
  addMatches('character', 'PNJ', refs.characters);
  addMatches('place', 'Lugar', refs.places);
  return matches.slice(0, 4);
}

export function filterJournalEntries(entries, { category = 'all', query = '', reference = '' } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const q = normalizeSearch(query);
  const ref = normalizeSearch(reference);
  return list.filter((entry) => {
    if (category !== 'all' && entry?.category !== category) return false;
    const haystack = normalizeSearch([entry?.title, entry?.text, entry?.session].filter(Boolean).join(' '));
    if (q && !haystack.includes(q)) return false;
    if (ref && !haystack.includes(ref)) return false;
    return true;
  });
}
