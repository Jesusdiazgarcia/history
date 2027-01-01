import { PUBLIC_DM_TOPIC_KEYS } from './dmTopicState';

const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

const PUBLISHED_TOPIC_KEYS = PUBLIC_DM_TOPIC_KEYS;

export const separateCampaignData = (campaignState, storedPrivateState = {}) => {
  const source = asObject(campaignState);
  const storedPrivate = asObject(storedPrivateState);
  const legacyTopics = asObject(source.dmTopics);
  const storedTopics = asObject(storedPrivate.dmTopics);
  const playerInfo = {
    ...PUBLISHED_TOPIC_KEYS.reduce((published, key) => {
      if (Object.prototype.hasOwnProperty.call(legacyTopics, key)) {
        published[key] = legacyTopics[key];
      }
      return published;
    }, {}),
    ...asObject(source.playerInfo),
  };
  const privateTopics = { ...legacyTopics, ...storedTopics };

  PUBLISHED_TOPIC_KEYS.forEach((key) => delete privateTopics[key]);

  const shared = { ...source };
  delete shared.dmTopics;
  delete shared.dmTools;
  delete shared.privateState;
  // La biblioteca de PDF importados es del DM. No viaja en el estado compartido.
  delete shared.pdfLibrary;
  // La biblioteca de monstruos personalizados también es privada del DM.
  delete shared.monsterLibrary;
  if (Object.keys(playerInfo).length > 0) shared.playerInfo = playerInfo;
  else delete shared.playerInfo;

  const privateState = { ...storedPrivate };
  if (!Array.isArray(privateState.monsterLibrary) && Array.isArray(source.monsterLibrary)) {
    privateState.monsterLibrary = source.monsterLibrary;
  }
  if (
    Object.keys(privateTopics).length > 0 ||
    Object.prototype.hasOwnProperty.call(storedPrivate, 'dmTopics') ||
    Object.prototype.hasOwnProperty.call(source, 'dmTopics')
  ) {
    privateState.dmTopics = privateTopics;
  }
  if (!Object.prototype.hasOwnProperty.call(storedPrivate, 'dmTools') && source.dmTools) {
    privateState.dmTools = source.dmTools;
  }
  if (Object.prototype.hasOwnProperty.call(storedPrivate, 'pdfLibrary')) {
    privateState.pdfLibrary = storedPrivate.pdfLibrary;
  } else if (Array.isArray(source.pdfLibrary)) {
    // Conserva la biblioteca heredada del propietario antes de retirarla de lo compartido.
    privateState.pdfLibrary = source.pdfLibrary;
  }

  return { shared, privateState };
};

export const stripPrivateCampaignData = (campaignState) =>
  separateCampaignData(campaignState).shared;
