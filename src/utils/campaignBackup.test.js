import { describe, expect, it } from 'vitest';
import { createCampaignBackup, normalizeCampaignBackup } from './campaignBackup';

describe('campaign backup files', () => {
  it('creates a complete versioned backup with both shared and private state', () => {
    const backup = createCampaignBackup({
      campaign: { id: 'campaign-1', name: 'La torre' },
      characters: [{ id: 'hero-1' }],
      campaignState: { playerInfo: { playerQuests: [] }, lootOffers: [] },
      privateCampaignState: { dmTopics: { npcs: [{ secret: 'private' }] } },
      exportedAt: '2026-01-01T00:00:00.000Z',
    });

    expect(backup).toMatchObject({
      format: 'obsidiana-campaign-backup',
      version: 2,
      campaign: { id: 'campaign-1', name: 'La torre' },
      campaignState: { lootOffers: [] },
      privateCampaignState: { dmTopics: { npcs: [{ secret: 'private' }] } },
    });
  });

  it('reads legacy complete backups and rejects unrelated objects', () => {
    const normalized = normalizeCampaignBackup({
      format: 'obsidiana-campaign-backup',
      version: 1,
      characters: [{ id: 'hero-1' }],
      partyLoot: { po: 25 },
      playerInfo: { playerBoard: { sceneTitle: 'El puente' } },
      dmTopics: { npcs: [{ voice: 'private' }] },
    });

    expect(normalized.campaignState).toMatchObject({
      sharedPartyLoot: { po: 25 },
      playerInfo: { playerBoard: { sceneTitle: 'El puente' } },
    });
    expect(normalized.privateCampaignState.dmTopics.npcs[0].voice).toBe('private');
    expect(normalizeCampaignBackup({ characters: [] })).toBeNull();
    expect(normalizeCampaignBackup({
      format: 'obsidiana-campaign-backup',
      version: 2,
      characters: [],
      campaignState: {},
      privateCampaignState: {},
    }))
      .toMatchObject({ characters: [] });
  });
});
