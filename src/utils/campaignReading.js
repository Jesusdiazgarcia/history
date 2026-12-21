import { BUILTIN_PDFS } from '../data/builtinCampaigns';
import { campaignReadAloud } from '../data/campaignReadAloud';
import { buildBuiltinLibraryEntry, builtinPdfId } from './campaignLibrary';
import { readingChunks } from './pdfText';
import { words } from './sceneGuide';

export function moduleBookId(mod) {
  return mod.pdfId ? builtinPdfId(mod.pdfId) : 'guide-' + (mod.id || words(mod.name).replaceAll(' ', '-'));
}

// Las campañas guardadas antes del lector solo tienen el nombre de la guía.
export function directorLibrary(guide, pdfs, modules) {
  const books = (Array.isArray(pdfs) ? pdfs : []).filter(pdf => pdf.kind === 'adventure-guide');
  if (!guide?.name) return { books };
  const original = modules.find(mod => mod.name === guide.name);
  const id = guide.bookId || moduleBookId(original || guide);
  const builtin = BUILTIN_PDFS.find(pdf => builtinPdfId(pdf.id) === id);
  const loaded = builtin ? buildBuiltinLibraryEntry(builtin) : { id, name: guide.name, module: true };
  return { books: [loaded, ...books.filter(b => b.id !== id)], loaded };
}

const lines = values => values.filter(v => typeof v === 'string' && v.trim()).map(v => v.trim());

export function moduleStory(guide, bookId = guide.bookId) {
  const scenes = [];
  const readings = campaignReadAloud[bookId?.replace(/^guide-/, '')];
  const add = (id, title, text, notes = [], suggestion) => {
    const passages = [...new Set(lines(text))].flatMap(readingChunks);
    if (suggestion) passages.unshift(suggestion);
    const context = lines(notes).filter(note => !text.includes(note));
    if (passages.length || context.length) scenes.push({ id, title, passages, notes: context, suggestion });
  };
  add('opening', 'Inicio de la aventura', [guide.openingScene || guide.hook || guide.synopsis],
    [guide.openingScene && guide.hook, guide.synopsis], readings?.[0]);
  for (const [i, chapter] of (guide.chapters || []).entries()) {
    const plan = chapter.sessionPlan || {};
    add('chapter-' + i, chapter.title, [chapter.text || plan.hook], [
      plan.startingPlace, plan.hook, plan.obstacle, plan.climax, plan.nextLead,
    ]);
  }
  if (!guide.chapters?.length) {
    for (const [i, encounter] of (guide.encounters || []).entries()) {
      add('encounter-' + i, 'Encuentro ' + (i + 1), [encounter], [], readings?.[i + 1]);
    }
  }
  add('ending', 'Desenlace y recompensas', [], [guide.twist, guide.rewards, guide.dmTips]);
  return { title: guide.name, scenes, statBlocks: [] };
}

// En estos capítulos la extracción tomó la primera línea por título.
// Se reconoce esa línea en vez de depender de un número de página o sección.
const chapterOpenings = new Map([
  ['scene-tirania-de-dragones-11', 'durante el curso de esta aventura el'],
  ['scene-tirania-de-dragones-12', 'cuando sono el culto al dragon'],
]);

// La biblioteca conserva el texto en sections y solo un extracto en cada escena.
// Busca los límites en orden, sin confundir el índice con los títulos del cuerpo.
export function chapterStarts(scenes, sections) {
  const headings = sections.map(section => words(section.heading || ''));
  let start = 0;
  return scenes.map(scene => {
    const title = words(scene.title);
    let index = headings.indexOf(title, start);
    if (index < 0 && chapterOpenings.has(scene.id)) {
      index = headings.indexOf(chapterOpenings.get(scene.id), start);
    }
    if (index < 0) {
      index = headings.findIndex((heading, i) => i >= start && heading &&
        !sections[i].paragraphs?.length && heading + ' ' + headings[i + 1] === title);
    }
    if (index < 0) {
      const number = title.match(/^capitulos? \d+(?: y \d+)?\b/)?.[0];
      if (number) index = headings.findIndex((heading, i) => i >= start &&
        heading.startsWith(number + ' ') && sections[i].paragraphs?.length);
    }
    if (index >= 0) start = index + 1;
    return index;
  });
}

export function storyPages(scene, sections, starts, index) {
  const pages = [];
  const append = (heading, values, privateText, page, kind) => {
    for (const text of lines(values).flatMap(readingChunks)) {
      const last = pages.at(-1);
      if (last && last.heading === heading && last.privateText === privateText && last.page === page && last.kind === kind &&
          last.text.length + text.length < 760) last.text += '\n\n' + text;
      else pages.push({ heading, text, privateText, page, kind });
    }
  };
  if (scene.reading?.length) {
    for (const { heading, text, page, kind } of scene.reading) {
      append(heading, [text], kind !== 'Voz alta', page, kind);
    }
    if (pages.length) return pages;
  }
  const start = starts?.[index];
  if (start >= 0) {
    const end = starts.slice(index + 1).find(i => i > start) ?? sections.length;
    let heading = '';
    for (let i = start; i < end; i++) {
      const section = sections[i];
      const label = words(section.heading);
      if (/^(apendice|creditos|bibliografia)\b/.test(label)) break;
      if (label !== words(sections[start].heading) && !words(scene.title).endsWith(label)) {
        heading = section.heading;
      }
      const paragraphs = section.paragraphs || [];
      if (i === start && chapterOpenings.get(scene.id) === label) {
        append(heading, [section.heading + ' ' + (paragraphs[0] || ''), ...paragraphs.slice(1)], true);
      } else {
        append(heading, paragraphs, true);
      }
    }
  }
  if (!pages.length) {
    const passages = scene.passages?.length ? scene.passages : [scene.narration];
    if (scene.suggestion) {
      append('Narración sugerida', [scene.suggestion], false);
      append('En la guía', passages.slice(1), true);
    } else {
      append('', passages, false);
    }
    append('Contexto para el DM', scene.notes || [], true);
  }
  return pages;
}

export function readingPosition(director, bookId, scenes) {
  const saved = director.positions?.[bookId];
  const found = Number.isInteger(saved) ? saved : scenes.findIndex(s => s.id === saved);
  return found >= 0 && found < scenes.length ? found : 0;
}

// Construye el índice solo al abrirlo. Los subtítulos llevan al pasaje exacto,
// y los enlaces de escena recuperan el último pasaje leído en esa escena.
export function storyIndex({ scenes, sections, starts }) {
  const groups = [];
  scenes.forEach((scene, index) => {
    const chapter = scene.chapter || '';
    if (groups.at(-1)?.chapter !== chapter) groups.push({ chapter, entries: [] });
    const entries = groups.at(-1).entries;
    const pages = storyPages(scene, sections, starts, index);
    entries.push({ index, title: scene.title, page: scene.page, search: words(chapter + ' ' + scene.title) });
    pages.forEach(({ heading, page, text }, part) => {
      entries.push({ index, part, page, title: heading || text.slice(0, 88),
        search: words(heading + ' ' + text), hidden: !heading || heading === pages[part - 1]?.heading });
    });
  });
  return groups;
}

export function filterStoryIndex(groups, query) {
  const term = words(query);
  return groups.map(({ chapter, entries }) => ({
    chapter, entries: entries.filter(entry => term ? entry.search.includes(term) : !entry.hidden),
  })).filter(group => group.entries.length);
}

export function moveReading(director, bookId, sceneId, page) {
  const route = director.routes?.[bookId] || [];
  return {
    bookId,
    positions: { ...director.positions, [bookId]: sceneId },
    routes: { ...director.routes, [bookId]: route.at(-1) === sceneId ? route : [...route, sceneId].slice(-20) },
    ...(page !== undefined && { pages: { ...director.pages, [bookId + '/' + sceneId]: page } }),
  };
}
