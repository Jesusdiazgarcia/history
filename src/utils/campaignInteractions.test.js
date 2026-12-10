import { describe, expect, it } from 'vitest';
import {
  appendCampaignActivity,
  assignLootOffer,
  toggleCharacterQuestProgress,
  toggleLootInterest,
} from './campaignInteractions';

describe('shared player campaign interactions', () => {
  it('keeps the most recent 20 valid activity entries', () => {
    const entries = Array.from({ length: 22 }, (_, index) => ({
      id: `event-${index}`,
      actor: 'Iria',
      action: `Acción ${index}`,
    }));

    const next = appendCampaignActivity(entries, { actor: 'Mirael', action: 'Votó' });

    expect(next).toHaveLength(20);
    expect(next[0]).toMatchObject({ actor: 'Mirael', action: 'Votó' });
    expect(appendCampaignActivity([], { actor: 'Iria' })).toEqual([]);
  });

  it('toggles per-character quest progress without changing another character', () => {
    const quests = [
      { id: 'quest-1', status: 'Activa', progressByCharacter: { hero2: true } },
      { id: 'quest-2', status: 'Completada' },
    ];

    expect(toggleCharacterQuestProgress(quests, 'quest-1', 'hero1')[0].progressByCharacter)
      .toEqual({ hero2: true, hero1: true });
    expect(toggleCharacterQuestProgress(quests, 'quest-1', 'hero2')[0].progressByCharacter)
      .toEqual({});
    expect(toggleCharacterQuestProgress(quests, 'quest-2', 'hero1')[1]).toBe(quests[1]);
  });

  it('toggles loot interest only while an offer is open', () => {
    const offers = [
      { id: 'item-1', status: 'open', interestedCharacterIds: [] },
      { id: 'item-2', status: 'assigned', interestedCharacterIds: [] },
    ];

    expect(toggleLootInterest(offers, 'item-1', 'hero1')[0].interestedCharacterIds).toEqual(['hero1']);
    expect(toggleLootInterest(offers, 'item-2', 'hero1')[1]).toBe(offers[1]);
  });

  it('assigns an open item once and records its recipient', () => {
    const offers = [{ id: 'item-1', status: 'open' }];
    const assigned = assignLootOffer(offers, 'item-1', 'hero1');

    expect(assigned[0]).toMatchObject({ status: 'assigned', assignedTo: 'hero1' });
    expect(assignLootOffer(assigned, 'item-1', 'hero2')[0]).toBe(assigned[0]);
    expect(assignLootOffer(offers, 'missing', 'hero1')).toBe(offers);
  });
});
