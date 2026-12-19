// Traduce al español las secciones OCR de Tiranía de Dragones con el traductor público de Google.
// Genera tools/i18n/tirania-de-dragones.sections.json (mapa texto original -> texto en español).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatCampaignSections } from '../src/utils/pdfText.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OCR_FILE = path.join(ROOT, 'tools', 'ocr', 'tirania-de-dragones.txt');
const OUT_FILE = path.join(ROOT, 'tools', 'i18n', 'tirania-de-dragones.sections.json');
const ENDPOINT = 'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=es';
const MAX_BATCH_CHARS = 4000;
const MAX_BATCH_ITEMS = 40;
const MAX_PIECE_CHARS = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Corrige erratas del OCR (é por g, â por û, etc.) en los valores en español.
// El orden importa: las frases más largas van primero.
export const OCR_FIXES = [
  // Títulos y familia Dra* (orden: frases más largas primero)
  ['Hoard of the Draéon Queen', 'Hoard of the Dragon Queen'],
  ['Mask of the Draéon Queen', 'Mask of the Dragon Queen'],
  ['Draéon Queen', 'Dragon Queen'],
  ['Tyranny of Draéons', 'Tyranny of Dragons'],
  ['Tyrannyof Draéons', 'Tyranny of Dragons'],
  ['TyrannyofDraéons', 'Tyranny of Dragons'],
  ['La Tiranía de Draéons', 'La Tiranía de Dragones'],
  ['Draéonéleam', 'Dragongleam'],
  ['Draéones', 'Dragones'],
  ['draéones', 'dragones'],
  ['Draéons', 'Dragones'],
  ['draéons', 'dragones'],
  ['Draéon', 'Dragón'],
  ['draéon', 'dragón'],

  // Dracorage / Mythal / Faerûn
  ['Dracoraée rnythal', 'Dracorage mythal'],
  ['Dracoraée myta/', 'Dracorage mythal'],
  ['Mytal Dracoraée', 'Mythal Dracorage'],
  ['Dracoraée', 'Dracorage'],
  ['Mytal', 'Mythal'],
  ['Faerân', 'Faerûn'],

  // Nombres propios
  ['B1aéothkus', 'Blagothkus'],
  ['OyaviéWon', 'Oyaviggaton'],
  ['LaiAnéesstun', 'Laiangestun'],
  ['Samardaé', 'Samardag'],
  ['Sulesdeé', 'Sulesdeg'],
  ['Lonénose', 'Longnose'],
  ['Aéetul', 'Agetul'],
  ['caité', 'Caite'],

  // Líneas de PNJ con alineación/raza/clase
  ['Chaotic éood woman moon elffiéhter', 'Elfa de la luna guerrera caótica buena'],
  ['Lawfu/ éood paladín humano masculino', 'Paladín humano masculino legal bueno'],
  ['Neutral éood male halfelfranéer', 'Hombre semelfo explorador neutral bueno'],
  ['Hechicera humana de éood caótica', 'Hechicera humana caótica buena'],
  ['Legal éood male escudo dwarffiéhter', 'Enano de escudo guerrero masculino legal bueno'],
  ['Elffiéhter/druida salvaje masculino neutro', 'Guerrero elfo/druida salvaje masculino neutro'],
  ['Fiéhter humano masculino neutral legal', 'Guerrero humano masculino neutral legal'],
  ['Liéhtfoot Halfliné', 'Mediano Piesligeros'],
  ['Liéhtfoot', 'Piesligeros'],
  ['Halfliné', 'Mediano'],
  ['halfliné', 'mediano'],

  // Conjuros, objetos y monstruos
  ['maéicjar', 'frasco mágico'],
  ['detectar mal andéood', 'detectar el bien y el mal'],
  ['andéood', 'bueno'],
  ['antimaéico', 'antimágico'],
  ['maéica', 'mágica'],
  ['maéico', 'mágico'],
  ['maéic', 'magia'],
  ['auéury', 'augurio'],
  ['baé de Holdiné', 'bolsa de retención'],
  ['baé de tenencia', 'bolsa de retención'],
  ['baé', 'bolsa'],
  ['Holdiné', 'retención'],
  ['Banishiné Tiamat', 'Desterrar a Tiamat'],
  ['banishiné', 'destierro'],
  ['Bullywués', 'Bullywugs'],
  ['bullywués', 'bullywugs'],
  ['Ceilinés', 'Techos'],
  ['Ceiliné', 'Techo'],
  ['ceilinés', 'techos'],
  ['ceiliné', 'techo'],
  ['daééers', 'dagas'],
  ['daééer', 'daga'],
  ['Damaée', 'Daño'],
  ['damaée', 'daño'],
  ['Dunéeon', 'Dungeon'],
  ['gaseous fbrm', 'forma gaseosa'],
  ['fbrm fácil', 'forma gaseosa'],
  ['Froés', 'Ranas'],
  ['froés', 'ranas'],
  ['Foé.', 'Niebla.'],
  ['foé', 'niebla'],
  ['Scraés', 'Scrags'],
  ['scraés', 'scrags'],
  ['Shambliné', 'Montículo arrastrador'],
  ['shambliné', 'montículo arrastrador'],
  ['Usiné the Pool de Diderius', 'Uso del estanque de Diderius'],
  ['Usiné', 'Usando'],
  ['usiné', 'usando'],
  ['Partido Yuan-ti Huntiné', 'Partida de caza yuan-ti'],
  ['Huntiné', 'de caza'],
  ['huntiné', 'de caza'],
  ['Cazadores de Hielo en Barcos Fishiné', 'Cazadores de Hielo en barcos de pesca'],
  ['Fishiné', 'de pesca'],
  ['fishiné', 'de pesca'],
  ['Dragon Siéht', 'Vista de dragón'],
  ['Siéhted', 'Avistado'],
  ['siéhted', 'avistado'],
  ['siéht', 'vista'],
  ['slayiné', 'asesinas'],
  ['suééestion', 'sugerencia'],
  ['tifliné', 'tiflin'],
  ['Dragón Tonéue', 'Lengua de dragón'],
  ['Tonéue', 'Lengua'],
  ['tonéue', 'lengua'],
  ['élifo ofwardiné', 'glifo de protección'],
  ['élyph ofwardiné', 'glifo de protección'],
  ['ofwardiné', 'de protección'],
  ['élyph', 'glifo'],
  ['élifo', 'glifo'],
  ['eneréy', 'energía'],
  ['enéréy', 'energía'],
  ['éreater healiné', 'curación superior'],
  ['éreater', 'superior'],
  ['healiné', 'curación'],
  ['éreatsword', 'espada grande'],
  ['leéendary', 'legendaria'],
  ['Leéend', 'leyenda'],
  ['leéend', 'leyenda'],
  ['cinturón de hill éiant strenéth', 'cinturón de fuerza de gigante de las colinas'],
  ['hill éiant strenéth', 'fuerza de gigante de las colinas'],
  ['éiant strenéth', 'fuerza de gigante'],
  ['éiant', 'gigante'],
  ['éem', 'gema'],
  ['halfelfranéer', 'explorador semelfo'],
  ['dwarffiéhter', 'guerrero enano'],
  ['Elffiéhter', 'Guerrero elfo'],
  ['elffiéhter', 'guerrero elfo'],
  ['Fiéhter', 'Guerrero'],
  ['fiéhter', 'guerrero'],
  ['liéhtniné', 'relámpago'],
  ['mendiné', 'reparación'],
  ['Neéotiatiné con Talis', 'Negociar con Talis'],
  ['neéotiatiné', 'negociando'],
  ['Sendiné', 'Envío'],
  ['sendiné', 'envío'],
  ['éood', 'bueno'],
  ['ésta', 'esta'],
  ['éste', 'este'],
];

export function fixOcr(text) {
  let out = text;
  for (const [from, to] of OCR_FIXES) {
    if (out.includes(from)) out = out.split(from).join(to);
  }
  return out;
}

async function translate(texts) {
  const body = new URLSearchParams();
  for (const text of texts) body.append('q', text);
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8', 'User-Agent': 'Mozilla/5.0' },
        body: body.toString(),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const out = JSON.parse(await res.text());
      if (!Array.isArray(out) || out.length !== texts.length || out.some((item) => typeof item !== 'string')) {
        throw new Error('respuesta inesperada');
      }
      return out;
    } catch (error) {
      if (attempt >= 5) throw error;
      await sleep(1500 * attempt);
    }
  }
}

// Corta un texto largo por frases para no superar el límite del traductor.
function splitText(text) {
  if (text.length <= MAX_PIECE_CHARS) return [text];
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const parts = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > MAX_PIECE_CHARS) {
      parts.push(current.trim());
      current = '';
    }
    for (let i = 0; i < sentence.length; i += MAX_PIECE_CHARS) {
      const piece = sentence.slice(i, i + MAX_PIECE_CHARS);
      if (i + MAX_PIECE_CHARS >= sentence.length) current += piece;
      else parts.push(piece.trim());
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts.filter(Boolean);
}

async function main() {
  const raw = fs.readFileSync(OCR_FILE, 'utf8').replace(/^===== PAGE \d+ =====$/gm, '');
  const { sections } = formatCampaignSections(raw);
  const map = fs.existsSync(OUT_FILE) ? JSON.parse(fs.readFileSync(OUT_FILE, 'utf8')) : {};
  let normalized = false;
  for (const key of Object.keys(map)) {
    const fixed = fixOcr(map[key]);
    if (fixed !== map[key]) {
      map[key] = fixed;
      normalized = true;
    }
  }
  const needed = new Set();
  for (const section of sections) {
    if (section.heading?.trim()) needed.add(section.heading);
    for (const paragraph of section.paragraphs) if (paragraph?.trim()) needed.add(paragraph);
  }
  const pending = [...needed].filter((text) => !(text in map));
  console.log(`Secciones: ${sections.length} · textos únicos: ${needed.size} · pendientes: ${pending.length}`);

  const save = () => fs.writeFileSync(OUT_FILE, JSON.stringify(map));
  let batch = [];
  let batchChars = 0;
  let done = 0;
  const flush = async () => {
    if (batch.length === 0) return;
    const texts = batch;
    batch = [];
    batchChars = 0;
    const out = await translate(texts);
    texts.forEach((text, index) => {
      map[text] = fixOcr(out[index]);
    });
    done += texts.length;
    save();
    console.log(`Traducidos ${done}/${pending.length}`);
    await sleep(120);
  };

  for (const text of pending) {
    if (text.length > MAX_PIECE_CHARS) {
      await flush();
      const translated = [];
      for (const piece of splitText(text)) {
        translated.push((await translate([piece]))[0]);
        await sleep(120);
      }
      map[text] = fixOcr(translated.join(' '));
      done += 1;
      save();
      console.log(`Traducidos ${done}/${pending.length}`);
      continue;
    }
    if (batch.length >= MAX_BATCH_ITEMS || batchChars + text.length > MAX_BATCH_CHARS) await flush();
    batch.push(text);
    batchChars += text.length;
  }
  await flush();
  if (normalized) save();
  console.log(`Listo: ${Object.keys(map).length} textos en ${path.relative(ROOT, OUT_FILE)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
