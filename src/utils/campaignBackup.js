const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

export function createCampaignBackup({
  campaign,
  characters,
  campaignState,
  privateCampaignState,
  exportedAt = new Date().toISOString(),
}) {
  return {
    format: 'obsidiana-campaign-backup',
    version: 2,
    exportedAt,
    campaign: {
      id: campaign?.id || 'baldur',
      name: campaign?.name || 'Campaña',
    },
    characters: Array.isArray(characters) ? characters : [],
    campaignState: asObject(campaignState),
    privateCampaignState: asObject(privateCampaignState),
  };
}

export function normalizeCampaignBackup(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Array.isArray(value.characters)) {
    return null;
  }

  const isCurrentFormat = value.format === 'obsidiana-campaign-backup';
  const hasLegacyBackupData = [
    'campaignState',
    'privateCampaignState',
    'playerInfo',
    'dmTopics',
    'dmTools',
    'partyLoot',
    'journalEntries',
    'campaignNotes',
    'playerPoll',
    'liveTable',
  ].some((key) => Object.prototype.hasOwnProperty.call(value, key));
  if (!isCurrentFormat && !hasLegacyBackupData) return null;
  if (isCurrentFormat && ![1, 2].includes(value.version)) return null;
  if (
    isCurrentFormat &&
    value.version === 2 &&
    (!value.campaignState || typeof value.campaignState !== 'object' || Array.isArray(value.campaignState) ||
      !value.privateCampaignState || typeof value.privateCampaignState !== 'object' || Array.isArray(value.privateCampaignState))
  ) return null;

  const legacyCampaignState = {
    sharedPartyLoot: value.partyLoot,
    sharedJournal: value.journalEntries,
    sharedNotes: value.campaignNotes,
    playerInfo: value.playerInfo,
    playerPoll: value.playerPoll,
    liveTable: value.liveTable,
  };
  const campaignState = value.campaignState
    ? asObject(value.campaignState)
    : Object.fromEntries(
      Object.entries(legacyCampaignState).filter(([, entry]) => entry !== undefined),
    );
  const legacyPrivateState = {
    dmTopics: value.dmTopics,
    dmTools: value.dmTools,
  };

  return {
    campaign: asObject(value.campaign),
    characters: value.characters,
    campaignState,
    privateCampaignState: {
      ...legacyPrivateState,
      ...asObject(value.privateState),
      ...asObject(value.privateCampaignState),
    },
  };
}
