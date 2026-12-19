/**
 * Pasa los PDFs de campaña por el formateador de la app y genera la biblioteca
 * que se sirve en public/campaign-library/<id>.json.
 *
 * Uso: node tools/build-campaign-library.mjs [patrón-de-id]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { formatCampaignSections, readingChunks } from '../src/utils/pdfText.js';
import { cleanOcrSections } from './clean-ocr-sections.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_DIR = process.env.CAMPAIGN_PDF_DIR || 'C:/Users/Atomikray/Downloads/dyd/historias';
const OUT_DIR = path.join(ROOT, 'public', 'campaign-library');

const CATALOG = [
  {
    id: 'el-auge-de-tiamat',
    name: 'El Auge de Tiamat',
    file: 'El Auge de Tiamat.pdf',
    kind: 'adventure',
    minLevel: 8,
    maxLevel: 15,
    theme: 'Épica · Dragones y culto',
    summary: 'El Culto del Dragón reúne fuerzas para liberar a Tiamat; los héroes deben reunir aliados y detener el ritual.',
  },
  {
    id: 'legado-piedra-de-cristal',
    name: 'El Legado de la Piedra de Cristal',
    file: 'El Legado de la Piedra de Cristal Aventura.pdf',
    kind: 'adventure',
    minLevel: 1,
    maxLevel: 3,
    theme: 'Aventura corta · Inicio',
    summary: 'Aventura introductoria en Bryn Shander: yetis, una hermandad arcana y una piedra de cristal.',
  },
  {
    id: 'santuario-tamoachan',
    name: 'El Santuario Escondido de Tamoachan',
    file: 'El Santuario Escondido de Tamoachan.pdf',
    kind: 'adventure',
    minLevel: 5,
    maxLevel: 7,
    theme: 'Mazmorra clásica · Trampas',
    summary: 'Exploración de un templo olvidado lleno de trampas, guardianes y pruebas.',
  },
  {
    id: 'mina-perdida-phandelver',
    name: 'La Mina Perdida de Phandelver',
    file: 'La Mina Perdida de Phandelver.pdf',
    kind: 'adventure',
    minLevel: 1,
    maxLevel: 3,
    theme: 'Aventura clásica · Frontera',
    summary: 'Caravanas asaltadas por goblins, bandidos en Phandalin y una forja mágica olvidada.',
  },
  {
    id: 'dragon-pico-agujahelada',
    name: 'El Dragón del Pico Agujahelada',
    file: 'kupdf.net_el-dragon-del-pico-agujahelada-solo-aventura.pdf',
    kind: 'adventure',
    excerpt: true,
    minLevel: 1,
    maxLevel: 5,
    theme: 'Extracto · Dragón',
    summary: 'Extracto de 5 páginas con la visión general de la aventura y el mapa de la Costa de la Espada.',
  },
  {
    id: 'tumba-de-la-aniquilacion',
    name: 'La Tumba de la Aniquilación',
    file: 'pdfcoffee.com_dampd-la-tumba-de-la-aniquilacion-3-pdf-free.pdf',
    kind: 'adventure',
    minLevel: 1,
    maxLevel: 11,
    theme: 'Exploración · Jungla y trampas',
    summary: 'Una maldición impide resucitar a los muertos; el grupo viaja a Chult y busca su origen en Omu.',
  },
  {
    id: 'retumbar-rey-de-la-tormenta',
    name: 'El Retumbar del Rey de la Tormenta',
    file: 'pdfcoffee.com_dampd-storm-kings-thunder-1-15-espanol-v-13-pdf-free.pdf',
    kind: 'adventure',
    minLevel: 5,
    maxLevel: 10,
    theme: 'Épica · Gigantes',
    summary: 'Los gigantes siembran el caos en la Costa de la Espada y el grupo debe descubrir quién los dirige.',
  },
  {
    id: 'maldicion-de-strahd',
    name: 'La Maldición de Strahd',
    file: 'toaz.info-la-maldicion-de-strahdpdf-pr_43c4fceab182fca0fd481382061a36d6.pdf',
    kind: 'adventure',
    minLevel: 1,
    maxLevel: 10,
    theme: 'Terror gótico · Vampiros',
    summary: 'Atrapados en Barovia, los héroes deben enfrentar al conde Strahd von Zarovich y escapar de la niebla.',
  },
  {
    id: 'tirania-de-dragones',
    name: 'Tiranía de Dragones',
    file: 'Tyranny of Dragons (DD Adventure Book combines Hoard of the Dragon Queen + The Rise of Tiamat) (Dungeons  Dragons) (Wizards RPG Team) (z-library.sk, 1lib.sk, z-lib.sk).pdf',
    source: 'C:/Users/Atomikray/Downloads/dyd/Tyranny of Dragons (DD Adventure Book combines Hoard of the Dragon Queen + The Rise of Tiamat) (Dungeons  Dragons) (Wizards RPG Team) (z-library.sk, 1lib.sk, z-lib.sk).pdf',
    ocrText: 'tools/ocr/tirania-de-dragones.txt',
    i18n: 'tools/i18n/tirania-de-dragones.json',
    i18nSections: 'tools/i18n/tirania-de-dragones.sections.json',
    npcNames: [
      'Severin',
      'Talis',
      'Rezmir',
      'Rath Modar',
      'Trepsin the Troll',
      'Governor Nighthill',
      'Castellan Escobert the Red',
      'Leosin Erlanthar',
      'Frulam Mondath',
      'Langdedrosa Cyanwrath',
      'Pharblex Spattergoo',
      'Captain Othelstan',
      'Brother Caemon',
      'Miresella',
      'Craggnor the Dwarf',
      'Blagothkus',
      'Maccath the Crimson',
      'Neronvain',
      'Remallia Haventree',
      'Ontharr Frume',
      'Delaan Winterhound',
      'Lady Laeral Silverhand',
      'Lord Dagult Neverember',
      'Ambassador Connerad Brawnanvil',
      'Marshal Ulder Ravengard',
      'King Melandrach',
      'Sir Isteval',
      'Rian Nightshade',
      'Naergoth Bladelord',
      'Azbara Jos',
      'Iskanoer',
    ],
    placeNames: [
      'Greenest',
      'Castle Naerytar',
      'Hunting Lodge',
      'Skyreach Castle',
      'Castle in the Clouds',
      'Waterdeep',
      'Sea of Moving Ice',
      'Oyaviggaton',
      'Tomb of Diderius',
      'Misty Forest',
      "Xonthal's Tower",
      'Well of Dragons',
      'Temple of Tiamat',
      'Ice Caves',
    ],
    kind: 'adventure',
    minLevel: 1,
    maxLevel: 15,
    theme: 'Campaña completa · Dragones y culto',
    summary: 'Hoard of the Dragon Queen y The Rise of Tiamat en un solo libro: el Culto del Dragón reúne las máscaras para liberar a Tiamat.',
  },
  {
    id: 'caldero-de-tasha',
    name: 'El Caldero de Tasha para Todo',
    file: 'Caldero de Tasha para Todo.pdf',
    kind: 'rules',
    theme: 'Reglas · Opciones para personajes',
    summary: 'Subclases, objetos mágicos, reglas opcionales y herramientas para el DM.',
  },
  {
    id: 'guia-de-xanathar',
    name: 'Guía de Xanathar para Todo',
    file: 'Guia de Xanathar para todo.pdf',
    kind: 'rules',
    theme: 'Reglas · Opciones y tablas',
    summary: 'Subclases, dotes, conjuros y tablas de apoyo para jugadores y DM.',
  },
  {
    id: 'monstruos-del-multiverso',
    name: 'Mordenkainen presenta: Monstruos del Multiverso',
    file: 'Mordenakinen presentaMonstruos del Multiverso.pdf',
    kind: 'rules',
    theme: 'Bestiario',
    summary: 'Bestiario con criaturas y bloques de estadísticas revisados de varios suplementos.',
  },
  {
    id: 'volo-guia-de-monstruos',
    name: 'Volo Guía de Monstruos',
    file: 'Volo Guia de Mounstruos.pdf',
    kind: 'rules',
    theme: 'Bestiario',
    summary: 'Bestiario y notas de Volothamp sobre monstruos de los Reinos Olvidados.',
  },
  {
    id: 'eberron-ultima-guerra',
    name: 'Eberron: Surgiendo de la Última Guerra',
    file: 'eberron-5epdf_compress.pdf',
    kind: 'rules',
    theme: 'Ambientación',
    summary: 'Ambientación de Eberron: Khorvaire, Sharn, razas, casas dragonmarked y magia industrial.',
  },
  {
    id: 'manual-para-casi-todo',
    name: 'Manual para Casi Todo de D&D 5e',
    file: 'Manual para Casi Todo de D&D 5e (V14.03.23).pdf',
    kind: 'rules',
    theme: 'Recopilación · Razas, clases y conjuros',
    summary: 'Recopilación no oficial de razas, clases, subclases, dotes y hechizos para crear personajes.',
  },
  {
    id: 'cartas-clerigo',
    name: 'Cartas de Clérigo',
    file: '394717106-D-D-Cartas-Clerigo.pdf',
    kind: 'cards',
    theme: 'Cartas · Conjuros de clérigo',
    summary: '52 cartas de conjuros de clérigo en español.',
  },
  {
    id: 'cartas-druida',
    name: 'Cartas de Hechizo de Druida',
    file: 'pdfcoffee.com_cartas-de-hechizo-de-druida-5e-dnd-5-pdf-free.pdf',
    kind: 'cards',
    theme: 'Cartas · Conjuros de druida',
    summary: '53 cartas de conjuros de druida en español.',
  },
  {
    id: 'hoja-conjuros-brujo',
    name: 'Hoja de Conjuros de Brujo',
    file: 'dd-5e-hoja-de-conjuros-de-brujo-editable.pdf',
    kind: 'cards',
    theme: 'Hoja · Conjuros de brujo',
    summary: 'Hoja editable de conjuros de brujo en español.',
  },
];

const CHAPTER_RULES = {
  'el-auge-de-tiamat': { pattern: /^EPISODIOS?\s+\d+(?:\s+Y\s+\d+)?\s*:/, sortByNumber: true },
  'legado-piedra-de-cristal': { pattern: /^(?:PRELUDIO|ACTO\s+\d+)\s*:/, joinLines: true },
  'santuario-tamoachan': { pattern: /^GU[IÍ]A PARA\s+[A-ZÁÉÍÓÚÑ]/ },
  'tumba-de-la-aniquilacion': { pattern: /^Cap[ií]tulo\s+\d+\s*:/, sortByNumber: true },
  'retumbar-rey-de-la-tormenta': { pattern: /^CAP[IÍ]TULO\s+\d+\s*:/, sortByNumber: true },
  'maldicion-de-strahd': { pattern: /^CAP[IÍ]TULO\s+\d+\s*:/, sortByNumber: true },
  'tirania-de-dragones': {
    pattern: /^CHAPTERS?\s+\d+(?:\s+AND\s+\d+)?\s*[:;|]?\s*(?:[A-Z][A-Z'’ ,.-]{3,})?$/,
    sortByNumber: true,
    dedupeByNumber: true,
    fixLine: (line) =>
      line
        .replace(/^CHAPTERS?\s+[lI]\s*:/, 'CHAPTER 1:')
        .replace(/^CHAPTERS\s+II\s+AND\s+(\d+)/i, 'CHAPTERS 11 AND $1')
        .replace(/^CHAPTER\s*\|\s*/, 'CHAPTER 1 | ')
        .replace(/^CHAPTERI\s+I\s+/i, 'CHAPTER 1 ')
        .replace(/^CHAPTER\s*(\d+)\s+[1!t|]\s+/, 'CHAPTER $1 | '),
    joinWhen: (title) => /^CHAPTERS?\s+\d+(?:\s+AND\s+\d+)?\s*[:;|]?$/.test(title),
  },
};

const MAPS = [
  'Baldosas.pdf',
  'Baldosas(1).pdf',
  'Baldosas(2).pdf',
  'Caverns baldosas.pdf',
  'Dungeon Lairs baldosas.pdf',
  'Dungeon Rooms baldosas.pdf',
  'Halls of Horror baldosas.pdf',
];

const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim();
const trimTo = (text, max) => {
  const value = clean(text);
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const dot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
  return dot > max * 0.5 ? cut.slice(0, dot + 1) : `${cut.slice(0, max - 1).trim()}…`;
};

export async function extractTextFromPdf(filePath, onProgress) {
  const data = new Uint8Array(fs.readFileSync(filePath));
  const task = getDocument({ data, disableFontFace: true, useSystemFonts: false });
  const doc = await task.promise;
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
    if (index % 25 === 0) page.cleanup?.();
  }
  const numPages = doc.numPages;
  await task.destroy();
  return { text: pages.join('\n\n'), pages: numPages };
}

function collapseRepeated(line) {
  const match = line.match(/^(.{8,}?)\1$/);
  return match ? match[1] : line;
}

const normalizeTitle = (title) =>
  title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const isAllCaps = (line) => {
  const letters = line.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, '');
  return letters.length >= 3 && letters === letters.toUpperCase();
};

function firstSentence(text) {
  const value = clean(text);
  const match = value.match(/^.*?[.!?…](?=\s|$)/);
  return trimTo(match ? match[0] : value, 220);
}

function findChapters(rawText, book) {
  const rule = CHAPTER_RULES[book.id];
  if (!rule) return [];
  const lines = rawText.split(/\r?\n/).map((line) => clean(collapseRepeated(line)));
  const candidates = [];
  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const line = rawLine && rule.fixLine ? rule.fixLine(rawLine) : rawLine;
    if (!line || line.length > 110) continue;
    if (!rule.pattern.test(line)) continue;
    if (/\.{3,}|…{2,}|_{3,}/.test(line)) continue;
    if (/\s\d{1,3}$/.test(line)) continue;
    let title = line;
    let end = i;
    const shouldJoin = rule.joinLines || (rule.joinWhen && rule.joinWhen(line));
    if (shouldJoin) {
      let look = i + 1;
      let appended = 0;
      const maxJoin = rule.joinLines ? 2 : 1;
      while (look < lines.length && appended < maxJoin) {
        const next = lines[look];
        if (!next) {
          look += 1;
          continue;
        }
        if (rule.pattern.test(next) || !isAllCaps(next) || next.length > 48 || /[.:;]$/.test(next)) break;
        title = `${title} ${next}`;
        end = look;
        appended += 1;
        look += 1;
      }
    }
    candidates.push({ start: i, end, title: clean(collapseRepeated(title)) });
    i = end;
  }

  const filtered = candidates.filter(
    (candidate) =>
      !candidates.some(
        (other) =>
          other !== candidate &&
          normalizeTitle(other.title).startsWith(normalizeTitle(candidate.title)) &&
          normalizeTitle(other.title).length > normalizeTitle(candidate.title).length,
      ),
  );
  const seen = new Set();
  const unique = [];
  filtered.forEach((candidate) => {
    const key = rule.dedupeByNumber
      ? (candidate.title.match(/^CHAPTERS?\s+(\d+)(?:\s+AND\s+(\d+))?/) || []).slice(1).filter(Boolean).join('-') || normalizeTitle(candidate.title)
      : normalizeTitle(candidate.title);
    if (seen.has(key)) return;
    seen.add(key);
    unique.push(candidate);
  });

  const ordered = [...unique].sort((a, b) => a.start - b.start);
  let chapters = ordered.map((candidate, index) => {
    const next = ordered[index + 1];
    const body = lines.slice(candidate.end + 1, next ? next.start : lines.length).slice(0, 600);
    const formatted = formatCampaignSections(body.join('\n'));
    const titleKey = normalizeTitle(candidate.title);
    const paragraphs = formatted.sections
      .flatMap((section) => section.paragraphs)
      .map(clean)
      .filter((paragraph) => {
        if (paragraph.length <= 60) return false;
        const key = normalizeTitle(paragraph);
        return key !== titleKey && !key.startsWith(titleKey);
      });
    return { title: candidate.title, start: candidate.start, paragraphs };
  });

  if (rule.sortByNumber) {
    chapters.sort((a, b) => {
      const numA = Number((a.title.match(/\d+/) || [0])[0]);
      const numB = Number((b.title.match(/\d+/) || [0])[0]);
      return numA - numB || a.start - b.start;
    });
  }
  return chapters.filter((chapter) => chapter.paragraphs.length > 0);
}

function buildBuiltinGuide(book, chapters, sections) {
  const scenes = chapters.map((chapter, index) => {
    const narrationText = trimTo(chapter.paragraphs.slice(0, 2).join('\n\n'), 1400);
    const passages = readingChunks(narrationText);
    return {
      id: `scene-${book.id}-${index}`,
      title: chapter.title,
      narration: passages[0] || '',
      passages,
      notes: chapter.paragraphs.slice(2, 4).map((paragraph) => trimTo(paragraph, 260)),
      type: 'escena',
    };
  });
  return {
    title: book.name,
    opening: scenes[0]?.narration || '',
    version: 3,
    encounterNotes: '',
    scenes,
    statBlocks: [],
    rewards: sections.filter((section) => section.type === 'recompensa').slice(0, 6),
    sourceCounts: { adventureSections: sections.length, statSections: 0 },
  };
}

const LIST_STOP_WORDS = /^(?:el|la|los|las|de|del|un|una|unos|unas|y|o|en|a|al|con|por|para|que|se|su|sus|lo|le|les|es|son|fue|era|como|más|pero|si|no|ya|muy|tan|este|esta|estos|estas|ese|esa|aquel|aquella|the|of|and|von|van|der|di|da|d|in|on|at|to|for|with|from|by|into|as|or|an)$/i;
const NPC_ROLE_WORDS = /^(?:gigante|gigantes|drag[oó]n|dragona|dragones|guardia|guardias|humano|humana|humanos|semelfo|semielfa|elfo|elfa|enano|enana|mediano|mediana|subalterna|subalterno|esp[ií]a|duque|duquesa|conde|condesa|rey|reina|pr[ií]ncipe|princesa|lord|lady|archimago|archimaga|archiliche|mago|maga|sacerdote|sacerdotisa|capit[aá]n|capitana|portavoz|explorador|exploradora|cazador|cazadora|mercader|mercaderes|recluida|recluido|jefe|jefa|se[ñn]or|se[ñn]ora|bar[oó]n|baronesa|caballero|dama|don|do[ñn]a|hermano|hermana|maestro|maestra|gran|sumo|suma|anciana|anciano|joven|ni[ñn]o|ni[ñn]a|hombre|mujer|tabaxi|aarakocra|couatl|saurial|yuan-ti|vampiro|vampira|lic[aá]nthropo|hombre|cultista|cultistas|soldado|soldados|guerrero|guerrera|l[aá]dr[oó]n|ladrona|pirata|princesa|pr[ií]ncipe|alcalde|alcaldesa|custodio|custodia|gu[ií]a|gu[ií]as|oradora|orador|vidente|adivina|bruja|brujo|druida|monje|bardo|palad[ií]n|pícaro|cl[eé]rigo|hechicero|b[aá]rbaro|monstruo|monstruosidad|criatura|bestia|animal|dios|diosa|dioses|diosas|dragona|dragón|reina|rey|emperador|emperatriz|embajador|embajadora|delegado|delegada|representante|presidente|presidenta|consejero|consejera|tesorero|tesorera|cronista|escriba|sirviente|sirvientes|esclavo|esclava|guardia|centinela|vig[ií]a|explorador|exploradora|buscador|buscadora|viajero|viajera|forastero|forastera|extranjero|extranjera|visitante|habitante|habitantes|vecino|vecina|aldeano|aldeana|ciudadano|ciudadana|baroviano|baroviana|vistana|vistani|chultano|chultana|nativo|nativa|lugare[ñn]o|lugare[ñn]a)$/i;
const PLACE_NOISE_WORDS = /\b(?:encuentro|encuentros|aleatorios?|tesoro|eventos?|especiales?|aventura|aventuras|misiones?|ganchos?|final|conclusi[oó]n|transici[oó]n|interludio|ap[eé]ndice|cap[ií]tulo|capitulo|episodio|acto|parte|preludio|nivel|mapa|mapas|tabla|tablas|lista|gu[ií]a|resumen|sinopsis|introducci[oó]n|contenidos|cr[eé]ditos|personaje|personajes|pnj|pnjs|enemigo|enemigos|aliado|aliados|villano|villanos|monstruo|monstruos|criatura|criaturas|descanso|descansos|avance|barra lateral|notas?|reglas?|opciones?|dominios?|conjuros?|hechizos?|trasfondos?|antecedentes?|equipo|armas?|armaduras?|herramientas?|idiomas?|dotes?|rasgos?|subclases?|clases?|razas?|magia|poderes?|acciones?|reacciones?|atributos?|habilidades?|salvaciones?|sentidos?|lenguas?|desaf[ií]o|velocidad|inmunidades?|resistencias?|vulnerabilidades?|condici[oó]n|situaci[oó]n|incursi[oó]n|batallas?|asedios?|huida|fuga|rescate|viaje|traves[ií]a|expedici[oó]n|llegada|retirada|guerra|ataques?|defensa|persecuci[oó]n|[aá]reas?|ubicaci[oó]n)\b/i;
const PERSON_NOISE_WORDS = /\b(?:pnjs?|npcs?|personajes?|villanos?|aliados?|enemigos?|enemigo|monstruos?|criaturas?|nombres?|listado|tablas?|índice|ap[eé]ndice|ganchos?|niveles?|avance|tesoro|tesoros|barra lateral|interpretando|interpretar|dramatis|matriz|encuentros?|lugares?|cap[ií]tulos?|capitulo|recompensas?|áreas?|movimiento|nivel|clase|clases|puntos|restricciones?|hábitos?|objetos?|trasfondos?|misiones?|notas?|características?|introducci[oó]n|contenidos?|cr[eé]ditos?|preparando|sinopsis|desarrollo|comenzando|comenzar|ejecutando|estructura|reuniendo|alzamiento|muerte|consejo|consejos|preparaci[oó]n|descripci[oó]n|historia|resumen|reglas?|opciones?|dominios?|conjuros?|hechizos?|trasfondo|antecedentes?|equipo|armas?|armaduras?|herramientas?|idiomas?|dotes?|rasgos?|subclases?|magia|poderes?|acciones?|reacciones?|atributos?|habilidades?|salvaciones?|sentidos?|lenguas?|desaf[ií]o|velocidad|inmunidades?|resistencias?|vulnerabilidades?|condici[oó]n|contenido|episodio|acto|parte|preludio|relato|relatos|leyenda|leyendas|rumores?|noticias?|sucesos?|eventos?|especiales?|aventura|aventuras|final|conclusi[oó]n|transici[oó]n|interludio|prólogo|ep[ií]logo|índice|créditos|portada|guía|guia|mapa|mapas|tabla|tablas|lista|dramatis|personae|combate|combates|batalla|batallas|asedio|huida|fuga|rescate|viaje|traves[ií]a|expedici[oó]n|exploraci[oó]n|investigaci[oó]n|interrogatorio|negociaci[oó]n|debate|fiesta|banquete|reuni[oó]n|concilio|ceremonia|ritual|juicio|juicios|prueba|pruebas|trampa|trampas|peligro|peligros|pista|pistas|secreto|secretos|poder|poderes|magia|hechizo|conjuro|recompensa|premio|bot[ií]n|obra|teatro|drama|crimen|cr[ií]menes|armas?|cartas?|baraja|juego|juegos|misi[oó]n|misiones|objetivo|objetivos|encargo|encargos|contrato|contratos|pago|precio|coste|costes|valor|valores|regla|reglas|nota|notas|aviso|avisos|detalle|detalles|rasgo|rasgos|truco|trucos|consejo|consejos|error|errores|duda|dudas|pregunta|preguntas|respuesta|respuestas|opini[oó]n|opciones?|variante|variantes|ajuste|ajustes|cambio|cambios|efecto|efectos|resultado|resultados|consecuencia|consecuencias|descanso|descansos|viajando|viajar|viajeros?|explorando|explorar|dirigiendo|dirigir|jugando|jugar|creando|crear|creaci[oó]n|personaje|personajes|npc|pnj|aliado|aliada|enemiga|villana|monstruo|bestia|bestias|animal|animales|dios|diosa|dioses|diosas|señor|señora|señores|reina|rey|príncipe|princesa|archimago|archiliche|vampiro|vampira|drag[oó]n|dragona|dragones|gigante|gigantes|enano|enana|elfo|elfa|semelfo|humano|humana|mediano|tabaxi|aarakocra|couatl|saurial|yuan-ti|hombre|mujer|anciana|anciano|joven|ni[ñn]o|ni[ñn]a|sacerdote|sacerdotisa|guerrero|guerrera|mago|maga|ladr[oó]n|ladrona|explorador|exploradora|gu[ií]a|gu[ií]as|capit[aá]n|capitana|mercader|mercantes|cazador|cazadora|alcalde|alcaldesa|custodio|guardia|guardias|soldado|soldados|sirviente|sirvientes|esclavo|esclavos|orden|hermandad|culto|facci[oó]n|facciones|gremio|gremios|casa|c[oó]rculo|clan|tribu|pueblo|ciudad|imperio|reino|reinos|tierras|islas|mar|mares|norte|sur|este|oeste|oriente|occidente|barovianos?|vistan[ai]s?|chultan[oa]s?|sala|sal[oó]n|c[aá]mara|templo|torre|castillo|palacio|ciudad|pueblo|aldea|villa|taberna|posada|cripta|catacumba|tumba|santuario|guarida|cueva|caverna|mina|bosque|monte|monta[ñn]a|valle|r[ií]o|lago|puerto|mercado|plaza|puente|fortaleza|basti[oó]n|ruinas|colina|pico|isla|camino|senda|puerta|portal|faro|granja|mansi[oó]n|comedor|dormitorio|cocina|patio|jard[ií]n|t[uú]nel|mazmorra|trono|biblioteca|laboratorio|armer[ií]a|establo|establos|muelle|muelles|acantilado|alcantarilla|cementerio|campamento|refugio|mirador|observatorio|fuerte|frontera|bah[ií]a|selva|jungla|desierto|pantano|ci[eé]naga|ca[ñn][oó]n|colinas|picos|cubil|forja|iceberg|pozo|fano|osario|carromato|tienda|estancia|habitaci[oó]n|habitaciones|pasillo|corredor|escalera|escaleras|balc[oó]n|terraza|azotea|s[oó]tano|bodega|almac[eé]n|capilla|altar|estatua|fuente|foso|sarc[oó]fago|embarcadero|fort[ií]n|dique|bazar|lonja|coliseo|pabell[oó]n|ba[ñn]os|corrales|muralla|auditorio|anfiteatro|destiler[ií]a|sauna|gruta|nido|cascada|anillo|calle|callej[oó]n|molino|mausoleo|entrada|salida|acceso|escalinata|galer[ií]a|galer[ií]as|vest[ií]bulo|antesala|celda|celdas|jaula|pasadizo|p[oó]rtico|claustro|invernadero|cuadra|cobertizo|embarcaci[oó]n|barco|nave|barca|carro|carreta|caravana)\b/i;
const PERSON_BAD_SUFFIX = /(?:ando|iendo|ados|adas|idos|idas|ción|ciones|miento|mientos|dad|dades|tud|tudes|eza|ezas|ista|istas|ismo|ismos|aje|ajes|era|eras|ería|erías)$/i;

const startsUpper = (word) => /^[A-ZÁÉÍÓÚÑÜ]/.test(word);
const isConnector = (word) => LIST_STOP_WORDS.test(word);
const titleCaseIfCaps = (name) => {
  const letters = name.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
  if (!(letters.length >= 3 && letters === letters.toUpperCase())) return name;
  return name
    .toLowerCase()
    .split(' ')
    .map((word, index) => (index > 0 && LIST_STOP_WORDS.test(word) ? word : word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(' ');
};
const validPersonName = (raw) => {
  const name = titleCaseIfCaps(clean(raw).replace(/[\s,;:.¡!¿?"“”]+$/g, ''));
  if (name.length < 3 || name.length > 42) return '';
  if (/^(?:el|la|los|las|un|una|unos|unas)\s+/i.test(name)) return '';
  if (/\d/.test(name) || /[()\[\]{}]/.test(name)) return '';
  if (PERSON_NOISE_WORDS.test(name)) return '';
  const words = name.split(/\s+/);
  if (words.length > 4) return '';
  if (words.some((word) => PERSON_BAD_SUFFIX.test(word.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '')))) return '';
  const letters = name.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
  const caps = letters.length >= 3 && letters === letters.toUpperCase();
  const titleWords = words.filter((word) => !isConnector(word));
  const title = titleWords.length > 0 && titleWords.every((word) => /^[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü'’-]+$/.test(word));
  if (!caps && !title) return '';
  return name;
};

const NPC_CUES = [
  /^PNJS?\s*[:\-–—]\s*(.+)$/i,
  /^INTERPRETANDO A\s+(.+)$/i,
  /^HABLANDO CON\s+(.+)$/i,
  /^AYUDANDO A\s+(.+)$/i,
  /^EL CRIMEN DE\s+(.+)$/i,
  /^LAS ARMAS DE\s+(.+)$/i,
  /^ENFRENT[AÁ]NDOSE (?:A|AL)\s+(.+)$/i,
  /^LIBERANDO A\s+(.+)$/i,
  /^LIBERAD A\s+(.+)$/i,
  /^LA MALDICI[OÓ]N DE\s+(.+)$/i,
  /^EL DESTINO DE\s+(.+)$/i,
  /^ENCONTRAR A\s+(.+)$/i,
  /^ENCUENTRO CON\s+(.+)$/i,
  /^PORTVOZ\s+(.+)$/i,
  /^LA VENGANZA DE\s+(.+)$/i,
  /^LA PLEGARIA DE\s+(.+)$/i,
  /^LOS DESEOS DE\s+(.+)$/i,
  /^LA CONVERSI[OÓ]N DE\s+(.+)$/i,
  /^EL ASCENSO DE\s+(.+)$/i,
  /^EL REGRESO DE\s+(.+)$/i,
  /^LA AMBICI[OÓ]N DE\s+(.+)$/i,
  /^EL TRATO DE\s+(.+)$/i,
  /^LA MUERTE DE\s+(.+)$/i,
  /^EL ASESINATO DE\s+(.+)$/i,
  /^TIENDA DE\s+(.+)$/i,
  /^EL TESORO DE\s+(.+)$/i,
];

function deriveNpcs(sections, book) {
  const found = [];
  const seen = new Map();
  const add = (rawName, role = '') => {
    const name = validPersonName(rawName);
    if (!name) return;
    const key = normalizeTitle(name);
    if (!key) return;
    if (found.some((entry) => normalizeTitle(entry.name).split(' ').includes(key) || key.split(' ').includes(normalizeTitle(entry.name)))) return;
    const existing = seen.get(key);
    if (existing) {
      if (!existing.role && role) existing.role = role;
      return;
    }
    const entry = { name, role: trimTo(role, 140) };
    seen.set(key, entry);
    found.push(entry);
  };

  const addListed = (rawName, role = '') => {
    const name = clean(rawName).replace(/[\s,;:.]+$/g, '');
    if (name.length < 3 || name.length > 42 || /\d/.test(name) || /[()\[\]{}]/.test(name)) return;
    if (PERSON_NOISE_WORDS.test(name)) return;
    const words = name.split(/\s+/);
    if (words.length > 4) return;
    if (words.some((word) => PERSON_BAD_SUFFIX.test(word.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '')))) return;
    const letters = name.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
    const caps = letters.length >= 3 && letters === letters.toUpperCase();
    const title = words.filter((word) => !isConnector(word)).every((word) => /^[A-ZÁÉÍÓÚÑÜ][a-záéíóúñü'’-]+$/.test(word));
    if (!caps && !title) return;
    const key = normalizeTitle(name);
    if (!key || seen.has(key)) return;
    const entry = { name, role: trimTo(role, 140) };
    seen.set(key, entry);
    found.push(entry);
  };

  sections.forEach((section) => {
    if (!section.paragraphs.length) return;
    const heading = clean(section.heading);
    if (/^(?:important|key)\s+nonplayer\s+characters?$|^nonplayer\s+characters?$/i.test(heading)) {
      section.paragraphs.forEach((paragraph) => {
        const text = clean(paragraph);
        const row = text.match(/^([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){1,3})\s*\(([^)]{3,80})\)\.\s*(.*)$/);
        if (row) {
          addListed(row[1], `${row[2]} — ${firstSentence(row[3])}`);
          return;
        }
        const lead = text.match(/^([A-Z][A-Za-z'’-]+(?:\s+[A-Z][A-Za-z'’-]+){1,3})\s*\(see appendix [^)]*\)/);
        if (lead) addListed(lead[1]);
      });
    }
    if (section.type === 'pnj') {
      if (/personajes pregenerados|pregenerados/i.test(heading)) {
        section.paragraphs.forEach((paragraph) => {
          const value = clean(paragraph).replace(/^[^\p{L}]+/u, '').replace(/[\s.]+$/g, '');
          if (value.length < 3 || value.length > 60 || /\d/.test(value) || /[:()\[\]]/.test(value) || value.split(/\s+/).length > 5) return;
          if (value === value.toUpperCase()) return;
          const key = normalizeTitle(value);
          if (!key || seen.has(key)) return;
          const entry = { name: value, role: '' };
          seen.set(key, entry);
          found.push(entry);
        });
      }
      if (/pnj\s+(?:principal|importante)|dramatis/i.test(heading)) {
        section.paragraphs.forEach((paragraph) => {
          const text = clean(paragraph);
          const table = [...text.matchAll(/([A-ZÁÉÍÓÚÑ][\p{L}'’.-]+(?:\s+(?:de|del|la|las|los|el|y|von|van)\s+[\p{L}'’.-]+|\s+[A-ZÁÉÍÓÚÑ][\p{L}'’.-]+){0,3})\s*(?:\[[^\]]+\]|—)/gu)];
          if (table.length) {
            table.forEach((match, index) => {
              const start = (match.index || 0) + match[0].length;
              const end = index + 1 < table.length ? table[index + 1].index : text.length;
              const role = text.slice(start, end).replace(/^\s*[—–-]?\s*/, '').replace(/\s+\d{1,3}\s*$/, '');
              add(match[1], role);
            });
            return;
          }
          const tokens = text.split(/\s+/);
          const picked = [];
          let index = 0;
          for (; index < tokens.length && picked.length < 5; index += 1) {
            const token = tokens[index];
            if (isConnector(token) && picked.length) {
              picked.push(token);
              continue;
            }
            if (!startsUpper(token)) break;
            if (NPC_ROLE_WORDS.test(token) || PERSON_NOISE_WORDS.test(token) || PERSON_BAD_SUFFIX.test(token)) break;
            picked.push(token);
          }
          while (picked.length && isConnector(picked[picked.length - 1])) picked.pop();
          if (!picked.length) return;
          const rest = tokens.slice(index).join(' ').split(/\s+(?:Cap[ií]tulo|Ap[eé]ndice)\s+\d+/i)[0];
          add(picked.join(' '), rest);
        });
      }
    }
    let cueName = '';
    for (const cue of NPC_CUES) {
      const match = heading.match(cue);
      if (match) {
        cueName = match[1];
        break;
      }
    }
    if (cueName) add(cueName);
  });

  const compact = (value) => normalizeTitle(value).replace(/[^a-z0-9]/g, '');
  const enNames = book?.npcNames || [];
  if (enNames.length) {
    const enStatLine = /^(?:Tiny|Small|Medium|Large|Huge|Gargantuan)\s+[A-Za-z]/;
    const enAlignment = /^(?:Chaotic|Lawful|Neutral|Good|Evil|Unaligned|Any)\b/i;
    enNames.forEach((name) => {
      const key = compact(name);
      if (!key) return;
      const matches = sections.filter((section) => section.paragraphs.length && compact(section.heading).includes(key));
      if (!matches.length) return;
      const paragraphs = matches.flatMap((section) => section.paragraphs.map(clean)).filter(Boolean);
      const nameWord = name.split(/\s+/)[0].toLowerCase();
      const alignment = paragraphs.find((paragraph) => enAlignment.test(paragraph));
      const stat = paragraphs.find((paragraph) => enStatLine.test(paragraph));
      const mention = paragraphs.find(
        (paragraph) => paragraph.length >= 40 && !enStatLine.test(paragraph) && new RegExp(`\\b${nameWord}\\b`, 'i').test(paragraph),
      );
      const desc = paragraphs.find((paragraph) => !enStatLine.test(paragraph) && !/^Armor Class\b/i.test(paragraph));
      let role = '';
      if (alignment) role = alignment.split(/\bIdeals?:/i)[0];
      else if (stat) role = stat.split(/\bArmor Class\b/i)[0];
      else if (mention) role = firstSentence(mention);
      else if (desc) role = firstSentence(desc);
      add(name, trimTo(role, 140));
    });
  }

  const limit = book?.id === 'tirania-de-dragones' ? 30 : 14;
  return found.slice(0, limit);
}

const PLACE_CUE = /\b(?:sala|sal[oó]n|salas|salones|c[aá]mara|templo|torre|castillo|palacio|ciudad|pueblo|aldea|villa|taberna|posada|cripta|catacumba|tumba|santuario|guarida|cueva|caverna|mina|bosque|monte|monta[ñn]a|valle|r[ií]o|lago|puerto|mercado|plaza|puente|fortaleza|basti[oó]n|ruinas|colina|pico|isla|camino|senda|puerta|portal|faro|granja|mansi[oó]n|comedor|dormitorio|cocina|patio|jard[ií]n|t[uú]nel|mazmorra|trono|biblioteca|laboratorio|armer[ií]a|establo|establos|muelle|muelles|acantilado|alcantarilla|cementerio|campamento|refugio|mirador|observatorio|fuerte|frontera|bah[ií]a|selva|jungla|desierto|pantano|ci[eé]naga|ca[ñn][oó]n|colinas|picos|tierras|cubil|forja|iceberg|pozo|fano|osario|bazar|lonja|coliseo|pabell[oó]n|anfiteatro|destiler[ií]a|sauna|gruta|auditorio|dique|fort[ií]n|muralla|calle|callej[oó]n|molino|mausoleo|galer[ií]a|pasadizo|claustro|invernadero|arroyo|ci[eé]naga|ladera|cumbre|acantilado|risco|puerto|embarcadero|mercado|posada|taberna|tienda|granja|caba[ñn]a|choza|finca|hacienda|estancia|rancho|cementerio|osario|criptas|torre[oó]n|faro|dique|puente|vado|garganta|barranco|ca[ñn]ada|grieta|simas?|abismo|cueva|caverna|gruta|t[uú]nel|galer[ií]a|cripta|santuario|templo|capilla|monasterio|abad[ií]a|fortaleza|castillo|palacio|fort[ií]n|basti[oó]n|torre|atalaya|faro|muralla|puerta|portal|puente|alcantarilla|cloaca|room|chamber|hall|temple|tower|castle|palace|city|town|village|tavern|inn|crypt|catacomb|tomb|shrine|lair|cave|caves|cavern|mine|forest|mountain|valley|river|lake|harbor|port|market|plaza|bridge|fortress|bastion|ruins|hill|peak|island|road|path|gate|portal|lighthouse|farm|mansion|dining|bedroom|kitchen|courtyard|garden|tunnel|dungeon|throne|library|laboratory|armory|stable|stables|dock|docks|cliff|sewer|cemetery|camp|refuge|lookout|observatory|keep|border|bay|jungle|desert|swamp|marsh|canyon|hills|peaks|lands|forge|iceberg|well|ossuary|bazaar|coliseum|pavilion|amphitheater|distillery|sauna|grotto|auditorium|dike|wall|street|alley|mill|mausoleum|gallery|passage|cloister|greenhouse|stream|ridge|summit|crag|wharf|shop|cabin|hut|ranch|estate|spire|vault|sanctum|lodge|woods|wood|ice|roadhouse|stronghold|rooftop|cellar|basement|attic|balcony|terrace|yard|grounds)\b/i;
const PLACE_NUMBERED = /^(?:[A-ZÁÉÍÓÚ]\d+[a-z]?|\d+[a-z]?|[A-Z]|[IVXLC]+)[.)]?\s+(\S.*)$/;
const PLACE_SKIP_HEAD = /^(?:cap[ií]tulo|capitulo|episodio|acto|parte|ap[eé]ndice|preludio|introducci[oó]n|encuentros?|tablas?|listado|índice|eventos?|ganchos?|recompensas?|tesoro|tabla|mapa|gu[ií]a|resumen|sinopsis|contenidos?|cr[eé]ditos?|personajes?|pnjs?|npc|monstruos?|criaturas?|arma|armas|objeto|objetos|hechizo|conjuros?|dotes?|rasgos?|subclases?|clases?|razas?|trasfondos?|dominios?|equipo|reglas?|opciones?|avance|niveles?|misiones?|notas?|historia|descripci[oó]n|combate|encuentro|aleatorios?|especiales?|aventura|aventuras|final|conclusi[oó]n|prólogo|ep[ií]logo|dramatis|personae|barra lateral)\b/i;

const PLACE_NOISE_EN = /\b(?:encounter|encounters|random|treasure|events?|specials?|adventures?|missions?|hooks?|final|conclusion|transition|interlude|appendix|chapter|chapters|episode|act|part|prelude|level|map|maps|table|tables|list|guide|summary|synopsis|introduction|contents|credits|characters?|npcs?|npc|enem(?:y|ies)|all(?:y|ies)|villains?|monsters?|creatures?|rests?|advancement|sidebar|notes?|rules?|options?|domains?|spells?|backgrounds?|equipment|weapons?|armou?r|tools?|languages?|feats?|traits?|subclasses?|classes?|races?|magic|powers?|actions?|reactions?|attributes?|skills?|saves?|senses?|challenge|speed|immunit(?:y|ies)|resistances?|vulnerabilit(?:y|ies)|conditions?|situations?|battles?|sieges?|escape|rescue|travel|journey|expedition|arrival|retreat|war|attacks?|defense|pursuit|areas?|location|hazards?|traps?|puzzles?|riddles?|clues?|hints?|secrets?|plots?|stor(?:y|ies)|tales?|legends?|lore|history|origins?|past|present|future|times?|ages?|years?|months?|weeks?|days?|hours?|minutes?|rounds?|turns?|moments?|developments?|tactics?|features?|overview|background|outline|setups?|follow-ups?|rewards?|aftermath|sidebars?|boxes?|text|read aloud|dm|gm|was|were|will|would|could|should|can|founded|built|named)\b/i;
const GENERIC_SINGLE_PLACES_EN = /^(?:temple|cemetery|entrance|exit|access|kitchen|dining|hall|hallway|corridor|bridge|plaza|mill|stables|stable|garden|sauna|bath|baths|room|rooms|tomb|tombs|market|bazaar|church|courtyard|patio|tower|towers|chamber|chambers|crypt|crypts|cavern|caverns|cave|caves|forest|lake|river|village|town|city|palace|castle|throne|mine|mines|camp|camping|refuge|observatory|tunnel|tunnels|dungeon|dungeons|gallery|wall|walls|fortress|ruins|lair|shrine|monastery|abbey|chapel|vault|sanctum|keep|lodge|house|manor|mansion|estate|farm|inn|tavern|shop|spire|gate|gates|dock|docks|harbor|port|cliff|cliffs|sewer|sewers|street|alley|road|path|trail|hill|peak|ridge|summit|valley|island|bay|coast|shore|beach|swamp|marsh|jungle|desert|canyon|stream|creek|waterfall|pool|pit|abyss|chasm|area|level|floor|roof|rooftop|cellar|basement|attic|balcony|terrace|yard|grounds|gatehouse|barbican|rampart|watchtower|well|pit|hallway|pathway)$/i;
const GENERIC_SINGLE_PLACES = /^(?:templo|cementerio|cementerios|entrada|salida|acceso|cocina|comedor|pasillo|corredor|cochera|puente|plaza|molino|establos|establo|jard[ií]n|sauna|ba[ñn]o|ba[ñn]os|sal[oó]n|tumba|tumbas|lonja|bazar|iglesia|patio|torre|sala|salas|c[aá]mara|c[aá]maras|cripta|criptas|caverna|cavernas|cueva|cuevas|bosque|lago|r[ií]o|aldea|villa|ciudad|pueblo|palacio|castillo|trono|cueva|mina|minas|campamento|refugio|observatorio|t[uú]nel|mazmorra|mazmorras|residencias|antec[aá]mara|antesala|galer[ií]a|muralla|fortaleza|ruinas|guarida|santuario|monasterio|abad[ií]a|capilla|estancia|habitaci[oó]n|bodega|almac[eé]n|armer[ií]a|biblioteca|laboratorio|auditorio|anfiteatro|gruta|cascada|cima|cumbre|ladera|valle|colina|monte|monta[ñn]a|isla|puerto|mercado|camino|senda|portal|faro|granja|mansi[oó]n|torre[oó]n|foso|s[oó]tano|terraza|balc[oó]n|azotea|establo|cuadra|cobertizo|embarcadero|dique|fort[ií]n|coliseo|pabell[oó]n|anillo|estatua|fuente|sarc[oó]fago|altar|vest[ií]bulo|pasadizo|claustro|invernadero|caba[ñn]a|choza|rancho|finca|hacienda|arroyo|garganta|barranco|simas?|abismo|puerta|portal|vado)$/i;
const PLACE_BAD_START = /^(?:en|a|al|con|sin|por|para|de|del|entre|sobre|bajo|hasta|desde|ante|tras|the|a|an|in|on|at|to|for|with|from|by|of|into|onto|over|under|between|through|during|after|before|against|about|as|than|and|or|but|if|when|while|where|what|who|which|this|that|these|those|his|her|their|its|our|your|my|no|not|all|some|any|each|every|both|other|another|such|only|also|just|then|so|how|why|save|stop|find|meet|reach|enter|leave|escape|survive|defend|attack|protect|destroy|kill|rescue|capture|follow|track|hunt|search|explore|investigate|discover|travel|return|arrive|visit|approach|avoid|hide|speak|talk|question|help|aid|join|fight|face|deal|handle|prepare|plan|start|begin|end|finish|continue|keep|hold|bring|send|call|choose|gather|build|break|make|take|get|give)\s+/i;
const PLACE_PEOPLE_PREFIX = /^(?:centinelas?|guards?|sentries|sentry|dwarves|dwarfs|refugees|villagers|townsfolk|people|men|women|children|adventurers|explorers|seekers|prisoners|captives|merchants|bandits|pirates|cultists|skeletons|zombies|wolves|spiders|beasts|family|brothers|giants|ogres|trolls|druids|mages|wizards|witches|lords|bearers|harpers|soldiers|knights|priests|followers|servants|slaves|workers|miners|farmers|sailors|warriors|guardias?|enanos?|enanas?|refugiados?|aldeanos?|habitantes?|gente|hombres?|mujeres?|ni[ñn]os?|aventureros?|exploradores?|buscadores?|prisioneros?|cautivos?|mercaderes?|bandidos?|piratas?|cultistas?|esqueletos?|zombis?|lobos?|ara[ñn]as?|bestias?|familia|hermanos?|gigantes?|ogros?|trolls?|druidas?|magos?|brujas?|se[ñn]ores?|portadores?|arpistas?)\b/i;
const PLACE_BAD_FIRST = /^(?:acerc[aá]ndose|[aá]proxim[aá]ndose|llegando|visitando|explorando|viajando|yendo|volviendo|entrando|saliendo|huyendo|buscando|enfrent[aá]ndose|hablando|ayudando|investigando|atacando|defendiendo|escapando|regresando|usando|preparando|comenzando|terminando|reuniendo|conociendo|descubriendo|planeando|dirigiendo|jugando|creando|approaching|arriving|visiting|exploring|traveling|travelling|going|returning|entering|leaving|fleeing|seeking|facing|talking|helping|investigating|attacking|defending|escaping|using|preparing|starting|beginning|finishing|ending|gathering|meeting|discovering|planning|leading|playing|creating|running|fighting|surviving|stopping|saving|destroying|finding|tracking|following|guarding|protecting|serving|ruling|joining|breaking|building|making|taking|getting|giving|keeping|holding|bringing|sending|calling|choosing|crossing|climbing|flying|sailing|riding|hiding|watching|waiting|listening|reading|writing|opening|closing|moving|passing|speaking|shouting|whispering|singing|dancing|eating|drinking|sleeping|waking|working|trying|looking|calling)\b/i;
const normalizePlaceCasing = (raw) => {
  const cleaned = clean(raw).replace(/[\s,;:.¡!¿?"“”]+$/g, '');
  return cleaned
    .split(/\s+/)
    .map((word, index) => {
      const bare = word.replace(/[^A-Za-zÁÉÍÓÚÑÜáéíóúñü]/g, '');
      if (!bare) return word;
      if (index > 0 && LIST_STOP_WORDS.test(bare)) return word.toLowerCase();
      if (bare.length > 1 && bare === bare.toUpperCase()) {
        return word
          .toLowerCase()
          .split('-')
          .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part))
          .join('-');
      }
      return word;
    })
    .join(' ');
};
const placeKey = (name) =>
  normalizeTitle(name)
    .split(/\s+/)
    .filter((word) => word && !LIST_STOP_WORDS.test(word))
    .join(' ');
const validPlaceName = (raw) => {
  const name = normalizePlaceCasing(raw).replace(/^The\s+/, '');
  if (name.length < 3 || name.length > 55) return '';
  if (/\d/.test(name) || /[()\[\]{}]/.test(name) || /[.;:…]/.test(name)) return '';
  const flat = normalizeTitle(name);
  if (PLACE_NOISE_WORDS.test(flat) || PLACE_NOISE_EN.test(flat) || PLACE_SKIP_HEAD.test(flat) || PLACE_BAD_START.test(flat) || PLACE_PEOPLE_PREFIX.test(flat) || PLACE_BAD_FIRST.test(flat)) return '';
  if (/^puertas?\s+(?!de\b|del\b|al\b|a\b)/i.test(name)) return '';
  const words = name.split(/\s+/);
  if (words.length > 6) return '';
  if (/(?:ando|iendo|ándose|éndose)$/i.test(words[0])) return '';
  if (words[0].toLowerCase().endsWith('mente')) return '';
  if (LIST_STOP_WORDS.test(words[words.length - 1])) return '';
  if (words.length === 1 && (GENERIC_SINGLE_PLACES.test(name) || GENERIC_SINGLE_PLACES_EN.test(name))) return '';
  if (!words.every((word, index) => /^[A-ZÁÉÍÓÚÑÜ]/.test(word) || (index > 0 && LIST_STOP_WORDS.test(word)))) return '';
  return name;
};

function derivePlaces(sections, book) {
  const queue = [];
  const seen = new Set();
  const addPlace = (raw, section, priority) => {
    const name = validPlaceName(raw);
    if (!name) return;
    const key = placeKey(name);
    if (!key || seen.has(key)) return;
    seen.add(key);
    const body = section.paragraphs.find((paragraph) => clean(paragraph).length >= 70) || section.paragraphs.reduce((best, paragraph) => (clean(paragraph).length > clean(best).length ? paragraph : best), section.paragraphs[0]);
    queue.push({ name, secret: trimTo(body, 160), priority, index: queue.length });
  };
  const compact = (value) => normalizeTitle(value).replace(/[^a-z0-9]/g, '');
  (book?.placeNames || []).forEach((rawName, order) => {
    const name = validPlaceName(rawName);
    const key = placeKey(name || rawName);
    if (!name || !key || seen.has(key)) return;
    const compactKey = compact(name);
    const matches = sections.filter((section) => section.paragraphs.length && compact(section.heading).includes(compactKey));
    if (!matches.length) return;
    const exact = matches.find((section) => {
      const headingKey = compact(section.heading);
      return headingKey === compactKey || headingKey === `the${compactKey}`;
    });
    const chapter = matches.find((section) => /^chapter/i.test(section.heading));
    const best = [exact, chapter, ...matches].find((section) => section && section.paragraphs.some((paragraph) => clean(paragraph).length >= 60)) || matches[0];
    const body = best.paragraphs.find((paragraph) => clean(paragraph).length >= 60) || best.paragraphs[0];
    seen.add(key);
    queue.push({ name, secret: trimTo(body, 160), priority: -1, index: order });
  });
  sections.forEach((section) => {
    if (!section.paragraphs.length) return;
    const heading = clean(section.heading);
    if (!heading || heading.length > 80) return;
    if (/^(?:da la vuelta a la carta|lee (?:el|la|lo) siguiente)/i.test(clean(section.paragraphs[0]))) return;
    const mapMatch = heading.match(/^mapa\s*:\s*(.+)$/i);
    if (mapMatch) {
      addPlace(mapMatch[1], section, 0);
      return;
    }
    const numbered = heading.match(PLACE_NUMBERED);
    if (numbered) {
      const rest = clean(numbered[1]).replace(/\s*\(.*$/, '');
      if (rest.length > 55 || PLACE_SKIP_HEAD.test(rest) || /[.;:…()[\]{}]/.test(rest)) return;
      const words = rest.split(/\s+/);
      if (words.length > 6) return;
      const valid = validPlaceName(rest);
      if (!valid) return;
      const singleLetter = /^[A-Z]\s/.test(heading);
      if (singleLetter && !PLACE_CUE.test(rest)) return;
      addPlace(rest, section, PLACE_CUE.test(rest) ? 1 : 2);
      return;
    }
    if (PLACE_CUE.test(heading)) addPlace(heading, section, 0);
  });
  queue.sort((a, b) => a.priority - b.priority || a.index - b.index);
  const limit = book?.id === 'tirania-de-dragones' ? 14 : 12;
  return queue.slice(0, limit).map(({ name, secret }) => ({ name, secret }));
}

function applySectionTranslation(book, sections) {
  if (!book.i18nSections) return;
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, book.i18nSections), 'utf8'));
  let missing = 0;
  const translate = (value) => {
    if (!value?.trim()) return value;
    if (value in map) return map[value];
    missing += 1;
    return value;
  };
  for (const section of sections) {
    section.heading = translate(section.heading);
    section.paragraphs = section.paragraphs.map(translate);
  }
  if (missing > 0) console.warn(`[traducción incompleta] ${book.i18nSections}: ${missing} textos sin traducir`);
}

function applyLocalization(book, guide, moduleData) {
  if (!book.i18n) return;
  const es = JSON.parse(fs.readFileSync(path.join(ROOT, book.i18n), 'utf8'));
  if (moduleData) {
    Object.assign(moduleData, {
      hook: es.hook,
      synopsis: es.synopsis,
      openingScene: es.openingScene,
      antagonist: es.antagonist,
    });
    moduleData.chapters = es.chapters.map((chapter, index) => ({
      title: chapter.title,
      text: chapter.text,
      sessionPlan: {
        hook: chapter.hook,
        startingPlace: '',
        obstacle: chapter.obstacle,
        climax: chapter.climax,
        nextLead: es.chapters[index + 1]?.title || '',
      },
    }));
    moduleData.encounters = es.chapters.slice(0, 8).map((chapter) => chapter.title);
    moduleData.quests = es.chapters.map((chapter) => ({ title: chapter.title, status: 'Activa' }));
    moduleData.npcs = es.npcs.map((npc) => ({ ...npc, attitude: 'Neutral' }));
    moduleData.places = es.places;
  }
  if (guide) {
    guide.scenes = es.chapters.map((chapter, index) => {
      const passages = readingChunks(trimTo(chapter.narration, 1400));
      return {
        id: `scene-${book.id}-${index}`,
        title: chapter.title,
        narration: passages[0] || '',
        passages,
        notes: (chapter.notes || []).map((note) => trimTo(note, 260)),
        type: 'escena',
      };
    });
    guide.opening = guide.scenes[0]?.narration || '';
  }
}

function buildModule(book, chapters, sections) {
  const first = chapters[0];
  const npcs = deriveNpcs(sections, book).map((npc) => ({
    name: npc.name,
    role: npc.role,
    attitude: 'Neutral',
  }));
  const places = derivePlaces(sections, book);
  return {
    id: `pdf-${book.id}`,
    fromPdf: true,
    pdfId: book.id,
    name: book.name,
    minLevel: book.minLevel,
    maxLevel: book.maxLevel,
    theme: book.theme,
    summary: book.summary,
    hook: firstSentence(first?.paragraphs?.[0] || ''),
    synopsis: trimTo(first?.paragraphs?.slice(0, 2).join(' ') || '', 700) || book.summary,
    openingScene: trimTo(first?.paragraphs?.[0] || '', 420),
    antagonist: '',
    encounters: chapters.map((chapter) => chapter.title).slice(0, 8),
    rewards: '',
    dmTips: '',
    chapters: chapters.map((chapter, index) => {
      const paragraphs = chapter.paragraphs;
      const next = chapters[index + 1];
      return {
        title: trimTo(chapter.title, 110),
        text: trimTo(paragraphs.slice(0, 2).join(' '), 520),
        sessionPlan: {
          hook: firstSentence(paragraphs[0] || ''),
          startingPlace: '',
          obstacle: firstSentence(paragraphs[1] || ''),
          climax: firstSentence(paragraphs[paragraphs.length - 1] || ''),
          nextLead: next ? trimTo(next.title, 110) : '',
        },
      };
    }),
    quests: chapters.map((chapter) => ({ title: trimTo(chapter.title, 110), status: 'Activa' })),
    npcs,
    places,
  };
}

const writeIfChanged = (filePath, content) => {
  if (fs.existsSync(filePath) && fs.readFileSync(filePath, 'utf8') === content) return;
  fs.writeFileSync(filePath, content);
};

async function processBook(book) {
  const source = book.source || path.join(SOURCE_DIR, book.file);
  if (!fs.existsSync(source)) {
    console.warn(`[falta] ${book.file}`);
    return null;
  }
  const started = Date.now();
  let text;
  let pages;
  if (book.ocrText) {
    const ocrPath = path.join(ROOT, book.ocrText);
    if (!fs.existsSync(ocrPath)) {
      console.warn(`[falta texto OCR] ${book.ocrText}`);
      return null;
    }
    const raw = fs.readFileSync(ocrPath, 'utf8');
    const markers = [...raw.matchAll(/^===== PAGE (\d+) =====$/gm)];
    pages = markers.reduce((max, match) => Math.max(max, Number(match[1])), 0);
    text = raw.replace(/^===== PAGE \d+ =====$/gm, '');
  } else {
    ({ text, pages } = await extractTextFromPdf(source));
  }
  const formatted = formatCampaignSections(text);
  let sections = formatted.sections;
  applySectionTranslation(book, sections);
  if (book.ocrText) {
    const before = sections.length;
    sections = cleanOcrSections(sections);
    console.log(`[limpieza OCR] ${book.name}: ${before - sections.length} secciones ilegibles quitadas`);
  }
  if (!sections.some((section) => section.paragraphs.length > 0)) {
    console.warn(`[sin texto] ${book.name} (${pages} pág.) — escaneado o sin capa de texto`);
    return null;
  }
  const chapters = book.kind === 'adventure' ? findChapters(text, book) : [];
  const playable = chapters.length >= 2 && !book.excerpt;
  const guide = playable ? buildBuiltinGuide(book, chapters, sections) : null;
  const record = {
    id: book.id,
    name: book.name,
    fileName: book.file,
    kind: book.kind,
    pages,
    size: fs.statSync(source).size,
    minLevel: book.minLevel ?? null,
    maxLevel: book.maxLevel ?? null,
    theme: book.theme || '',
    summary: book.summary || '',
    sections,
    ...(guide ? { guide } : {}),
  };
  const moduleData = playable ? buildModule(book, chapters, sections) : null;
  applyLocalization(book, guide, moduleData);
  const target = path.join(OUT_DIR, `${book.id}.json`);
  writeIfChanged(target, JSON.stringify(record));
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(
    `[ok] ${book.name} · ${pages} pág. · ${sections.length} secciones` +
      `${guide ? ` · ${chapters.length} capítulos` : ''}` +
      ` · ${(fs.statSync(target).size / 1024 / 1024).toFixed(2)} MB · ${seconds}s`,
  );
  return { book, record, moduleData };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const filter = process.argv[2] ? new RegExp(process.argv[2], 'i') : null;
  const books = CATALOG.filter((book) => !filter || filter.test(book.id));
  const results = [];
  for (const book of books) {
    const result = await processBook(book);
    if (result) results.push(result);
  }
  const toManifestEntry = ({ book, record, moduleData }) => ({
    id: book.id,
    name: book.name,
    kind: book.kind,
    excerpt: Boolean(book.excerpt),
    pages: record.pages,
    size: record.size,
    theme: record.theme,
    summary: record.summary,
    minLevel: record.minLevel,
    maxLevel: record.maxLevel,
    sectionCount: record.sections.length,
    counts: record.sections.reduce((acc, section) => {
      acc[section.type] = (acc[section.type] || 0) + 1;
      return acc;
    }, {}),
    sceneCount: moduleData ? record.guide.scenes.length : 0,
    module: moduleData,
  });
  const writeOutputs = (manifest) => {
    writeIfChanged(path.join(OUT_DIR, 'index.json'), JSON.stringify(manifest, null, 2));
    const builtinPdfs = manifest.map(({ module: _module, ...meta }) => meta);
    const builtinModules = manifest.map((entry) => entry.module).filter(Boolean);
    const generated = `// Generado por tools/build-campaign-library.mjs. No editar a mano.\nexport const BUILTIN_PDFS = ${JSON.stringify(builtinPdfs, null, 2)};\n\nexport const BUILTIN_CAMPAIGN_MODULES = ${JSON.stringify(builtinModules, null, 2)};\n`;
    writeIfChanged(path.join(ROOT, 'src', 'data', 'builtinCampaigns.js'), generated);
  };
  if (filter) {
    const indexPath = path.join(OUT_DIR, 'index.json');
    if (results.length && fs.existsSync(indexPath)) {
      const manifest = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
      for (const result of results) {
        const entry = toManifestEntry(result);
        const index = manifest.findIndex((item) => item.id === entry.id);
        if (index >= 0) manifest[index] = entry;
        else manifest.push(entry);
      }
      writeOutputs(manifest);
      console.log(`\nÍndice y builtinCampaigns.js actualizados con ${results.length} libro(s).`);
    }
    results.forEach(({ moduleData }) => {
      if (moduleData) {
        console.log(`\nMódulo: ${moduleData.name}`);
        console.log('Capítulos:', moduleData.chapters.map((c) => c.title));
        console.log('Misiones:', moduleData.quests.length, '| Gancho:', moduleData.hook);
        console.log('PNJ:', moduleData.npcs.map((npc) => `${npc.name} (${npc.role.slice(0, 50)})`).join(' | '));
        console.log('Lugares:', moduleData.places.map((place) => `${place.name} [${place.secret.slice(0, 40)}]`).join(' | '));
      }
    });
    console.log(`\nPrueba filtrada: ${results.length} libros generados.`);
    return;
  }
  const manifest = results.map(toManifestEntry);
  writeOutputs(manifest);
  const total = fs.readdirSync(OUT_DIR).filter((name) => name.endsWith('.json')).reduce(
    (sum, name) => sum + fs.statSync(path.join(OUT_DIR, name)).size,
    0,
  );
  const campaigns = manifest.filter((entry) => entry.module).length;
  console.log(`\nBiblioteca lista: ${manifest.length} libros (${campaigns} campañas) · ${(total / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Mapas omitidos (sin texto): ${MAPS.length}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
