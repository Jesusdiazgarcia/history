
const MAX_HEADING_LENGTH = 70;

const cleanLine = (line) => line.replace(/\s+/g, ' ').trim();

const isPageNumber = (line) => /^\d{1,4}$/.test(line);

const joinHyphenated = (text) => text.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2');

const HEADING_START =
  /^(cap[ií]tulo|chapter|escena|scene|parte|part|acto|act|ap[eé]ndice|appendix|secci[oó]n|section|pr[oó]logo|prologue|ep[ií]logo|epilogue|aventura|adventure|encuentro|encounter|recompensas?|rewards?|tesoro|treasure|bot[ií]n|pnjs?|npcs?|personajes?|characters?|lugares?|locations?|monstruos?|monsters?|criaturas?|creatures?)\b/i;

const isHeading = (line) => {
  if (!line || line.length > MAX_HEADING_LENGTH) return false;
  if (line.length < 3) return false;
  if (/\.{4,}|…{2,}/.test(line)) return false;
  if (/^(?:CA|PG|AC|HP|clase de armadura|puntos de golpe|velocidad|armor class|hit points|speed)\s*:?\s*\d/i.test(line)) return false;
  if (/^(?:escena|scene|encuentro|encounter|sala|room)\s+\d+.*:$/i.test(line)) return true;
  if (/[.:;,]$/.test(line)) return false;
  if (HEADING_START.test(line) && /^[A-ZÁÉÍÓÚÑÜ]/.test(line)) return true;
  if (/^\d+[.)]\s+\S/.test(line)) return true;
  if (/^[IVXLC]+[.)]\s+\S/.test(line)) return true;
  const letters = line.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
  if (letters.length >= 3 && line === line.toUpperCase()) return true;
  const words = line.split(/\s+/).filter(Boolean);
  return words.length <= 9 && /^[A-ZÁÉÍÓÚÑÜ]/.test(line) && !/[.!?]$/.test(line);
};

const sectionType = (heading) => {
  const text = heading.toLowerCase();
  if (/(pnj|personaje|npc|aliado|enemigo|villano|monstruo|monster|criatura|creature)/.test(text)) return 'pnj';
  if (/(recompensa|reward|tesoro|treasure|bot[ií]n|premio|objeto)/.test(text)) return 'recompensa';
  if (/(escena|scene|encuentro|encounter|combate|combat|lugar|location|sala|room|mapa|map|aventura|adventure|cap[ií]tulo|chapter)/.test(text)) return 'escena';
  return 'otro';
};

const newSection = (heading, type) => ({
  heading,
  type,
  paragraphs: [],
});

/**
 * Lee el texto de un PDF y devuelve las secciones de campaña.
 * onProgress recibe (página actual, total de páginas).
 */
export async function extractPdfText(file, onProgress) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  try {
    return await readPdfPages(await task.promise, onProgress);
  } finally {
    await task.destroy();
  }
}

export async function readPdfPages(doc, onProgress) {
  const pages = [];

  for (let index = 1; index <= doc.numPages; index += 1) {
    const page = await doc.getPage(index);
    const content = await page.getTextContent();
    const lines = [];
    let line = '';
    let lastY = null;

    content.items.forEach((item) => {
      if (typeof item.str !== 'string') return;
      const y = Array.isArray(item.transform) ? item.transform[5] : null;
      if (line && lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
        lines.push(line);
        line = '';
      }
      line += item.str;
      if (item.hasEOL) {
        lines.push(line);
        line = '';
      }
      lastY = y;
    });
    if (line) lines.push(line);
    pages.push(lines.join('\n'));
    onProgress?.(index, doc.numPages);
  }

  return { text: pages.join('\n\n'), pages: doc.numPages, pageTexts: pages };
}

/**
 * Ordena el texto en secciones: títulos, escenas, PNJ y recompensas.
 */
export function formatCampaignSections(rawText) {
  const text = joinHyphenated(String(rawText || '').replace(/\r\n?/g, '\n'));
  const lines = text.split('\n').map(cleanLine);
  const sections = [];
  let current = null;
  let paragraph = [];

  const ensureCurrent = () => {
    if (!current) {
      current = newSection('Contenido', 'otro');
      sections.push(current);
    }
  };
  const flushParagraph = () => {
    if (!paragraph.length) return;
    ensureCurrent();
    current.paragraphs.push(paragraph.join(' '));
    paragraph = [];
  };

  lines.forEach((line, index) => {
    if (!line || isPageNumber(line)) {
      flushParagraph();
      return;
    }
    const isolatedTitle = !lines[index - 1] && !lines[index + 1];
    const explicitHeading = /^(?:sala|room)\s+\d+/i.test(line) || HEADING_START.test(line) || line === line.toUpperCase() || /^(?:\d+|[IVXLC]+)[.)]\s+/.test(line);
    if (isHeading(line) && (isolatedTitle || explicitHeading)) {
      flushParagraph();
      current = newSection(line, sectionType(line));
      sections.push(current);
      return;
    }
    paragraph.push(line);
  });
  flushParagraph();

  const cleaned = sections
    .map((section) => ({
      ...section,
      paragraphs: section.paragraphs.filter((paragraph) => paragraph.length > 1),
    }))
    .filter((section) => section.paragraphs.length > 0 || section.heading !== 'Contenido')
    .map((section, index) => ({ id: `sec-${index + 1}`, ...section }));

  return {
    title: cleaned[0]?.heading || 'Documento',
    sections: cleaned,
    counts: cleaned.reduce(
      (totals, section) => ({ ...totals, [section.type]: (totals[section.type] || 0) + 1 }),
      {},
    ),
  };
}

const statSubheading = /^(?:acciones(?: legendarias| adicionales| de guarida)?|acciones? bonus|reacciones|rasgos|habilidades|atributos|características|actions|bonus actions|reactions|traits|(?:fue|str)\s+(?:des|dex)\s+con\b.*)$/i;

export function groupStatBlocks(blocks) {
  const result = [];
  for (const block of blocks) {
    const previous = result.at(-1);
    if (previous && statSubheading.test(cleanLine(block.title).replace(/:$/, ''))) {
      previous.details.push(block.title, ...block.details);
    } else {
      result.push({ ...block, details: [...block.details] });
    }
  }
  return result;
}

const armor = /^(?:clase de armadura|armor class|CA|AC)\s*:?\s*\d/i;
const creatureType = /\b(?:diminut[ao]|pequeñ[ao]|median[ao]|grande|enorme|gargantuesc[ao]|tiny|small|medium|large|huge|gargantuan)\b/i;

function parseCreatures(text) {
  const lines = String(text || '').split(/\r?\n/).map(cleanLine);
  const starts = [];
  const above = index => {
    while (index >= 0 && !lines[index]) index--;
    return index;
  };
  for (let i = 0; i < lines.length; i++) {
    if (!armor.test(lines[i])) continue;
    const type = above(i - 1);
    const typed = creatureType.test(lines[type]) && /,|humanoid|bestia|beast|drag[oó]n|monstruosidad|undead/i.test(lines[type]);
    const end = typed ? above(type - 1) : type;
    let start = end;
    while (start > 0 && end - start < 2 && lines[start - 1] &&
      /^(?:\(|polimorfizad[ao]$|reducid[ao]$|modificad[ao]$)/i.test(lines[start]) &&
      !armor.test(lines[start - 1])) start--;
    const title = lines.slice(start, end + 1).join(' ');
    const named = start >= 0 && /^[A-ZÁÉÍÓÚÑÜ]/.test(title) && title.length <= 90 &&
      !/[.;:]$/.test(title) && !armor.test(title) && !statSubheading.test(title);
    const body = named ? end + 1 : typed ? type : i;
    starts.push({ start: named ? start : body, body, title: named ? title : 'Ficha ' + (starts.length + 1) });
  }
  if (!starts.length) return null;
  return {
    intro: lines.slice(0, starts[0].start).join('\n').trim(),
    blocks: starts.map(({ title, body }, i) => ({
      id: 'stat-' + i, title, details: lines.slice(body, starts[i + 1]?.start).filter(Boolean),
    })),
  };
}

const reference = /^(?:resumen|sinopsis|usando esta aventura|cómo (?:usar|dirigir)|ganchos de aventura|instrucciones|cr[eé]ditos?|agradecimientos|credits?|acknowledg(?:e)?ments|using this adventure|summary|adventure hooks|roleplay|índice|table of contents|copyright)\b/i;
const privateCue = /\b(?:solo (?:para (?:el )?)?(?:DM|DJ|director)|notas? (?:del|para el) (?:DM|DJ|director)|secretos?(?=\s*:)|para (?:el )?(?:DM|DJ|director)\s*(?=:)|DM only|GM only|(?:DM|GM) notes|informaci[oó]n secreta)\b/i;

export function readingChunks(text) {
  const parts = [];
  let rest = text.trim();
  while (rest.length > 480) {
    const head = rest.slice(0, 480);
    const sentence = Math.max(...['. ', '! ', '? '].map(mark => head.lastIndexOf(mark))) + 1;
    const space = head.lastIndexOf(' ');
    const cut = sentence > 180 ? sentence : space > 0 ? space : 480;
    parts.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) parts.push(rest);
  return parts;
}

const firstUsableParagraph = (sections) => sections
  .flatMap((section) => section.paragraphs)
  .find((paragraph) => paragraph.length > 50) || '';

/**
 * Convierte un PDF de aventura y otro de estadísticas en una guía breve para el DM.
 * No inventa contenido: resume y ordena los fragmentos extraídos de ambos documentos.
 */
export function buildAdventureDmGuide(adventureText, statsText, previous = null, pageTexts = []) {
  const adventure = formatCampaignSections(adventureText);
  const stats = formatCampaignSections(statsText);
  const sceneSections = [];
  for (const section of adventure.sections) {
    if (/^roleplay\b/i.test(section.heading)) {
      sceneSections.at(-1)?.privateNotes.push(section.heading, ...section.paragraphs);
      continue;
    }
    if (!section.paragraphs.length || section.type === 'recompensa' || reference.test(section.heading)) continue;
    if (privateCue.test(section.heading) || /^secretos?$/i.test(section.heading)) {
      sceneSections.at(-1)?.privateNotes.push(...section.paragraphs);
      continue;
    }
    sceneSections.push({ ...section, privateNotes: [] });
  }
  const creatures = parseCreatures(statsText);
  const oldScenes = [...(previous?.scenes || [])];
  const statSections = stats.sections;

  return {
    title: adventure.title,
    opening: firstUsableParagraph(adventure.sections),
    version: 4,
    mapLines: pageTexts.flatMap((page, i) => page.split('\n')
      .filter(line => /\b(?:mapas?|planos?|maps?)\b/i.test(line))
      .map(line => ({ page: i + 1, line: cleanLine(line) }))),
    encounterNotes: creatures?.intro || '',
    scenes: sceneSections.map((section, index) => {
      const match = oldScenes.findIndex(s => s.title === section.heading);
      const old = match < 0 ? null : oldScenes.splice(match, 1)[0];
      const notes = [];
      const passages = [];
      for (const [i, paragraph] of section.paragraphs.entries()) {
        const readAloud = /^(?:lee(?:r)? en voz alta|texto para (?:los )?jugadores|read aloud)\s*:\s*/i;
        if (i && !readAloud.test(paragraph)) { notes.push(paragraph); continue; }
        const content = paragraph.replace(readAloud, '');
        const split = content.search(privateCue);
        if (split >= 0) notes.push(content.slice(split));
        passages.push(...readingChunks(split < 0 ? content : content.slice(0, split)));
      }
      notes.push(...section.privateNotes);
      return {
        id: old?.id || 'scene-' + index + '-' + section.id,
        sectionId: section.id,
        title: section.heading, narration: passages[0] || '', passages,
        notes: notes.flatMap(readingChunks), type: section.type,
      };
    }),
    statBlocks: creatures?.blocks || groupStatBlocks(statSections.map((section, index) => ({
      id: `stat-${index}-${section.id}`,
      title: section.heading,
      details: section.paragraphs,
    }))).filter((block) => block.details.length),
    rewards: adventure.sections.filter((section) => section.type === 'recompensa'),
    sourceCounts: {
      adventureSections: adventure.sections.length,
      statSections: stats.sections.length,
    },
  };
}
