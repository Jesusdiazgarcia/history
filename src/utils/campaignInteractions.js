export function toggleCharacterQuestProgress(quests, questId, characterId) {
  if (!Array.isArray(quests) || !questId || !characterId) return Array.isArray(quests) ? quests : [];
  return quests.map((quest) => {
    if (quest.id !== questId || quest.status !== 'Activa') return quest;
    const progressByCharacter = { ...(quest.progressByCharacter || {}) };
    if (progressByCharacter[characterId]) delete progressByCharacter[characterId];
    else progressByCharacter[characterId] = true;
    return { ...quest, progressByCharacter };
  });
}

export function toggleLootInterest(offers, offerId, characterId) {
  if (!Array.isArray(offers) || !offerId || !characterId) return Array.isArray(offers) ? offers : [];
  return offers.map((offer) => {
    if (offer.id !== offerId || offer.status === 'assigned') return offer;
    const interestedCharacterIds = Array.isArray(offer.interestedCharacterIds)
      ? offer.interestedCharacterIds
      : [];
    return {
      ...offer,
      interestedCharacterIds: interestedCharacterIds.includes(characterId)
        ? interestedCharacterIds.filter((id) => id !== characterId)
        : [...interestedCharacterIds, characterId],
    };
  });
}

export function assignLootOffer(offers, offerId, characterId) {
  if (!Array.isArray(offers) || !offerId || !characterId) return Array.isArray(offers) ? offers : [];
  if (!offers.some((offer) => offer.id === offerId)) return offers;
  return offers.map((offer) =>
    offer.id === offerId && offer.status !== 'assigned'
      ? { ...offer, status: 'assigned', assignedTo: characterId, assignedAt: new Date().toISOString() }
      : offer,
  );
}

export function appendCampaignActivity(entries, event) {
  const existing = Array.isArray(entries)
    ? entries.filter((entry) => entry && typeof entry.action === 'string')
    : [];
  if (!event || typeof event.actor !== 'string' || typeof event.action !== 'string') return existing;

  return [{
    id: typeof event.id === 'string' ? event.id : crypto.randomUUID(),
    actor: event.actor,
    action: event.action,
    createdAt: typeof event.createdAt === 'string' ? event.createdAt : new Date().toISOString(),
  }, ...existing].slice(0, 20);
}
