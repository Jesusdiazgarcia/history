import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { formatCampaignSections } from '../src/utils/pdfText.js';
import { fixOcr } from './translate-tirania.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OCR_FILE = path.join(ROOT, 'tools', 'ocr', 'tirania-de-dragones.txt');
const MAP_FILE = path.join(ROOT, 'tools', 'i18n', 'tirania-de-dragones.sections.json');

const map = JSON.parse(fs.readFileSync(MAP_FILE, 'utf8'));
const raw = fs.readFileSync(OCR_FILE, 'utf8').replace(/^===== PAGE \d+ =====$/gm, '');
const { sections } = formatCampaignSections(raw);

const ENGLISH_STOP_WORDS = /\b(the|and|of|to|in|is|are|was|were|for|with|from|that|this|you|your|will|can|not|but|have|has|into|when|where|which|what|who|how|why)\b/;

// Palabras que pueden quedar en inglés porque son títulos, marcas o nombres propios.
const ENGLISH_ALLOWED = /Hoard of the Dragon Queen|The Rise of Tiamat|Tyranny of Dragons|DUNGEONS & DRAGONS|Wizards of the Coast|Cult of the Dragon/g;

const uniqueTexts = () => {
  const needed = new Set();
  for (const section of sections) {
    if (section.heading?.trim()) needed.add(section.heading);
    for (const paragraph of section.paragraphs) if (paragraph?.trim()) needed.add(paragraph);
  }
  return [...needed];
};

describe('traducción de Tiranía de Dragones', () => {
  it('tiene una entrada para cada encabezado y párrafo del OCR', () => {
    const missing = uniqueTexts().filter((text) => !(text in map));
    expect(missing).toEqual([]);
    for (const [source, translated] of Object.entries(map)) {
      expect(translated, `traducción vacía para: ${source.slice(0, 80)}`).toBeTypeOf('string');
      if (source !== translated) expect(translated.trim().length).toBeGreaterThan(0);
    }
  });

  it('no deja textos en inglés sin traducir', () => {
    const untranslated = Object.entries(map).filter(([source, translated]) => {
      if (source !== translated) return false;
      // Las líneas todo en mayúsculas, códigos y nombres propios se dejan como están.
      const lowerWords = source.match(/\b[a-z]{2,}\b/g) || [];
      if (lowerWords.length < 2) return false;
      return ENGLISH_STOP_WORDS.test(source);
    });
    expect(untranslated.map(([source]) => source)).toEqual([]);
  });

  it('no conserva frases en inglés dentro de las traducciones', () => {
    const leftovers = [];
    for (const [source, translated] of Object.entries(map)) {
      if (source === translated) continue;
      const cleaned = translated.replace(ENGLISH_ALLOWED, ' ');
      if (/\b(?:of the|in the|to the|on the|from the|with the|for the|you can|will be|is the|are the)\b/i.test(cleaned)) {
        leftovers.push(translated.slice(0, 120));
      }
    }
    expect(leftovers).toEqual([]);
  });

  it('corrige las erratas conocidas del OCR', () => {
    const broken = Object.entries(map).filter(([, translated]) =>
      /draé|éood|maéic|dracoraée|faerân|érrata/i.test(translated),
    );
    expect(broken.map(([source]) => source.slice(0, 80))).toEqual([]);
    expect(fixOcr('La Tiranía de Draéons')).toBe('La Tiranía de Dragones');
    expect(fixOcr('Draéonéleam')).toBe('Dragongleam');
    expect(fixOcr('Chaotic éood woman moon elffiéhter')).toBe('Elfa de la luna guerrera caótica buena');
  });
});
