export const PENDING_CAMPAIGN_CHARACTER_SETUP_KEY = 'dd5e-pending-campaign-character-setup-v1';

export function readPendingCampaignCharacterSetup(storage) {
  try {
    const target = storage || globalThis.sessionStorage;
    const parsed = JSON.parse(target?.getItem(PENDING_CAMPAIGN_CHARACTER_SETUP_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object' || typeof parsed.campaignId !== 'string' || !parsed.campaignId) return null;
    return {
      campaignId: parsed.campaignId,
      campaignName: typeof parsed.campaignName === 'string' ? parsed.campaignName : '',
      userId: typeof parsed.userId === 'string' ? parsed.userId : '',
    };
  } catch {
    return null;
  }
}

export function savePendingCampaignCharacterSetup(setup, storage) {
  if (!setup?.campaignId) return false;
  try {
    const target = storage || globalThis.sessionStorage;
    target?.setItem(PENDING_CAMPAIGN_CHARACTER_SETUP_KEY, JSON.stringify({
      campaignId: setup.campaignId,
      campaignName: typeof setup.campaignName === 'string' ? setup.campaignName : '',
      userId: typeof setup.userId === 'string' ? setup.userId : '',
    }));
    return true;
  } catch {
    return false;
  }
}

export function clearPendingCampaignCharacterSetup(campaignId, storage) {
  try {
    const target = storage || globalThis.sessionStorage;
    const current = readPendingCampaignCharacterSetup(target);
    if (!current || (campaignId && current.campaignId !== campaignId)) return false;
    target?.removeItem(PENDING_CAMPAIGN_CHARACTER_SETUP_KEY);
    return true;
  } catch {
    return false;
  }
}

export function copyCharacterIntoCampaign(character, id = globalThis.crypto?.randomUUID?.()) {
  if (!character || typeof character !== 'object' || !id) throw new Error('No se pudo preparar la ficha para esta campaña.');
  return { ...structuredClone(character), id };
}
