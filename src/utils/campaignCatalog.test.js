import { describe, expect, it } from 'vitest';
import { normalizeCampaignCatalog } from './campaignCatalog';

describe('catálogo inicial de campañas', () => {
  it('quita la campaña de ejemplo vacía y deja el catálogo vacío', () => {
    expect(normalizeCampaignCatalog([{ id: 'baldur', name: 'La Caída de Baldur' }])).toEqual([]);
    expect(normalizeCampaignCatalog(null)).toEqual([]);
  });

  it('conserva una campaña local con datos y cualquier campaña creada por el usuario', () => {
    const legacyWithContent = { id: 'baldur', name: 'La Caída de Baldur' };
    const userCampaign = { id: 'custom', name: 'La mina', role: 'local' };

    expect(normalizeCampaignCatalog([legacyWithContent, userCampaign], true)).toEqual([
      legacyWithContent,
      userCampaign,
    ]);
  });

  it('no elimina una campaña compartida aunque use el identificador antiguo', () => {
    const shared = { id: 'baldur', name: 'La Caída de Baldur', isRemote: true, role: 'owner' };

    expect(normalizeCampaignCatalog([shared])).toEqual([shared]);
  });
});
