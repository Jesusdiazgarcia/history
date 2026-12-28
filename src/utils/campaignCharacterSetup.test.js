import { describe, expect, it } from 'vitest';
import {
  clearPendingCampaignCharacterSetup,
  copyCharacterIntoCampaign,
  readPendingCampaignCharacterSetup,
  savePendingCampaignCharacterSetup,
} from './campaignCharacterSetup';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key),
  };
}

describe('preparación de personaje tras una invitación', () => {
  it('recuerda la elección pendiente por campaña y permite cerrarla solo para esa campaña', () => {
    const storage = memoryStorage();
    expect(savePendingCampaignCharacterSetup({ campaignId: 'camp-1', campaignName: 'La cripta', userId: 'user-1' }, storage)).toBe(true);
    expect(readPendingCampaignCharacterSetup(storage)).toEqual({ campaignId: 'camp-1', campaignName: 'La cripta', userId: 'user-1' });
    expect(clearPendingCampaignCharacterSetup('camp-2', storage)).toBe(false);
    expect(readPendingCampaignCharacterSetup(storage)?.campaignId).toBe('camp-1');
    expect(clearPendingCampaignCharacterSetup('camp-1', storage)).toBe(true);
    expect(readPendingCampaignCharacterSetup(storage)).toBeNull();
  });

  it('copia una ficha para otra campaña con identificador nuevo sin alterar el original', () => {
    const source = { id: 'local-1', name: 'Iria', notes: 'Su secreto', inventory: [{ name: 'Daga' }] };
    const copy = copyCharacterIntoCampaign(source, 'campaign-copy-1');
    expect(copy).toEqual({ ...source, id: 'campaign-copy-1' });
    expect(copy.inventory).not.toBe(source.inventory);
    expect(source.id).toBe('local-1');
  });
});
