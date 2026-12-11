import { describe, expect, it } from 'vitest';
import {
  buildCampaignModuleLoadPatch,
  buildChapterSessionPrepPatch,
} from './campaignModuleLoad';

const moduleFixture = {
  name: 'La deuda de las campanas',
  minLevel: 1,
  maxLevel: 4,
  hook: 'La campana suena de noche.',
  synopsis: 'Una aventura original.',
  places: [{ name: 'Lumbre Baja', secret: 'La colina guarda un pacto.' }],
  quests: [
    { title: 'Investigar el campanario', status: 'Activa' },
    { title: 'Seguir la marca de barro', status: 'Activa' },
  ],
  npcs: [{ name: 'Mara Olmedo', role: 'Alcaldesa' }],
  encounters: ['Descenso a la cámara'],
  rewards: 'Un aliado en el valle.',
  dmTips: 'Entrega pistas por más de una vía.',
  chapters: [{
    title: 'La colina',
    sessionPlan: {
      hook: 'Una nueva nota suena al anochecer.',
      startingPlace: 'El campanario',
      obstacle: 'La puerta está sellada.',
      climax: 'El grupo debe decidir qué hacer con el pacto.',
      nextLead: 'Una marca apunta al molino.',
    },
  }],
};

describe('campaign module loading', () => {
  it('merges new campaign entries without duplicating matching names or losing existing notes', () => {
    const ids = ['quest-new'];
    const patch = buildCampaignModuleLoadPatch({
      quests: [
        { id: 'quest-old', title: 'Investigar el campanario', status: 'Completada' },
        { id: 'quest-existing', title: 'Una pista previa' },
      ],
      npcs: [{ id: 'npc-old', name: 'Mara Olmedo' }],
      places: [{ id: 'place-old', name: 'Lumbre Baja' }],
      sessionPrep: { hook: 'Nota escrita por el DM' },
    }, moduleFixture, 'merge', () => ids.shift());

    expect(patch.quests).toEqual([
      { id: 'quest-old', title: 'Investigar el campanario', status: 'Completada' },
      { id: 'quest-existing', title: 'Una pista previa' },
      { id: 'quest-new', title: 'Seguir la marca de barro', status: 'Activa' },
    ]);
    expect(patch.npcs).toEqual([{ id: 'npc-old', name: 'Mara Olmedo' }]);
    expect(patch.places).toEqual([{ id: 'place-old', name: 'Lumbre Baja' }]);
    expect(patch.sessionPrep.hook).toBe('Nota escrita por el DM');
    expect(patch.sessionPrep.campaignGuide.name).toBe(moduleFixture.name);
  });

  it('replaces campaign lists when explicitly requested', () => {
    let id = 0;
    const patch = buildCampaignModuleLoadPatch({
      quests: [{ id: 'old', title: 'Misión anterior' }],
      npcs: [],
      places: [],
      sessionPrep: {},
    }, moduleFixture, 'replace', () => `new-${id++}`);

    expect(patch.quests).toEqual([
      { id: 'new-0', title: 'Investigar el campanario', status: 'Activa' },
      { id: 'new-1', title: 'Seguir la marca de barro', status: 'Activa' },
    ]);
  });

  it('fills only empty chapter-preparation fields and reports preserved notes', () => {
    const result = buildChapterSessionPrepPatch({
      hook: 'Gancho propio',
      startingPlace: '',
      obstacle: '',
      ally: 'Aliada propia',
      climax: '',
      nextLead: '',
    }, moduleFixture.chapters[0], {
      hook: moduleFixture.hook,
      startingPlace: moduleFixture.places[0].name,
      twist: 'El pacto fue alterado.',
    });

    expect(result.patch).toEqual({
      startingPlace: 'El campanario',
      obstacle: 'La puerta está sellada.',
      climax: 'El grupo debe decidir qué hacer con el pacto.',
      nextLead: 'Una marca apunta al molino.',
    });
    expect(result.preserved).toEqual(['hook']);
  });
});
