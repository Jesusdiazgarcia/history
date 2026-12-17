import { BUILTIN_PDFS } from '../data/builtinCampaigns';

const BUILTIN_PREFIX = 'builtin-';
const cache = new Map();

export const BUILTIN_KIND_LABEL = {
  adventure: 'Aventura',
  rules: 'Reglas y bestiarios',
  cards: 'Cartas y hojas',
};

export const BUILTIN_KIND_GROUPS = [
  ['adventure', 'Aventuras'],
  ['rules', 'Reglas y bestiarios'],
  ['cards', 'Cartas y hojas'],
];

export const builtinPdfId = (bookId) => `${BUILTIN_PREFIX}${bookId}`;

export const isBuiltinPdfId = (id) => typeof id === 'string' && id.startsWith(BUILTIN_PREFIX);

export const getBuiltinPdfMeta = (recordId) =>
  BUILTIN_PDFS.find((pdf) => builtinPdfId(pdf.id) === recordId) || null;

export const buildBuiltinLibraryEntry = (book) => ({
  id: builtinPdfId(book.id),
  builtin: true,
  kind: book.kind === 'adventure' && !book.excerpt ? 'adventure-guide' : 'library',
  name: book.name,
  size: book.size,
  pages: book.pages,
  sectionCount: book.sectionCount,
  ...(book.kind === 'adventure' && !book.excerpt
    ? { sceneCount: book.sceneCount, statCount: 0 }
    : {}),
});

export async function loadBuiltinPdf(bookId) {
  if (cache.has(bookId)) return cache.get(bookId);
  const base = import.meta.env?.BASE_URL || '/';
  const response = await fetch(`${base}campaign-library/${bookId}.json`);
  if (!response.ok) throw new Error('No se pudo cargar el PDF de la biblioteca.');
  const record = await response.json();
  cache.set(bookId, record);
  return record;
}

export async function loadBuiltinPdfRecord(recordId) {
  const meta = getBuiltinPdfMeta(recordId);
  return meta ? loadBuiltinPdf(meta.id) : null;
}
