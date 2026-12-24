import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAMPAIGN_MODULES } from '../data/dndData';
import { BUILTIN_CAMPAIGN_MODULES } from '../data/builtinCampaigns';
import { buildCampaignModuleLoadPatch } from './campaignModuleLoad';
import { chapterStarts, directorLibrary, filterStoryIndex, moduleStory, moveReading, readingPosition, storyIndex, storyPages } from './campaignReading';
import { buildAdventureDmGuide } from './pdfText';
import { splitDmTopics } from './dmTopicState';

describe('Trama de campaña', () => {
  it('activa la campaña al cargar, conserva marcadores y recupera guías antiguas', () => {
    const saved = { pages: { 'otra/s1': 5 }, drafts: { 'otra/s1': { text: 'Borrador' } } };
    for (const mod of CAMPAIGN_MODULES) {
      const { sessionPrep, director } = buildCampaignModuleLoadPatch({ director: saved }, mod);
      const old = directorLibrary({ name: mod.name }, [], CAMPAIGN_MODULES);
      expect(director).toMatchObject({ ...saved, bookId: old.loaded.id });
      const { scenes } = moduleStory(sessionPrep.campaignGuide);
      expect(scenes[0].passages.join(' ')).toContain((mod.openingScene || mod.hook).slice(0, 50));
      expect(scenes.length).toBeGreaterThan(1);
      if (mod.chapters) expect(scenes[1].title).toBe(mod.chapters[0].title);
      else {
        for (const [i, entry] of mod.encounters.entries()) {
          const pages = storyPages(scenes[i + 1]);
          expect(pages[0].heading).toBe('Narración sugerida');
          expect(pages[1]).toMatchObject({ text: entry, privateText: true });
        }
      }
    }
  });

  it('abre una sola entrada por libro y lee más allá del resumen de la biblioteca', () => {
    for (const mod of BUILTIN_CAMPAIGN_MODULES) {
      const data = JSON.parse(readFileSync('public/campaign-library/' + mod.pdfId + '.json', 'utf8'));
      const { sessionPrep, director } = buildCampaignModuleLoadPatch({}, mod);
      const { books } = directorLibrary(sessionPrep.campaignGuide,
        [{ id: director.bookId, kind: 'adventure-guide' }], BUILTIN_CAMPAIGN_MODULES);
      expect(books).toHaveLength(1);
      expect(books[0]).toMatchObject({ builtin: true, id: director.bookId });
      const scenes = data.guide.scenes;
      const starts = chapterStarts(scenes, data.sections);
      const pages = scenes.map((scene, i) => storyPages(scene, data.sections, starts, i));
      expect(pages.every(p => p.length > 0)).toBe(true);
      expect(pages.flat().length, mod.name).toBeGreaterThan(scenes.length * 3);
      expect(scenes.filter((_, i) => starts[i] < 0).map(scene => scene.title), mod.name).toEqual([]);
    }
  });

  it('delimita capítulos, reconoce encabezados partidos y no mezcla escenas', () => {
    const scenes = [{ title: 'Acto 1: El puente' }, { title: 'Acto 2: La torre' }];
    const sections = [
      { heading: 'Acto 1: El puente 15', paragraphs: [] },
      { heading: 'Acto 1: El', paragraphs: [] },
      { heading: 'PUENTE', paragraphs: ['Uno', 'Dos'] },
      { heading: 'La orilla', paragraphs: ['Tres'] },
      { heading: 'Acto 2: La torre', paragraphs: ['Cuatro'] },
    ];
    const starts = chapterStarts(scenes, sections);
    expect(starts).toEqual([1, 4]);
    const pages = storyPages(scenes[0], sections, starts, 0);
    expect(pages.map(p => p.text)).toEqual(['Uno\n\nDos', 'Tres']);
    expect(pages.every(p => p.privateText)).toBe(true);
  });

  it('separa el texto de lectura del material privado en las aventuras importadas', () => {
    const scene = { narration: 'El río.', passages: [], notes: ['La llave está oculta.'] };
    expect(storyPages(scene)).toMatchObject([
      { text: 'El río.', privateText: false }, { text: 'La llave está oculta.', privateText: true },
    ]);
    expect(storyPages({ notes: ['Secreto'] })[0].privateText).toBe(true);
  });

  it('busca frases que cruzan tres pasajes y las lleva al pasaje donde empieza la coincidencia', () => {
    const sentences = Array.from({ length: 100 }, (_, i) => `Los guardias cruzan el puente ${i}.`).join(' ');
    const guide = buildAdventureDmGuide('Escena 1\n' + sentences, '');
    const scene = guide.scenes[0];
    const pages = storyPages(scene);
    expect(pages.length).toBeGreaterThan(1);
    let boundaryPart = -1;
    let query = '';
    for (let i = 0; i < pages.length - 1 && boundaryPart < 0; i++) {
      const crossed = (pages[i].text.trim() + ' ' + pages[i + 1].text.trim()).match(/puente \d+\. Los guardias/);
      if (crossed) {
        boundaryPart = i;
        query = crossed[0];
      }
    }
    expect(query).not.toBe('');
    const groups = storyIndex(guide);
    const entries = filterStoryIndex(groups, query).flatMap(group => group.entries);
    expect(entries.length).toBeGreaterThan(0);
    expect(entries[0]).toMatchObject({ index: 0, part: boundaryPart, page: pages[boundaryPart].page });
  });

  it('da una sola entrada de encabezado y fragmentos diferentes para el cuerpo', () => {
    const long = Array.from({ length: 70 }, (_, i) => `Guz observa la puerta ${i}.`).join(' ');
    const guide = buildAdventureDmGuide('Escena 1\nLa entrada.\n\nROLEPLAY GUZ\n' + long, '');
    const scene = guide.scenes[0];
    const parts = storyPages(scene);
    const firstRoleplay = parts.findIndex(part => part.heading === 'ROLEPLAY GUZ');
    expect(firstRoleplay).toBeGreaterThanOrEqual(0);
    const groups = storyIndex(guide);
    const headings = filterStoryIndex(groups, 'roleplay').flatMap(group => group.entries);
    expect(headings).toHaveLength(1);
    expect(headings[0]).toMatchObject({
      index: 0, part: firstRoleplay, page: parts[firstRoleplay].page, title: 'ROLEPLAY GUZ',
    });
    const fragments = filterStoryIndex(groups, 'puerta').flatMap(group => group.entries);
    expect(fragments.length).toBeGreaterThan(1);
    expect(new Set(fragments.map(entry => entry.title)).size).toBe(fragments.length);
    expect(fragments.every(entry => !entry.hidden)).toBe(true);
    const withAccent = filterStoryIndex(groups, 'Gùz observa la puerta 10');
    expect(withAccent.flatMap(group => group.entries)[0]).toMatchObject({ index: 0 });
  });

  it('guarda el pasaje por escena sin publicar ni repetir la ruta al pasar página', () => {
    const first = moveReading({}, 'a', 's2', 0, 'La cripta');
    const next = moveReading(first, 'a', 's2', 3, 'La cripta');
    const other = moveReading(next, 'b', 's1', 2);
    expect(other.pages).toEqual({ 'a/s2': 3, 'b/s1': 2 });
    expect(other.routes.a).toEqual(['s2']);
    expect(other.lastRead.a).toEqual({ sceneId: 's2', title: 'La cripta', page: 3 });
    const scenes = [{ id: 's1' }, { id: 's2' }];
    expect(readingPosition(other, 'a', scenes)).toBe(1);
    expect(readingPosition(other, 'a', [scenes[0]])).toBe(0);
    const { publicTopics, privateTopics } = splitDmTopics({ director: other, playerBoard: { sceneText: 'Publicado' } });
    expect(publicTopics).not.toHaveProperty('director');
    expect(publicTopics.playerBoard.sceneText).toBe('Publicado');
    expect(privateTopics.director).toEqual(other);
  });
});
