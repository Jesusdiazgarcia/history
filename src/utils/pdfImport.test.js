import { expect, it, vi } from 'vitest';
import { buildAdventureDmGuide, readPdfPages } from './pdfText';
import { filterStoryIndex, storyIndex, storyPages } from './campaignReading';
import { arrangePage } from './pdfLayout';

const item = (str, x, y, width = 210, height = 10) =>
  ({ str, transform: [height, 0, 0, height, x, y], width, height, hasEOL: true });
const doc = (...pages) => ({
  numPages: pages.length,
  getPage: async number => ({ getTextContent: async () => ({ items: pages[number - 1] }) }),
});

it('lee primero la izquierda, mantiene un título común y no entrelaza columnas', async () => {
  const result = await readPdfPages(doc([
    item('Pastores, Ladrones', 320, 690, 120, 16), item('Aullidos a lo lejos.', 320, 670),
    item('Después llega Guz.', 320, 660), item('Ganchos de aventura', 40, 690, 130, 16),
    item('Antes de empezar.', 40, 670), item('Aparece una oveja.', 40, 660),
    item('PARTE 1. EL ENCUENTRO', 40, 730, 470, 18),
  ]));
  expect(result.text.split(/\n+/)).toEqual(['PARTE 1. EL ENCUENTRO', 'Ganchos de aventura',
    'Antes de empezar.', 'Aparece una oveja.', 'Pastores, Ladrones', 'Aullidos a lo lejos.', 'Después llega Guz.']);
});

it('conserva la secuencia de voces, secretos, recompensas y páginas en la lectura privada', () => {
  const pages = ['PARTE 1. LA MINA\n\nEscena 1\nEntráis al túnel.\n\nSolo DM: una trampa.\n\nLeer en voz alta: Se oye un golpe.',
    'Recompensas\nDos monedas.\n\nEscena 2\nLa salida.'];
  const { scenes } = buildAdventureDmGuide(pages.join('\n\n'), '', null, pages);
  expect(scenes[0].chapter).toBe('PARTE 1. LA MINA');
  expect(scenes[0].passages.join(' ')).not.toMatch(/trampa|monedas/);
  const parts = storyPages(scenes[0]);
  expect(parts.map(p => p.text).join(' ')).toMatch(/Entráis.*trampa.*golpe.*monedas/s);
  expect(parts.at(-1)).toMatchObject({ page: 2, privateText: true });
  expect(scenes[1].page).toBe(2);
});

it('solo aplica OCR en páginas sin texto útil y señala lecturas dudosas y vacías', async () => {
  const recognize = vi.fn().mockResolvedValueOnce({ text: 'En la cueva hay un tesoro olvidado.', confidence: 54 })
    .mockResolvedValueOnce({ text: '', confidence: 0 });
  const result = await readPdfPages(doc([item('Un camino entre bosques lleva hasta la mina de los enanos.', 30, 780)], [item('2', 40, 20)], []), null, { recognize });
  expect(recognize).toHaveBeenCalledTimes(2);
  expect(result.pageTexts[1]).toContain('tesoro');
  expect(result.report).toMatchObject({ ocr: [2, 3], uncertain: [2], empty: [3] });
});

it('cancelar el reconocimiento interrumpe el documento antes de la página siguiente', async () => {
  const controller = new AbortController();
  const recognize = vi.fn(async () => { controller.abort(); return { text: 'texto' }; });
  await expect(readPdfPages(doc([], []), null, { recognize, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
  expect(recognize).toHaveBeenCalledTimes(1);
});

it('mantiene la preparación privada y busca por nombre o frase sin alterar los marcadores', () => {
  const pages = ['Resumen\n\nHay un enemigo oculto.\n\nGanchos de aventura\n\nLa aldea busca ayuda.',
    'PARTE 1. EL VALLE\n\nEscena 1\nLa cabaña arde.\n\nRoleplay Guz\n\nGuz está furioso.\n\nEscena 2\nLa plaza.'];
  const guide = buildAdventureDmGuide(pages.join('\n\n'), '', null, pages);
  expect(guide.scenes[0]).toMatchObject({ title: 'Antes de empezar', passages: [], page: 1 });
  const groups = storyIndex(guide);
  expect(groups.map(g => g.chapter)).toEqual(['', 'PARTE 1. EL VALLE']);
  expect(filterStoryIndex(groups, 'cabana')[0].entries[0]).toMatchObject({ index: 1, page: 2, part: 0 });
  expect(filterStoryIndex(groups, 'furioso')[0].entries[0]).toMatchObject({ index: 1, part: 1, page: 2 });
  expect(filterStoryIndex(groups, 'lugar desconocido')).toEqual([]);
});

it('quita separadores y pies de capítulo conservando el título y el párrafo', () => {
  const layout = arrangePage([50, 80, 970].map(y => ({
    x: 30, right: 400, height: 12, y, text: y === 80 ? '------------ Abren la puerta.' : 'PARTE 1. LA MINA',
  })), 1000);
  const { scenes } = buildAdventureDmGuide(layout.text, '');
  expect(scenes).toHaveLength(1);
  expect(scenes[0].narration).toBe('Abren la puerta.');
});

it('acepta la ficha con título separado por huecos de maquetación', () => {
  const guide = buildAdventureDmGuide('', 'Oso Negro\n\nPolimorfizado\n\nBestia mediana, neutral\n\nClase de Armadura 11');
  expect(guide.statBlocks[0].title).toBe('Oso Negro Polimorfizado');
});

it('reconoce una página mixta con cabecera nativa y una gran zona sin texto', async () => {
  const page = {
    getViewport: () => ({ width: 600, height: 800, convertToViewportPoint: (x, y) => [x, 800 - y] }),
    getTextContent: async () => ({ items: [item('Capítulo 1. La mina perdida de Phandelver', 30, 740, 250, 12)] }),
    cleanup: () => {},
  };
  const mixedDoc = { numPages: 1, getPage: async () => page };
  const recognize = vi.fn().mockResolvedValue({
    text: 'Capítulo 1. La mina perdida de Phandelver\n\nLa entrada está vigilada por dos goblins.',
    confidence: 88,
  });
  const result = await readPdfPages(mixedDoc, null, {
    recognize, pageInfo: async () => ({ images: 2, ops: 120 }),
  });
  expect(recognize).toHaveBeenCalledTimes(1);
  expect(result.pageTexts[0].match(/Phandelver/g)).toHaveLength(1);
  expect(result.pageTexts[0]).toContain('La entrada está vigilada');
  expect(result.report.ocr).toEqual([1]);
});

it('marca una página mixta incompleta cuando el OCR no cubre el hueco', async () => {
  const page = {
    getViewport: () => ({ width: 600, height: 800, convertToViewportPoint: (x, y) => [x, 800 - y] }),
    getTextContent: async () => ({ items: [item('Capítulo 1. La mina perdida de Phandelver', 30, 740, 250, 12)] }),
    cleanup: () => {},
  };
  const recognize = vi.fn().mockResolvedValue({ text: '', confidence: 20 });
  const result = await readPdfPages({ numPages: 1, getPage: async () => page }, null, {
    recognize, pageInfo: async () => ({ images: 2, ops: 120 }),
  });
  expect(recognize).toHaveBeenCalledTimes(1);
  expect(result.pageTexts[0]).toContain('Phandelver');
  expect(result.report.incomplete).toContain(1);
  expect(result.report.uncertain).toContain(1);
});

it('distingue un mapa ilustrado de una página en blanco y de una lectura fallida', async () => {
  const mapPage = { getTextContent: async () => ({ items: [] }), cleanup: () => {} };
  const blankPage = { getTextContent: async () => ({ items: [] }), cleanup: () => {} };
  const recognize = vi.fn().mockResolvedValue({ text: '', confidence: 12 });
  const result = await readPdfPages({ numPages: 2, getPage: async n => n === 1 ? mapPage : blankPage }, null, {
    recognize,
    pageInfo: async page => page === mapPage ? { images: 4, ops: 300 } : { images: 0, ops: 1 },
  });
  expect(result.report.empty).toEqual([1, 2]);
  expect(result.report.illustrated).toEqual([1]);
  expect(result.report.uncertain).toEqual([]);
});

it('libera la página al fallar el OCR y permite reintentar sin conservar restos', async () => {
  const cleanup = vi.fn();
  const page = { getTextContent: async () => ({ items: [] }), cleanup };
  const failingDoc = { numPages: 1, getPage: async () => page };
  const recognize = vi.fn()
    .mockRejectedValueOnce(new Error('modelo'))
    .mockResolvedValueOnce({ text: 'La mina está cerrada y nadie puede entrar hoy.', confidence: 90 });
  await expect(readPdfPages(failingDoc, null, { recognize })).rejects.toThrow(/página 1/);
  expect(cleanup).toHaveBeenCalledTimes(1);
  const result = await readPdfPages(failingDoc, null, { recognize });
  expect(result.pageTexts[0]).toContain('La mina');
  expect(result.report.ocr).toEqual([1]);
  expect(result.report.uncertain).toEqual([]);
});
