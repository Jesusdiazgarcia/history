export function tableStorageKey(campaignId, userId) {
  return 'dd5e-table-character-' + (userId ? userId + ':' : '') + campaignId;
}

// Consultar una ficha no cambia la identidad con la que se participa.
export function resolveTableSelection({ characters, attendance, selectedId, member, userId, status, assignments = [] }) {
  const assigned = member && status !== 'unavailable'
    ? new Set(status === 'ready' && userId
      ? assignments.filter(row => row.user_id === userId).map(row => row.character_id)
      : [])
    : null;
  const presentCharacters = characters.filter(hero =>
    attendance?.[hero.id] !== false && (!assigned || assigned.has(hero.id)));
  const playing = selectedId
    ? presentCharacters.find(hero => hero.id === selectedId) || null
    : presentCharacters.length === 1 ? presentCharacters[0] : null;
  return { presentCharacters, playing };
}
