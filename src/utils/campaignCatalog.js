const LEGACY_STARTER_ID = 'baldur';
const LEGACY_STARTER_NAME = 'La Caída de Baldur';

export function normalizeCampaignCatalog(value, hasLegacyStarterData = false) {
  if (!Array.isArray(value)) return [];
  return value.filter((campaign) => !(
    campaign?.id === LEGACY_STARTER_ID &&
    campaign?.name === LEGACY_STARTER_NAME &&
    !campaign?.isRemote &&
    !hasLegacyStarterData
  ));
}
