import { describe, expect, it } from 'vitest';
import { searchCampaign } from './campaignSearch';

describe('campaign-wide search', () => {
  const data = {
    characters: [{ id: 'hero-1', name: 'Iria', inventory: [{ name: 'Llave antigua' }] }],
    campaignState: {
      playerInfo: {
        playerNpcs: [{ id: 'npc-1', name: 'Maese Orin', description: 'Guardián del puente' }],
        playerQuests: [{ id: 'quest-1', title: 'Encontrar la brújula' }],
      },
    },
    privateCampaignState: {
      dmTopics: { npcs: [{ name: 'Orin', motivation: 'Busca el sello secreto' }] },
    },
  };

  it('searches player-visible campaign content without exposing DM secrets', () => {
    const npcResults = searchCampaign('guardián', data);
    expect(npcResults).toHaveLength(1);
    expect(npcResults[0]).toMatchObject({ title: 'Maese Orin', category: 'PNJ', href: '/mesa' });
    expect(searchCampaign('sello secreto', data)).toEqual([]);
  });

  it('includes DM-private material only when explicitly enabled', () => {
    const results = searchCampaign('sello secreto', { ...data, includePrivate: true });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ category: 'PNJ privado', href: '/dm' });
  });

  it('offers DM shortcuts without exposing them to players', () => {
    expect(searchCampaign('proyector', data)).toEqual([]);
    expect(searchCampaign('proyector', { ...data, includePrivate: true }))
      .toContainEqual(expect.objectContaining({
        title: 'Proyectar la mesa',
        category: 'Acceso directo',
        href: '/mesa?projector=1',
      }));
  });

  it('matches text without accents and returns nothing for blank queries', () => {
    expect(searchCampaign('brujula', data).map((result) => result.title))
      .toContain('Encontrar la brújula');
    expect(searchCampaign('llave', data).map((result) => result.title)).toContain('Iria');
    expect(searchCampaign('   ', data)).toEqual([]);
  });
});
