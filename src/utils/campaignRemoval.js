export function campaignAction(campaign) {
  if (!campaign?.id) return null;
  if (!campaign.isRemote) return 'local';
  if (campaign.role === 'owner') return 'delete';
  if (campaign.role === 'member') return 'leave';
  return null;
}

export function emptyLocalCampaign() {
  return { id: crypto.randomUUID(), name: 'Partida local', role: 'local', isRemote: false };
}

export function withoutCampaign(list, id) {
  const remaining = list.filter(c => c.id !== id);
  return remaining.length ? remaining : [emptyLocalCampaign()];
}

export function omitCampaign(map, id) {
  if (!Object.hasOwn(map, id)) return map;
  const next = { ...map };
  delete next[id];
  return next;
}

// Solo claves exactas. No borrar borradores ni cambios pendientes de otra identidad.
export function clearCampaignStorage(storage, campaign, userId, characters) {
  const { id, isRemote } = campaign;
  const selection = isRemote ? userId + ':' + id : id;
  const keys = [
    'dd5e-table-character-' + selection, 'dd5e-forge-v1-' + selection,
    ...['campaign-state', 'campaign-private-state', 'roll-history', 'party-loot', 'journal',
      'campaign-notes-v1', 'dm-topics', 'dm-tools', 'combat', 'combat-favorites', 'pending-treasure',
      'share-live-table', 'table-alerts', 'tactical-maps-v1', 'learned-mechanics',
      'remote-version-campaign', 'remote-version-private'].map(prefix => 'dd5e-' + prefix + '-' + id),
    ...characters.flatMap(hero => ['dd5e-player-notes-v1-' + selection + '-' + hero.id,
      'dd5e-quick-skills-v1-' + id + '-' + hero.id, 'dd5e-badge-' + id + '-' + hero.id,
      'dd5e-reward-seen-' + id + '-' + hero.id]),
  ];
  if (!isRemote && id === 'baldur') keys.push('dd5e-characters-v1', 'dd5e-combat-v1', 'dd5e-campaign-notes-v1');
  else keys.push('dd5e-characters-' + id);
  for (const key of keys) storage.removeItem(key);
}
