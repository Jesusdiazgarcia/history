export function spellRequests(result, proposal) {
  if (!result.save) return {};
  const { ability, dc } = result.save;
  const id = 'save-' + proposal.id;
  const heroes = result.targets.filter(e=>e.kind==='hero').map(e=>e.charId);
  const npcs = result.targets.filter(e=>e.kind==='npc').map(e=>e.id);
  const label = result.spell.name+' · Salvación de '+ability.toUpperCase();
  return {
    request: heroes.length ? { id, kind:'save', sides:20, turn:proposal.turn, heroes, answers:{}, ability, label, dc } : null,
    npcChecks: npcs.map(target => ({id:id+'-'+target, target, label, ability, dc})),
  };
}
