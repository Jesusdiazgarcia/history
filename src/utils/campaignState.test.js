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
});
