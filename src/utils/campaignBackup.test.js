import { describe, expect, it } from 'vitest';
import {
  createCampaignBackup, normalizeCampaignBackup, withCampaignPdfs, preparePdfRestore, missingPdfNames,
} from './campaignBackup';

describe('campaign backup files', () => {
  it('restaura el PDF único, su orden y el informe de lectura sin exigir estadísticas', async () => {
    const pdf = { id: 'solo', kind: 'adventure-guide', adventureOnly: true, adventureName: 'mina.pdf' };
    const backup = createCampaignBackup({ campaign: { id: 'a' }, campaignState: { pdfLibrary: [pdf] } });
    const guide = { scenes: [{ id: 's1', reading: [{ text: 'La mina', page: 6 }] }], statBlocks: [], reports: ['Página 6'] };
    const record = { campaignId: 'a', sections: [], guide, adventureBlob: new Blob(['%PDF-1.7\nMina']) };
    const saved = await withCampaignPdfs(backup, async () => record);
    const { records: [restored] } = preparePdfRestore(normalizeCampaignBackup(JSON.parse(JSON.stringify(saved))), 'b');
    expect(restored.guide).toEqual(guide);
    expect(restored.statsBlob).toBeUndefined();
    expect(await restored.adventureBlob.text()).toBe('%PDF-1.7\nMina');
  });

  it('recupera los originales, la guía y la escena en otra campaña sin compartir los bytes', async () => {
    const backup = createCampaignBackup({
      campaign: { id: 'origen' },
      campaignState: {
        pdfLibrary: [
          { id: 'builtin-torre' }, { id: 'map', name: 'mapa.pdf' },
          { id: 'book', name: 'La oveja', kind: 'adventure-guide', adventureName: 'aventura.pdf', statsName: 'stats.pdf' },
        ],
        playerInfo: { playerBoard: { sceneId: 'book/s1' } },
      },
      privateCampaignState: { dmTopics: { director: {
        bookId: 'book', positions: { book: 2 }, drafts: { 'book/s1': 'Secreto' }, routes: { book: ['s1'] }, pages: { 'book/s1': 3 },
      } } },
    });
    const blob = new Blob(['%PDF-1.7\n', new Uint8Array(30000).fill(255), '%%EOF']);
    const guide = { version: 3, scenes: [{ id: 's1' }], statBlocks: [{ name: 'Ogro' }] };
    const saved = await withCampaignPdfs(backup, async id => ({
      campaignId: 'origen', sections: ['Primera'],
      ...(id === 'map' ? { blob } : { guide, adventureBlob: blob, statsBlob: new Blob(['%PDF-1.4\nStats']) }),
    }));
    expect(saved.version).toBe(3);
    expect(saved.pdfAttachments.map(item => item.id)).toEqual(['map', 'book']);
    const parsed = normalizeCampaignBackup(JSON.parse(JSON.stringify(saved)));
    expect(missingPdfNames(parsed)).toEqual([]);
    const { records: [map, book], state, privateState } = preparePdfRestore(parsed, 'destino');
    expect(book.id).not.toBe('book');
    expect(book).toMatchObject({ campaignId: 'destino', guide, sections: ['Primera'] });
    expect(map.blob.name).toBe('mapa.pdf');
    expect(book.adventureBlob.name).toBe('aventura.pdf');
    expect(await book.statsBlob.text()).toBe('%PDF-1.4\nStats');
    expect(await map.blob.arrayBuffer()).toEqual(await blob.arrayBuffer());
    expect(await book.adventureBlob.arrayBuffer()).toEqual(await blob.arrayBuffer());
    expect(state.pdfLibrary.map(item => item.id)).toEqual(['builtin-torre', map.id, book.id]);
    expect(JSON.stringify(state)).not.toContain('Secreto');
    expect(JSON.stringify(state).length).toBeLessThan(1000);
    expect(state.playerInfo.playerBoard.sceneId).toBe(book.id + '/s1');
    expect(privateState.dmTopics.director).toEqual({
      bookId: book.id, positions: { [book.id]: 2 }, drafts: { [book.id + '/s1']: 'Secreto' }, routes: { [book.id]: ['s1'] }, pages: { [book.id + '/s1']: 3 },
    });
    parsed.pdfAttachments[1].files.statsBlob.data = '';
    expect(() => preparePdfRestore(parsed, 'destino')).toThrow(/dañado/);
  });

  it('avisa de originales ausentes o de otra campaña y detecta adjuntos omitidos', async () => {
    const backup = createCampaignBackup({
      campaign: { id: 'a' },
      campaignState: { pdfLibrary: [{ id: '1', name: 'Mapa' }, { id: '2', name: 'Notas' }] },
    });
    const partial = await withCampaignPdfs(backup, async id =>
      id === '1' ? undefined : { campaignId: 'b', blob: new Blob(['%PDF-1.4']) });
    expect(partial.pdfAttachments).toEqual([]);
    expect(missingPdfNames(normalizeCampaignBackup(partial))).toEqual(['Mapa', 'Notas']);
    expect(normalizeCampaignBackup({ ...partial, missingPdfs: [] })).toBeNull();
    expect(missingPdfNames(normalizeCampaignBackup(backup))).toEqual(['Mapa', 'Notas']);
  });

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
