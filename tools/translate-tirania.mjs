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
      map[text] = out[index];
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
      map[text] = translated.join(' ');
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
  console.log(`Listo: ${Object.keys(map).length} textos en ${path.relative(ROOT, OUT_FILE)}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
