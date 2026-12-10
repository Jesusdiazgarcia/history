const normalizeText = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .trim();

const collectText = (value) => {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(collectText).filter(Boolean).join(' ');
  if (!value || typeof value !== 'object') return '';
  return Object.values(value).map(collectText).filter(Boolean).join(' ');
};

const resultTitle = (entry, fallback) =>
  entry?.title ||
  entry?.name ||
  entry?.sessionTitle ||
  entry?.text ||
  entry?.from ||
  fallback;

export function searchCampaign(query, {
  characters = [],
  campaignState = {},
  privateCampaignState = {},
  includePrivate = false,
  limit = 30,
} = {}) {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) return [];

  const results = [];
  const add = (title, category, content, href) => {
    const searchable = normalizeText(content);
    if (!searchable.includes(normalizedQuery)) return;
    results.push({
      id: `${category}-${results.length}`,
      title,
      category,
      detail: String(content).replace(/\s+/g, ' ').trim().slice(0, 150),
      href,
    });
  };
  const addEntries = (items, category, href, prefix) => {
    if (!Array.isArray(items)) return;
    items.forEach((entry, index) => {
      const content = collectText(entry);
      add(resultTitle(entry, `${prefix} ${index + 1}`), category, content, href);
    });
  };

  characters.forEach((character) => {
    const content = collectText({
      name: character.name,
      class: character.class || character.clase,
      classLine: character.classLine || character.shortClass,
      race: character.race || character.raza,
      background: character.background || character.backgroundName,
      inventory: character.inventory,
      goals: character.goals,
    });
    add(character.name || 'Personaje', 'Personaje', content, `/hoja/${character.id}`);
  });

  const shared = campaignState && typeof campaignState === 'object' ? campaignState : {};
  const playerInfo = shared.playerInfo && typeof shared.playerInfo === 'object'
    ? shared.playerInfo
    : {};
  addEntries(playerInfo.playerQuests, 'Misión', '/mesa', 'Misión');
  addEntries(playerInfo.playerNpcs, 'PNJ', '/mesa', 'PNJ');
  addEntries(playerInfo.publishedRecaps, 'Resumen', '/mesa', 'Resumen');
  addEntries(playerInfo.campaignDecisions, 'Decisión', '/mesa', 'Decisión');
  addEntries(playerInfo.worldConsequences, 'Consecuencia', '/mesa', 'Consecuencia');
  add('Último resumen', 'Resumen', collectText(playerInfo.playerRecap), '/mesa');
  addEntries(shared.sharedJournal, 'Diario', '/mesa', 'Nota');
  addEntries(shared.lootOffers, 'Botín', '/mesa', 'Objeto');
  add('Tablero público', 'Tablero', collectText(playerInfo.playerBoard), '/mesa');
  add('Notas compartidas', 'Nota', collectText(shared.sharedNotes), '/mesa');

  if (includePrivate) {
    const privateState = privateCampaignState && typeof privateCampaignState === 'object'
      ? privateCampaignState
      : {};
    const topics = privateState.dmTopics && typeof privateState.dmTopics === 'object'
      ? privateState.dmTopics
      : {};
    const tools = privateState.dmTools && typeof privateState.dmTools === 'object'
      ? privateState.dmTools
      : {};
    addEntries(topics.quests, 'Misión privada', '/dm', 'Misión privada');
    addEntries(topics.npcs, 'PNJ privado', '/dm', 'PNJ privado');
    addEntries(topics.places, 'Lugar privado', '/dm', 'Lugar');
    addEntries(topics.sessionArchives, 'Archivo de sesión', '/dm', 'Sesión');
    addEntries(topics.session?.clues, 'Pista privada', '/dm', 'Pista');
    add('Preparación de sesión', 'Preparación privada', collectText(topics.sessionPrep), '/dm');
    add('Objetivos de sesión', 'Objetivo privado', collectText(topics.session?.objectives), '/dm');
    add('Notas de PNJ', 'Nota privada', collectText(topics.session?.npcNotes), '/dm');
    addEntries(tools.secretCards, 'Secreto del DM', '/dm', 'Secreto');
    addEntries(tools.relationships, 'Relación', '/dm', 'Relación');
    addEntries(tools.preparation, 'Preparación', '/dm', 'Preparación');
    addEntries(tools.scenes, 'Escena privada', '/dm?tool=escenas', 'Escena');
    addEntries(tools.clues, 'Pista', '/dm', 'Pista');
    addEntries(tools.traps, 'Trampa', '/dm', 'Trampa');
    addEntries(tools.timeline, 'Cronología', '/dm', 'Evento');
    addEntries(tools.templates, 'Plantilla', '/dm', 'Plantilla');
    addEntries(tools.challenges, 'Desafío', '/dm', 'Desafío');
    addEntries(tools.mapMarkers, 'Marcador', '/dm', 'Marcador');
    add('Nota rápida del DM', 'Nota privada', collectText(tools.quickNote), '/dm');
    [
      ['Abrir combate', 'Acceso directo', 'abrir combate iniciativa turnos', '/combate'],
      ['Proyectar la mesa', 'Acceso directo', 'abrir proyector escena pantalla pública', '/mesa?projector=1'],
      ['Abrir escenas', 'Acceso directo', 'abrir escenas timeline sesión', '/dm?tool=escenas'],
      ['Abrir preparación', 'Acceso directo', 'abrir preparación checklist sesión', '/dm?tool=preparacion'],
      ['Abrir encuentros', 'Acceso directo', 'abrir encuentros criaturas combate', '/dm?tool=encuentros'],
    ].forEach(([title, category, content, href]) => add(title, category, content, href));
  }

  return results.slice(0, Math.max(1, limit));
}
