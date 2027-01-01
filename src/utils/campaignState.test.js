import { describe, expect, it } from 'vitest';
import { separateCampaignData, stripPrivateCampaignData } from './campaignState';

describe('separateCampaignData', () => {
  it('moves legacy DM notes and tools out of the shared campaign state', () => {
    const legacy = {
      dmTopics: {
        quests: [{ title: 'Secret plot' }],
        attendance: { hero: false },
        playerRecap: { summary: 'Published recap' },
        playerBoard: { sceneText: 'Published scene' },
        playerNpcs: [{ id: 'npc1', name: 'Guide', description: 'Known guide' }],
        campaignDecisions: [{ id: 'decision1', text: 'Help the village' }],
      },
      dmTools: {
        secretCards: [{ title: 'Hidden card' }],
        scenes: [{ title: 'Secret chamber', clues: 'A concealed door' }],
      },
      liveTable: { turns: [] },
    };

    const { shared, privateState } = separateCampaignData(legacy);

    expect(shared).toEqual({
      playerInfo: {
        attendance: { hero: false },
        playerRecap: { summary: 'Published recap' },
        playerBoard: { sceneText: 'Published scene' },
        playerNpcs: [{ id: 'npc1', name: 'Guide', description: 'Known guide' }],
        campaignDecisions: [{ id: 'decision1', text: 'Help the village' }],
      },
      liveTable: { turns: [] },
    });
    expect(privateState.dmTopics).toEqual({ quests: [{ title: 'Secret plot' }] });
    expect(privateState.dmTools).toEqual({
      secretCards: [{ title: 'Hidden card' }],
      scenes: [{ title: 'Secret chamber', clues: 'A concealed door' }],
    });
  });

  it('prefers stored private data and explicit published fields during migration', () => {
    const { shared, privateState } = separateCampaignData(
      {
        dmTopics: {
          quests: [{ title: 'Legacy secret' }],
          playerRecap: { summary: 'Stale recap' },
        },
        playerInfo: { playerRecap: { summary: 'Current recap' } },
        dmTools: { secretCards: ['legacy'] },
      },
      {
        dmTopics: { quests: [{ title: 'Current secret' }] },
        dmTools: { secretCards: ['current'] },
      },
    );

    expect(shared.playerInfo.playerRecap.summary).toBe('Current recap');
    expect(shared).not.toHaveProperty('dmTopics');
    expect(shared).not.toHaveProperty('dmTools');
    expect(privateState.dmTopics.quests[0].title).toBe('Current secret');
    expect(privateState.dmTools.secretCards).toEqual(['current']);
    expect(stripPrivateCampaignData({ dmTools: { hidden: true } })).not.toHaveProperty('dmTools');
  });

  it('mueve la biblioteca de PDF importados al estado privado sin filtrar nombres', () => {
    const library = [
      { id: 'imp', name: 'El alcalde es el traidor.pdf', adventureName: 'El alcalde es el traidor.pdf', statsName: 'El alcalde es el traidor - stats.pdf' },
      { id: 'builtin-torre', name: 'Torre', builtin: true },
    ];
    const { shared, privateState } = separateCampaignData({
      pdfLibrary: library,
      playerInfo: { playerBoard: { sceneTitle: 'Publicado' } },
    });
    expect(JSON.stringify(shared)).not.toMatch(/alcalde|traidor|adventureName|statsName|pdfLibrary/);
    expect(privateState.pdfLibrary).toEqual(library);
    expect(shared.playerInfo.playerBoard.sceneTitle).toBe('Publicado');
  });

  it('conserva la copia privada existente y adopta la biblioteca heredada si falta', () => {
    const legacy = [{ id: 'legacy', name: 'Secreto.pdf' }];
    const current = [{ id: 'nuevo', name: 'Otro.pdf' }];
    const adopted = separateCampaignData({ pdfLibrary: legacy }, {});
    expect(adopted.privateState.pdfLibrary).toEqual(legacy);
    expect(adopted.shared).not.toHaveProperty('pdfLibrary');
    const preserved = separateCampaignData({ pdfLibrary: legacy }, { pdfLibrary: current });
    expect(preserved.privateState.pdfLibrary).toEqual(current);
    expect(JSON.stringify(preserved.shared)).not.toMatch(/Secreto|Otro|pdfLibrary/);
    expect(stripPrivateCampaignData({ pdfLibrary: legacy })).not.toHaveProperty('pdfLibrary');
  });

  it('conserva la biblioteca de monstruos en el estado privado y la excluye de la vista compartida', () => {
    const library = [{ id: 'custom-1', name: 'Vigía', profile: { attacks: [{ id: 'claw', damage: '1d8' }] } }];
    const result = separateCampaignData({ liveTable: { round: 1 } }, { monsterLibrary: library });
    expect(result.privateState.monsterLibrary).toEqual(library);
    expect(result.shared.monsterLibrary).toBeUndefined();
    expect(stripPrivateCampaignData({ monsterLibrary: library }).monsterLibrary).toBeUndefined();
  });
});
