import { layoutPdfItems } from './pdfLayout.js';
import { words } from './sceneGuide.js';

const MAX_HEADING_LENGTH = 70;

const cleanLine = (line) => line.replace(/[-–—_]{8,}/g, ' ').replace(/\s+/g, ' ').trim();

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

const reference = /^(?:resumen|sinopsis|usando esta aventura|cómo (?:usar|dirigir)|ganchos de aventura|instrucciones|cr[eé]ditos?|agradecimientos|credits?|acknowledg(?:e)?ments|using this adventure|summary|adventure hooks|roleplay|índice|table of contents|copyright)\b/i;
const privateCue = /\b(?:solo (?:para (?:el )?)?(?:DM|DJ|director)|notas? (?:del|para el) (?:DM|DJ|director)|secretos?(?=\s*:)|para (?:el )?(?:DM|DJ|director)\s*(?=:)|DM only|GM only|(?:DM|GM) notes|informaci[oó]n secreta)\b/i;

const readAloud = /^(?:lee(?:r)? en voz alta|texto para (?:los )?jugadores|read aloud)\s*:\s*/i;

const barePrivateLine = (line) => {
  const trimmed = line.replace(/[:：]\s*$/, '').trim();
  return /^(?:solo (?:para (?:el )?)?(?:dm|dj|director)|notas? (?:del|para el) (?:dm|dj|director)|secretos?|para (?:el )?(?:dm|dj|director)|dm only|gm only|(?:dm|gm) notes|informaci[oó]n secreta)$/i.test(trimmed);
};

// Un límite narrativo fiable: título explícito de sección o numeración.
// Un encabezado inferido, una línea en blanco o un salto de página no cierran
// un bloque privado.
const publicBoundary = (line) =>
  /^(?:sala|room)\s+\d+/i.test(line) ||
  ((HEADING_START.test(line) || reference.test(line)) && /^[A-ZÁÉÍÓÚÑÜ]/.test(line)) ||
  /^(?:\d+|[IVXLC]+)[.)]\s+\S/.test(line) ||
  readAloud.test(line);

const splitPrivateText = (text) => {
  const index = text.search(privateCue);
  if (index < 0) return { publicText: text, privateText: '' };
  return {
    publicText: text.slice(0, index).trim(),
    privateText: text.slice(index).trim(),
  };
};

/**
 * Lee el texto de un PDF y devuelve las secciones de campaña.
 * onProgress recibe (página actual, total de páginas).
 */
export async function extractPdfText(file, onProgress, { signal, language, ocr = true } = {}) {
  const pdfjs = await import('pdfjs-dist');
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const data = new Uint8Array(await file.arrayBuffer());
  signal?.throwIfAborted();
  const task = pdfjs.getDocument({ data });
  let engine;
  const recognize = async page => {
    if (!engine) {
      const { openOcr } = await import('./pdfOcr');
      engine = await openOcr(language, signal);
    }
    signal?.throwIfAborted();
    return engine.recognize(page, signal);
  };
  const imageOps = [
    pdfjs.OPS?.paintImageXObject,
    pdfjs.OPS?.paintInlineImageXObject,
    pdfjs.OPS?.paintImageMaskXObject,
  ].filter(value => Number.isFinite(value));
  const pageInfo = async page => {
    if (!page?.getOperatorList || !imageOps.length) return { images: 0, ops: 0 };
    const list = await page.getOperatorList();
    const images = (list.fnArray || []).filter(fn => imageOps.includes(fn)).length;
    return { images, ops: list.fnArray?.length || 0 };
  };
  try {
    return await readPdfPages(await task.promise, onProgress, {
      signal, recognize: ocr && recognize, pageInfo,
    });
  } finally {
    try {
      await engine?.close();
    } finally {
      await task.destroy();
    }
  }
}

const letters = text => (text.match(/\p{L}/gu) || []).length;

const damagedText = text => (String(text || '').match(/[�\uFFFD]/g) || []).length > 2;

function nativeMetrics(items, viewport) {
  const parts = items.filter(item => item.str?.trim());
  if (!parts.length) return { lines: 0, coverage: 0, minY: 1, maxY: 0 };
  const height = viewport?.height || Math.max(...parts.map(item => Math.abs(item.transform?.[5] || 0))) || 1;
  const ys = parts.map(item => {
    const [, , , , px, py] = item.transform || [0, 0, 0, 0, 0, 0];
    return viewport?.convertToViewportPoint
      ? viewport.convertToViewportPoint(px, py)[1] / height
      : Math.max(0, Math.min(1, (-py + (viewport?.height || 0)) / height));
  });
  const bands = new Set(ys.map(y => Math.min(9, Math.max(0, Math.floor(y * 10)))));
  return {
    lines: parts.length,
    coverage: bands.size / 10,
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
}

function combineMixed(nativeText, scan, metrics) {
  const nativeLines = nativeText.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const nativeNorm = nativeLines.map(words).filter(value => value.length >= 4);
  const scanLines = String(scan.text || '').split(/\n+/).map(line => line.trim()).filter(Boolean);
  const kept = scanLines.filter(line => {
    const norm = words(line);
    if (!norm) return false;
    return !nativeNorm.some(n => n === norm ||
      (n.length >= 8 && (norm.includes(n) || n.includes(norm))));
  });
  if (!kept.length) return nativeText;
  const keptText = kept.join('\n');
  // Ordena por posición cuando el OCR informa coordenadas normalizadas.
  if (Array.isArray(scan.lines) && scan.lines.length) {
    const positions = new Map();
    for (const line of scan.lines) {
      const key = words(line.text);
      if (key && !positions.has(key)) positions.set(key, line);
    }
    const before = [];
    const after = [];
    for (const line of kept) {
      const position = positions.get(words(line));
      if (position && position.y < metrics.minY) before.push(line);
      else after.push(line);
    }
    return [before.length ? before.join('\n') : '', nativeText, after.length ? after.join('\n') : '']
      .filter(Boolean).join('\n\n');
  }
  if (metrics.maxY <= .35) return [nativeText, keptText].join('\n\n');
  if (metrics.minY >= .65) return [keptText, nativeText].join('\n\n');
  return [nativeText, keptText].join('\n\n');
}

export async function readPdfPages(doc, onProgress, { recognize, signal, pageInfo } = {}) {
  const pages = [];
  const report = { ocr: [], uncertain: [], empty: [], incomplete: [], illustrated: [] };
  for (let index = 1; index <= doc.numPages; index++) {
    signal?.throwIfAborted();
    onProgress?.(index, doc.numPages, 'text');
    const page = await doc.getPage(index);
    try {
      const viewport = page.getViewport?.({ scale: 1 });
      const content = await page.getTextContent().catch(error => {
        if (!recognize) throw error;
        return { items: [] };
      });
      const items = content.items || [];
      const metrics = nativeMetrics(items, viewport);
      let result = layoutPdfItems(items, viewport);
      const nativeLetters = letters(result.text);
      const nativeDamaged = damagedText(result.text);
      let imageInfo = { images: 0, ops: 0 };
      if (pageInfo) {
        try {
          imageInfo = await pageInfo(page) || imageInfo;
        } catch {
          imageInfo = { images: 0, ops: 0 };
        }
      }
      const imageHeavy = imageInfo.images > 0 || imageInfo.ops > 120;
      const sparse = nativeLetters >= 25 && (
        metrics.coverage < .35 || (!viewport && metrics.lines <= 2)
      );
      const largeUncovered = imageHeavy && (nativeLetters < 25 || sparse) && metrics.coverage < .5;
      const needsOcr = Boolean(recognize) && (
        nativeLetters < 25 || nativeDamaged || largeUncovered
      );
      let scan = null;
      if (needsOcr) {
        onProgress?.(index, doc.numPages, 'ocr');
        signal?.throwIfAborted();
        try {
          scan = await recognize(page);
          signal?.throwIfAborted();
          report.ocr.push(index);
        } catch {
          signal?.throwIfAborted();
          throw new Error('No se pudo reconocer la página ' + index + '. Comprueba que el lector OCR esté disponible y reintenta.');
        }
      }
      if (scan) {
        const scanText = String(scan.text || '');
        const scanLetters = letters(scanText);
        if (nativeLetters < 3 && !scanLetters) result = { ...result, text: '' };
        else if (nativeDamaged && !damagedText(scanText) && scanLetters) {
          result = { text: scanText, confidence: scan.confidence, uncertain: scan.uncertain };
        } else if (nativeLetters < 3) {
          result = { text: scanText, confidence: scan.confidence, uncertain: scan.uncertain };
        } else if (scanLetters) {
          result = {
            ...result,
            text: combineMixed(result.text, scan, metrics),
            confidence: scan.confidence,
            uncertain: Boolean(result.uncertain || scan.uncertain),
          };
        }
      }
      signal?.throwIfAborted();
      const finalText = result.text || '';
      const count = letters(finalText);
      const finalDamaged = damagedText(finalText);
      const ocrLow = Boolean(scan && (scan.confidence < 70 || scan.uncertain || damagedText(scan.text)));
      const incomplete = Boolean(scan && largeUncovered && letters(scan.text || '') < 20);
      if (count < 3) {
        report.empty.push(index);
        if (imageHeavy) report.illustrated.push(index);
      } else {
        if (count < 25 || ocrLow || result.uncertain || finalDamaged) report.uncertain.push(index);
        if (incomplete) {
          report.incomplete.push(index);
          if (!report.uncertain.includes(index)) report.uncertain.push(index);
        }
      }
      pages.push(finalText);
    } finally {
      page.cleanup?.();
    }
  }
  return { text: pages.join('\n\n'), pages: doc.numPages, pageTexts: pages, report };
}

/**
 * Ordena el texto en secciones: títulos, escenas, PNJ y recompensas.
 * Mantiene una clasificación privada única para la lectura, las notas y el borrador.
 */
export function formatCampaignSections(rawText, pageTexts = []) {
  const pages = pageTexts.length ? pageTexts : [String(rawText || '')];
  const lines = pages.flatMap((page, i) => [
    ...joinHyphenated(page.replace(/\r\n?/g, '\n')).split('\n').map(line => ({ text: cleanLine(line), page: i + 1 })),
    { text: '', page: i + 1 },
  ]);
  const sections = [];
  let current = null;
  let lastPublicSection = null;
  let paragraph = [];
  let privateMode = false;
  let blockOrder = 0;

  let pageNumber = 1;
  const createSection = (heading, type, { isPrivate = false, page } = {}) => {
    const section = newSection(heading, type);
    section.private = isPrivate;
    section.order = blockOrder++;
    section.paragraphOrders = [];
    if (pageTexts.length) section.page = page;
    sections.push(section);
    current = section;
    if (!isPrivate) lastPublicSection = section;
    return section;
  };
  const ensureCurrent = () => {
    if (!current) createSection('Contenido', 'otro', { page: pageNumber });
  };
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join(' ');
    paragraph = [];
    // El OCR a veces deja una letra suelta. Descártala antes de asociar la página.
    if (content.length < 2) return;
    ensureCurrent();
    current.paragraphs.push(content);
    current.paragraphOrders.push(blockOrder++);
    if (pageTexts.length) {
      current.page ??= pageNumber;
      (current.paragraphPages ??= []).push(pageNumber);
    }
  };

  lines.forEach(({ text: line, page }, index) => {
    pageNumber = page;
    if (!line || isPageNumber(line)) {
      flushParagraph();
      return;
    }
    const cueAt = line.search(privateCue);
    if (cueAt >= 0) {
      flushParagraph();
      const before = line.slice(0, cueAt).trim();
      const cuePart = line.slice(cueAt).trim();
      if (before) {
        if (!current || current.private) {
          current = lastPublicSection || createSection('Contenido', 'otro', { page });
        }
        paragraph.push(before);
        flushParagraph();
      }
      privateMode = true;
      if (cueAt === 0 && barePrivateLine(line)) {
        createSection(line, sectionType(line), { isPrivate: true, page });
      } else {
        const marker = (line.slice(cueAt).match(privateCue)?.[0] || 'Solo DM').trim();
        createSection(marker, sectionType(marker), { isPrivate: true, page });
        paragraph.push(cuePart);
      }
      return;
    }
    if (privateMode && publicBoundary(line)) {
      flushParagraph();
      privateMode = false;
      if (readAloud.test(line) && !isHeading(line)) {
        current = lastPublicSection || createSection('Contenido', 'otro', { page });
      }
    }
    if (privateMode) {
      if (!current?.privateTitle && !current?.paragraphs.length && !paragraph.length &&
          isHeading(line) && !/[.!?]$/.test(line)) {
        current.privateTitle = line;
      }
      paragraph.push(line);
      return;
    }
    const isolatedTitle = !lines[index - 1]?.text && !lines[index + 1]?.text;
    const explicitHeading = /^(?:sala|room)\s+\d+/i.test(line) || HEADING_START.test(line) ||
      line === line.toUpperCase() || /^(?:\d+|[IVXLC]+)[.)]\s+/.test(line);
    if (isHeading(line) && (isolatedTitle || explicitHeading)) {
      flushParagraph();
      const isRoleplay = /^roleplay\b/i.test(line);
      createSection(line, sectionType(line), { isPrivate: isRoleplay, page });
      return;
    }
    paragraph.push(line);
  });
  flushParagraph();

  const cleaned = sections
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
const hitPoints = /^(?:puntos de golpe|hit points|PG|HP)\s*:?\s*\d/i;
const speed = /^(?:velocidad|speed)\b/i;
const abilityHeader = /^(?:fue|str)\b.*\b(?:des|dex)\b.*\b(?:con)\b/i;
const creatureType = /\b(?:diminut[ao]|pequeñ[ao]|median[ao]|grande|enorme|gargantuesc[ao]|tiny|small|medium|large|huge|gargantuan)\b/i;
const creatureKind = /,|\b(?:humanoid|bestia|beast|drag[oó]n|dragon|monstruosidad|monstrosity|undead|muerto viviente|fiend|celestial|construct|giant|gigante|ooze|plant|planta|elemental|aberration|fey)\b/i;

function parseCreatures(text) {
  const lines = String(text || '').split(/\r?\n/).map(cleanLine);
  const above = index => {
    while (index >= 0 && !lines[index]) index--;
    return index;
  };
  const armorLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (armor.test(lines[i])) armorLines.push(i);
  }
  const anchors = [...armorLines];
  for (let i = 0; i < lines.length; i++) {
    if (!hitPoints.test(lines[i])) continue;
    if (!armorLines.some(index => Math.abs(index - i) <= 4)) anchors.push(i);
  }
  const candidates = [];
  for (const i of anchors.sort((a, b) => a - b)) {
    const type = above(i - 1);
    const typed = type >= 0 && creatureType.test(lines[type]) && creatureKind.test(lines[type]);
    const end = typed ? above(type - 1) : type;
    let start = end;
    for (let count = 0; count < 2 && start > 0; count++) {
      const prev = above(start - 1);
      if (prev < 0 || armor.test(lines[prev]) || hitPoints.test(lines[prev]) ||
        !/^(?:\(|polimorfizad[ao]$|reducid[ao]$|modificad[ao]$)/i.test(lines[start])) break;
      start = prev;
    }
    const title = lines.slice(start, end + 1).filter(Boolean).join(' ');
    const named = start >= 0 && /^[A-ZÁÉÍÓÚÑÜ]/.test(title) && title.length <= 90 &&
      !/[.;:]$/.test(title) && !armor.test(title) && !hitPoints.test(title) &&
      !speed.test(title) && !abilityHeader.test(title) && !statSubheading.test(title);
    const body = named ? end + 1 : typed ? type : i;
    if (body > i) continue;
    candidates.push({
      start: named ? start : body,
      body,
      title: named ? title : 'Ficha ' + (candidates.length + 1),
      anchor: i,
    });
  }
  const valid = [];
  const seen = new Set();
  for (const candidate of candidates) {
    if (candidate.start < 0 || seen.has(candidate.start)) continue;
    if (valid.length && candidate.start < valid.at(-1).start) continue;
    seen.add(candidate.start);
    valid.push(candidate);
  }
  const blocks = valid.map(({ title, body, start }, i) => {
    const next = valid[i + 1]?.start;
    const details = lines.slice(body, next ?? lines.length).filter(Boolean);
    return { id: 'stat-' + i, title, details, start };
  }).filter((block, i) => {
    const next = valid[i + 1]?.start;
    const blockLines = lines.slice(block.start, next ?? lines.length);
    const hasStatSignal = blockLines.some(line => armor.test(line) || hitPoints.test(line));
    const hasContext = blockLines.some(line => speed.test(line) || abilityHeader.test(line) ||
      statSubheading.test(line) || (creatureType.test(line) && creatureKind.test(line)));
    return hasStatSignal && (block.details.length > 0 || hasContext);
  }).map(({ title, details }, i) => ({ id: 'stat-' + i, title, details }));
  if (!blocks.length) return null;
  const firstStart = valid[0].start;
  return {
    intro: lines.slice(0, firstStart).join('\n').trim(),
    blocks,
  };
}

function classifyStats(text) {
  const creatures = parseCreatures(text);
  if (creatures?.blocks?.length) {
    return { blocks: creatures.blocks, encounterNotes: creatures.intro, unclassified: '' };
  }
  const raw = String(text || '').trim();
  if (!raw) return { blocks: [], encounterNotes: '', unclassified: '' };
  const looksLikeNotes = /\b(?:encuentro|encounter)\b/i.test(raw) ||
    /^(?:notas?|apuntes?|preparaci[oó]n)\b/im.test(raw);
  return looksLikeNotes
    ? { blocks: [], encounterNotes: raw, unclassified: '' }
    : { blocks: [], encounterNotes: '', unclassified: raw };
}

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
  .filter(section => !section.private)
  .flatMap((section) => section.paragraphs)
  .find((paragraph) => paragraph.length > 50) || '';

const chapterTitle = /^(?:cap[ií]tulos?|chapter|parte|part|acto|act|episodio|episode|prólogo|epílogo|apéndice)\b/i;

// La lectura sigue el orden del documento. Los extractos para compartir y las notas
// se calculan aparte, sin alterar este orden ni asignarles permisos públicos.
function attachReading(scenes, sections) {
  if (!scenes.length) return;
  const firstSectionIndex = sections.findIndex(s => s.id === scenes[0].sectionId);
  const intro = firstSectionIndex > 0 ? sections.slice(0, firstSectionIndex) : [];
  if (intro.some(s => s.page && s.paragraphs.length && !s.private)) {
    scenes.unshift({ id: 'preface', title: 'Antes de empezar', page: intro.find(s => s.paragraphs.length && !s.private).page,
      passages: [], notes: [], type: 'otro' });
  }
  const bySection = new Map(scenes.map(scene => [scene.sectionId, scene]));
  const chapterBySection = new Map();
  let chapter = '';
  for (const section of sections) {
    if (!section.private && chapterTitle.test(section.heading)) chapter = section.heading;
    chapterBySection.set(section.id, chapter);
  }
  const blocks = [];
  for (const section of sections) {
    section.paragraphs.forEach((paragraph, i) => {
      blocks.push({
        section,
        paragraph,
        page: section.paragraphPages?.[i] || section.page,
        index: i,
        order: section.paragraphOrders?.[i] ?? ((section.order ?? 0) * 10000 + i),
      });
    });
  }
  blocks.sort((a, b) => a.order - b.order);
  let current = scenes[0];
  for (const block of blocks) {
    const { section, paragraph, page, index } = block;
    const own = bySection.get(section.id);
    if (own) {
      current = own;
      current.chapter = chapterBySection.get(section.id) || '';
      current.page = section.page;
    }
    const heading = own ? '' : (
      section.private && (privateCue.test(section.heading) || !section.heading) ? '' : section.heading
    );
    const reading = (current.reading ??= []);
    if (section.private) {
      const roleplay = /^roleplay\b/i.test(section.heading);
      if (paragraph) reading.push({
        heading: roleplay ? section.heading : heading,
        text: paragraph,
        page,
        kind: roleplay ? 'Contexto del DM' : 'Solo DM',
        order: block.order,
      });
      continue;
    }
    const { publicText, privateText } = splitPrivateText(paragraph);
    if (publicText) {
      const aloud = own && readAloud.test(publicText);
      const content = aloud ? publicText.replace(readAloud, '') : publicText;
      if (content) reading.push({
        heading,
        text: content,
        page,
        kind: aloud ? 'Voz alta' : !own || index ? 'Contexto del DM' : 'Trama',
        order: block.order,
      });
    }
    if (privateText) reading.push({ heading, text: privateText, page, kind: 'Solo DM', order: block.order });
  }
}

export function buildAdventureDmGuide(adventureText, statsText, previous = null, pageTexts = []) {
  const adventure = formatCampaignSections(adventureText, pageTexts);
  const stats = classifyStats(statsText);
  const sceneSections = [];
  const neutralPrivateTitle = 'Notas privadas del DM';
  for (const section of adventure.sections) {
    if (section.private) {
      const target = sceneSections.at(-1);
      if (/^roleplay\b/i.test(section.heading)) {
        if (target) target.privateNotes.push(section.heading, ...section.paragraphs);
        else sceneSections.push({
          ...section, heading: neutralPrivateTitle, privateTitle: section.heading,
          paragraphs: [], privateNotes: [...section.paragraphs], privateOnly: true,
        });
        continue;
      }
      if (target) {
        target.privateNotes.push(...section.paragraphs);
        if (section.privateTitle && !target.privateTitle) target.privateTitle = section.privateTitle;
      } else {
        sceneSections.push({
          ...section,
          heading: neutralPrivateTitle,
          privateTitle: section.privateTitle || (privateCue.test(section.heading) ? '' : section.heading),
          paragraphs: [],
          privateNotes: [...section.paragraphs],
          privateOnly: true,
        });
      }
      continue;
    }
    if (/^roleplay\b/i.test(section.heading)) {
      sceneSections.at(-1)?.privateNotes.push(section.heading, ...section.paragraphs);
      continue;
    }
    if (privateCue.test(section.heading) || /^secretos?$/i.test(section.heading)) {
      sceneSections.at(-1)?.privateNotes.push(...section.paragraphs);
      continue;
    }
    if (!section.paragraphs.length || section.type === 'recompensa' || reference.test(section.heading)) continue;
    sceneSections.push({ ...section, privateNotes: [] });
  }
  const oldScenes = [...(previous?.scenes || [])];
  const statSections = formatCampaignSections(statsText).sections;

  const guide = {
    title: adventure.title,
    opening: firstUsableParagraph(adventure.sections),
    version: 6,
    mapLines: pageTexts.flatMap((page, i) => page.split('\n')
      .filter(line => /\b(?:mapas?|planos?|maps?)\b/i.test(line))
      .map(line => ({ page: i + 1, line: cleanLine(line) }))),
    encounterNotes: stats.encounterNotes,
    unclassifiedNotes: stats.unclassified,
    scenes: sceneSections.map((section, index) => {
      const match = oldScenes.findIndex(s =>
        (section.privateTitle && s.privateTitle === section.privateTitle) ||
        (!section.privateOnly && s.title === section.heading)
      );
      const old = match < 0 ? null : oldScenes.splice(match, 1)[0];
      const notes = [];
      const passages = [];
      for (const [i, paragraph] of section.paragraphs.entries()) {
        const { publicText, privateText } = splitPrivateText(paragraph);
        if (privateText) notes.push(privateText);
        if (!publicText) continue;
        if (i && !readAloud.test(publicText)) { notes.push(publicText); continue; }
        const content = publicText.replace(readAloud, '');
        passages.push(...readingChunks(content));
      }
      notes.push(...section.privateNotes);
      return {
        id: old?.id || 'scene-' + index + '-' + section.id,
        sectionId: section.id,
        title: section.heading, narration: passages[0] || '', passages,
        notes: notes.flatMap(readingChunks), type: section.type,
        ...(section.privateTitle && { privateTitle: section.privateTitle }),
        ...(section.privateOnly && { privateOnly: true }),
      };
    }),
    statBlocks: stats.blocks,
    rewards: adventure.sections.filter((section) => section.type === 'recompensa' && !section.private),
    sourceCounts: {
      adventureSections: adventure.sections.length,
      statSections: statSections.length,
    },
  };
  attachReading(guide.scenes, adventure.sections);
  return guide;
}

const normalizeOverridePart = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

export function sceneOverrideKey(scene) {
  if (!scene || typeof scene !== 'object') return '';
  const heading = normalizeOverridePart(scene.privateTitle || scene.title || '');
  const sample = normalizeOverridePart(
    scene.passages?.[0] || scene.narration || scene.notes?.[0] || '',
  ).slice(0, 40);
  if (heading && sample) return `${heading}|${sample}`;
  return heading || sample || String(scene.id || '');
}

export function applySceneClassificationOverrides(scenes, overrides = {}) {
  if (!Array.isArray(scenes) || !overrides || typeof overrides !== 'object') return Array.isArray(scenes) ? scenes : [];
  return scenes.map((scene) => {
    const key = sceneOverrideKey(scene);
    const mode = overrides[key] || (scene.sectionId && overrides[scene.sectionId]);
    if (!['public', 'private', 'ignore'].includes(mode)) return scene;
    if (mode === 'ignore') {
      return { ...scene, ignored: true, classificationOverride: 'ignore' };
    }
    if (mode === 'private') {
      const mergedNotes = [...(scene.passages || []), ...(scene.notes || [])];
      const realTitle = scene.privateTitle || scene.title;
      return {
        ...scene,
        title: 'Notas privadas del DM',
        ...(realTitle && realTitle !== 'Notas privadas del DM' ? { privateTitle: realTitle } : {}),
        narration: '',
        passages: [],
        notes: mergedNotes,
        privateOnly: true,
        ignored: false,
        classificationOverride: 'private',
      };
    }
    return {
      ...scene,
      ...(scene.privateOnly && scene.privateTitle ? { title: scene.privateTitle } : {}),
      privateOnly: false,
      ignored: false,
      classificationOverride: 'public',
    };
  });
}
