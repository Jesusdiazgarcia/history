import { adjustedDamage } from './monsterRules';
import { reviewMove } from './playerMovement';
import { afterSpellCast, preparedIdsFor } from './subclassSpells';
import { inspirationPool, spendResource } from './classResources';
import { teamStep, undoTeam } from './cooperativeActions';
import { closeAttack, visibleOnMap } from './tactics';
import { isEncounterEnemy } from './combatNavigation';
import { characterPactSlots, characterSpellSlots, effectiveD20Total, effectiveRollMode, getAttackBonus, initiativeProfile, attackCriticalMinimum, saveTotal, skillTotal, diceSidesForFormula, parseAndRollFormula } from './character';
import { featCover, resolveAttackRoll, isCriticalHit } from './combatRules';
import { SKILLS } from '../data/skills';
import { spellStats, armorRuleEffects, subclassDie } from './character';
import { consumeInventoryItem } from './inventoryUsage';
import { attackDamage, canAct, remainingAttacks, remainingMovement, spellSave } from './turnOptions';

export const modes = { manual: 'Manual', assisted: 'Asistida', auto: 'Automática' };
export const labels = {
  attack: 'Atacar', spell: 'Conjuro', dodge: 'Esquivar', move: 'Mover', item: 'Usar objeto',
  help: 'Ayudar', other: 'Otra acción', bonus: 'Acción adicional', end: 'Finalizar turno',
  reaction: 'Reacción', pass: 'Dejar pasar', trade: 'Entregar objeto u oro', inspire: 'Dar inspiración',
};
export const checks = {
  initiative: 'Iniciativa', save: 'Salvación', skill: 'Habilidad', concentration: 'Concentración',
  death: 'Salvación contra muerte', custom: 'Tirada personalizada', reaction: 'Reacción',
};
export const newSession = (mode = 'assisted') => ({
  id: crypto.randomUUID(), mode, claims: {}, proposals: {}, plans: {}, requests: {}, signals: {}, log: [],
});
export const turnId = table => [table?.turnId || '', table?.round, table?.turns?.[0]?.id].join('/');
export const isReaction = kind => kind === 'reaction' || kind === 'pass';
export function quickAttackCost(session, table, actor, hero) {
  if (!session || session.mode === 'manual' || table?.activeCharacterId !== hero?.id) return {};
  if (!actor || !canAct(hero,actor)) return { error:'Este personaje no puede actuar.' };
  if (!remainingAttacks(hero,actor)) return { error:'Ya usó su acción. Deshaz la acción anterior o pasa el turno.' };
  if (Object.values(session.proposals).some(p => p.hero === hero.id && p.turn === turnId(table) &&
      !p.status && !isReaction(p.kind))) return { error:'Resuelve primero la propuesta pendiente del jugador.' };
  return { field:'actionUsed' };
}
export const reactionOpen = (session, table) => session && session.mode !== 'manual' &&
  Object.values(session.requests).some(r => r.kind === 'reaction' && !r.closed && r.turn === turnId(table));

function cancelPending(session, matches) {
  const proposals = { ...session.proposals };
  const reservations = { ...session.reservations };
  for (const p of Object.values(proposals)) {
    if (!p.status && matches(p)) {
      proposals[p.id] = { ...p, status: 'anulada' };
      delete reservations[p.id];
    }
  }
  return { ...session, proposals, reservations };
}

export function releaseHero(session, hero) {
  const next = cancelPending(session, p => p.hero === hero);
  const whispers = { ...session.whispers };
  delete whispers[hero];
  return { ...next, whispers, claims: { ...session.claims, [hero]: '' } };
}

export function closeRequest(session, req) {
  const next = cancelPending(session, p => p.request === req.id && isReaction(p.kind));
  return { ...next, requests: { ...session.requests,
    [req.id]: { ...session.requests[req.id], closed: true } } };
}

export function undoCombatRequests(session, operationId) {
  let current = undoReaction(session,operationId);
  const proposal = current.proposals[operationId];
  if (proposal?.kind === 'attack' && proposal.status === 'aprobada') {
    current = { ...current, proposals: { ...current.proposals, [operationId]: { ...proposal, status: 'deshecha' } } };
  }
  for (const key of ['save-'+operationId,'reaction-'+operationId]) {
    const req = current.requests[key];
    if (!req || req.closed) continue;
    current = closeRequest(current,req);
    if (current.reservations?.[key]) {
      const reservations = {...current.reservations};
      delete reservations[key];
      current = {...current,reservations};
    }
  }
  return undoTeam(current, operationId);
}

export function undoReaction(session, proposalId) {
  const p = session.proposals[proposalId];
  if (p?.kind !== 'reaction' || p.status !== 'aprobada') return session;
  const req = session.requests[p.request];
  if (!req || (req.closed && !req.trigger) || req.answers[p.hero]?.proposalId !== proposalId) return session;
  const answers = { ...req.answers };
  delete answers[p.hero];
  // Un cierre reservado con todas las respuestas ya no es válido.
  const reservations = { ...session.reservations };
  delete reservations[req.id];
  return { ...session, reservations,
    proposals: { ...session.proposals, [p.id]: { ...p, status: 'deshecha' } },
    requests: { ...session.requests, [req.id]: { ...req, ...(req.trigger ? {closed:false}:{}), answers } } };
}

export function resolveDamage(result, adjust = {}) {
  const hit = adjust.hit ?? result.hit;
  if (!hit) return { hit: false, damage: 0 };
  const raw = adjust.damage ?? (result.needsDamage ? '' : result.damage);
  const damage = Number(raw);
  if (String(raw).trim() === '' || !Number.isInteger(damage) || damage < 0 || damage > 9999)
    return { hit, error: 'Indica el daño del impacto (0 a 9999).' };
  return { hit, damage:adjustedDamage(result.target,damage,result.damageType,result.hero) };
}

// En un crítico por condición el teléfono ya tiró la fórmula normal.
// Intercalar por término conserva el orden de fórmulas como 2d6+1d8+3.
export function completeCriticalDamage(result, extraRolls) {
  const sides = result.missingCriticalDice;
  if (!sides || !Array.isArray(extraRolls) || extraRolls.length !== sides.length) return null;
  const faces = [];
  for (let i = 0; i < sides.length; i++) faces.push(result.baseRolls[i], extraRolls[i]);
  return parseAndRollFormula(result.pool.formula, true, faces);
}
export const actionField = (kind, spell) => {
  if (kind === 'move') return 'movementUsed';
  if (kind === 'reaction') return 'reactionUsed';
  if (kind === 'bonus' || kind === 'inspire' || (kind === 'spell' && /adicional|bonus/i.test(spell?.time))) return 'bonusActionUsed';
  if (['trade', 'pass', 'end'].includes(kind)) return null;
  return 'actionUsed';
};
export function actionCostLabel(kind, spell) {
  const field = actionField(kind, spell);
  if (field === 'movementUsed') return 'Movimiento';
  if (field === 'reactionUsed') return 'Reacción';
  if (field === 'bonusActionUsed') return 'Acción adicional';
  if (!field) return 'Sin coste de acción';
  return 'Acción principal';
}
export function logEvent(session, event) {
  return { ...session, log: [event, ...session.log.filter(e => e.id !== event.id)].slice(0, 40) };
}

export function checkInfo(req, hero) {
  const skill = SKILLS.find(s => s.key === req.skill);
  const attr = req.kind === 'concentration' ? 'con' : req.ability;
  const advantage = req.kind === 'concentration' && hero.traits?.some(t => /Conjurador de Guerra|Lanzador en combate/.test(t.name));
  const roll = effectiveRollMode(hero, req.kind === 'skill' ? 'ability' : 'save', advantage ? 'adv' : 'normal',
    req.kind === 'skill' ? skill?.attr : attr, req.kind === 'skill' ? skill?.key : null);
  switch (req.kind) {
    case 'initiative': {
      const { bonus, advantage } = initiativeProfile(hero);
      return { bonus, mode: advantage || req.advantage?.includes(hero.id) ? 'adv' : 'normal' };
    }
    case 'death': return { bonus: 0, mode: 'normal' };
    case 'skill': return { ...roll, bonus: skillTotal(hero, skill) };
    case 'custom': return { bonus: Number(req.bonus) || 0, mode: 'normal' };
    default: return { ...roll, bonus: saveTotal(hero, attr) };
  }
}

export async function rollCheck(req, hero, roll) {
  const { mode, bonus, autoFail } = checkInfo(req, hero);
  const sides = req.kind === 'custom' ? req.sides : 20;
  const result = await roll({ title: hero.name + ' · ' + req.label, mode, dice: mode === 'normal' ? [sides] : [sides, sides] });
  if (!result) return null;
  const rolled = mode === 'dis' ? Math.min(...result.rolls) : Math.max(...result.rolls);
  const natural = req.kind === 'skill'
    ? subclassDie(hero, rolled, 'ability', SKILLS.find(s => s.key === req.skill)?.attr)
    : subclassDie(hero, rolled, req.kind);
  const d20Test = req.kind !== 'custom' || sides === 20;
  return { natural, total: d20Test ? effectiveD20Total(hero, natural + bonus) : natural + bonus, autoFail: Boolean(autoFail) };
}

export function answer(session, id, hero, result) {
  const request = session.requests[id];
  if (!request || request.closed || !request.heroes.includes(hero) || request.answers[hero]) return session;
  return { ...session, requests: { ...session.requests, [id]: {
    ...request, answers: { ...request.answers, [hero]: result },
  } } };
}

export function propose(session, table, proposal) {
  const p = proposal;
  if (session.mode === 'manual' || session.claims[p.hero] !== p.device || session.proposals[p.id] ||
      p.turn !== turnId(table) || !Object.hasOwn(labels, p.kind)) return session;
  const reaction = isReaction(p.kind);
  if (Object.values(session.proposals).some(item => !item.status && item.turn === p.turn && item.hero === p.hero &&
    isReaction(item.kind) === reaction)) return session;
  if (p.kind === 'end' && reactionOpen(session, table)) return session;
  if (reaction) {
    const req = session.requests[p.request];
    if (req?.kind !== 'reaction' || req.turn !== p.turn || req.closed || !req.heroes.includes(p.hero) || req.answers[p.hero]) return session;
  } else if (table.activeCharacterId !== p.hero && p.kind !== 'trade') return session;
  return { ...session, proposals: { ...session.proposals, [p.id]: p } };
}

export function spellCosts(hero, spell) {
  if (!spell.level) return [{ level: 0, pact: false, label: 'Truco · sin coste de ranura' }];
  const ordinary = characterSpellSlots(hero);
  const costs = Object.keys(ordinary).map(Number).filter(level => ordinary[level]?.includes(true))
    .map(level => ({level,pact:false}));
  if (hero.pactLevel && characterPactSlots(hero).includes(true)) costs.push({level:Number(hero.pactLevel),pact:true});
  return costs.filter(c => c.level >= spell.level && c.level <= 9).sort((a,b)=>a.level-b.level)
    .map(c => ({ ...c, label: '1 ranura'+(c.pact?' de pacto':'')+' de nivel '+c.level }));
}

export function spellCost(hero, spell, level, pact) {
  return spellCosts(hero,spell).find(c => (level == null || level === c.level) &&
    (pact == null || pact === c.pact)) || null;
}

export function combatSpellLevel(hero, spell) {
  return spellCost(hero,spell)?.level;
}

export function turnSpells(hero,entry,spells) {
  if (!canAct(hero,entry) || armorRuleEffects(hero).nonProficient) return [];
  const prepared = preparedIdsFor(hero);
  return spells.filter(sp => prepared.includes(sp.id) &&
    !entry[actionField(/reacci|reaction/i.test(sp.time) ? 'reaction' : 'spell',sp)] && spellCost(hero,sp));
}

export function reactionCandidates(session,turn,candidates,heroes) {
  if (!session || session.mode==='manual') return [];
  return candidates.filter(e=>e.kind==='hero' && heroes[e.charId] && session.claims[e.charId] &&
    !e.reactionUsed && canAct(heroes[e.charId],e) && !Object.values(session.requests).some(r=>
      r.turn===turn && !r.closed && r.kind==='reaction' && r.heroes.includes(e.charId))).map(e=>e.charId);
}

export function evaluateProposal(session, table, p, entries, heroes, spells, near, terrain) {
  const hero = heroes[p.hero];
  const actor = entries.find(e => e.charId === p.hero);
  const target = entries.find(e => e.id === (p.target?.id ?? p.target));
  const ally = heroes[p.ally];
  const spell = spells.find(s => s.id === p.spell);
  const field = actionField(p.kind, spell);
  const reaction = isReaction(p.kind);
  if (p.kind === 'end' && (reactionOpen(session, table) || entries.some(e=>e.pendingImpact))) return { error: 'Resuelve los impactos y reacciones antes de terminar el turno.' };
  if (!hero || !actor || p.status || !Object.hasOwn(labels, p.kind) || session.mode === 'manual' ||
      !p.device || session.claims[p.hero] !== p.device || p.turn !== turnId(table)) return { error: 'Solicitud caducada' };
  if (reaction) {
    const req = session.requests[p.request];
    if (req?.kind !== 'reaction' || req.closed || req.turn !== p.turn || !req.heroes.includes(p.hero) || req.answers[p.hero]) return { error: 'Reacción cerrada' };
  } else if (p.kind !== 'trade' && table.activeCharacterId !== hero.id) return { error: 'Fuera de turno' };
  if (field && actor[field] && !(p.kind === 'attack' && remainingAttacks(hero,actor))) return { error: 'Ya se utilizó este recurso de turno' };
  if (!['pass','end'].includes(p.kind) && !canAct(hero,actor)) return { error: 'No puede actuar' };
  if (p.kind === 'move' && !remainingMovement(hero,actor)) return { error: 'Sin movimiento disponible' };
  if (['help','trade','inspire'].includes(p.kind) && (!ally || ally === hero || !entries.some(e => e.charId === ally.id))) return { error: 'Falta un aliado' };
  const result = { hero, actor, field, ally, target, label: labels[p.kind] };
  if (p.kind === 'move' && p.target?.destination != null) {
    if (!table.moveByCell) return {error:'El tablero ya no permite elegir destino.'};
    return {...result,...reviewMove(actor,p.target,terrain,entries,remainingMovement(hero,actor))};
  }
  if (p.kind === 'move' && actor.tile != null) {
    // En el mapa se descuenta cada tramo real, incluso si se divide el movimiento.
    return { ...result, field:null, manual:true, label:'Mover en el mapa' };
  }
  if (p.kind === 'attack') {
    if (target && !visibleOnMap(table.map,target.id)) return {error:'El objetivo ya no está visible.'};
    if (p.target?.assist !== teamStep(session, p.hero)?.advantage) return { error: 'La ayuda cambió. Repite el ataque.' };
    const attack = hero.attacks?.[p.index];
    if (!attack || attack.name !== p.name || !target || !isEncounterEnemy(target) || target.hp <= 0 ||
      !Number.isInteger(p.natural) || p.natural < 1 || p.natural > 20) return { error: 'Revisa el ataque y su objetivo' };
    const cover = featCover(hero, attack, target.cover);
    const hit = resolveAttackRoll(p.natural, effectiveD20Total(hero, getAttackBonus(hero, attack)),
      target.ac, cover, attackCriticalMinimum(hero, attack));
    const critical = hit.hit && (hit.critical || isCriticalHit(p.natural, target.conditions || [],
      closeAttack(actor,target,(target.distance || near) === near,table.map)));
    const pool = attackDamage(hero,{...actor,targetTile:target.tile},attack,p.target?.sneak === true,terrain ?? table.map,table.turnId);
    if (p.target?.sneak && !pool.sneak) return {error:'Furtivo no disponible'};
    const rolls = p.rolls;
    const damage = Array.isArray(rolls) && parseAndRollFormula(pool.formula, critical, rolls);
    const base = critical && !hit.critical && !damage && Array.isArray(rolls) && rolls.length > 0 &&
      rolls.length <= 30 && parseAndRollFormula(pool.formula, false, rolls);
    return { ...result, ...hit, pool, damageType:attack.type, critical, label: attack.name, damage: damage ? Math.max(0, damage.total) : 0,
      damageDetail: damage?.detail, effectiveArmorClass: Number(target.ac) + (Number(cover) || 0),
      ...(base ? {missingCriticalDice:diceSidesForFormula(pool.formula), baseRolls:rolls, baseDetail:base.detail} : {}),
      needsDamage: !damage || damage.total > 9999, manual: hit.hit && (pool.sneak || !damage || damage.total > 9999) };
  }
  if (p.kind === 'spell' || (p.kind === 'reaction' && p.spell)) {
    if (!spell || armorRuleEffects(hero).nonProficient || !preparedIdsFor(hero).includes(spell.id) || /reacci|reaction/i.test(spell.time) !== reaction)
      return { error: 'Conjuro o espacio no disponible' };
    const trigger = reaction && session.requests[p.request].trigger;
    if (trigger && (trigger!=='hit' || spell.id!==8)) return {error:'Este conjuro no responde a ese evento'};
    const cost = spellCost(hero, spell, p.level, p.target?.pact);
    if (!cost) return { error: 'Cambió el espacio disponible. Vuelve a proponer el conjuro.' };
    const { level } = cost;
    const ids = p.target?.ids ?? [];
    const ability = spellSave(spell);
    if (!Array.isArray(ids) || ids.length > 64 || new Set(ids).size !== ids.length || (ability && !ids.length))
      return { error:'Revisa los objetivos del conjuro' };
    const targets = entries.filter(e=>ids.includes(e.id) && !e.lair && e.side !== 'scenery');
    if (targets.length !== ids.length) return { error:'Cambió un objetivo del conjuro' };
    if (targets.some(t => t.kind === 'npc' && !visibleOnMap(table.map,t.id)))
      return {error:'Un objetivo del conjuro ya no está visible.'};
    const save = ability ? { ability, dc: spellStats(hero, spell).dc } : null;
    return { ...result, spell, level, cost, targets, save, label: spell.name + (level > spell.level ? ' · nivel ' + level : ''), manual: true };
  }
  if (p.kind === 'trade' && p.gold != null) {
    if (!Number.isSafeInteger(p.gold) || p.gold <= 0 || (hero.coins?.po || 0) < p.gold || p.name !== p.gold + ' PO')
      return { error: 'Revisa el oro disponible' };
    return { ...result, gold: p.gold, label: 'Transferir ' + p.gold + ' PO', manual: true };
  }
  if (p.kind === 'item' || p.kind === 'trade') {
    const item = hero.inventory?.[p.index];
    if (!item || item.name !== p.name || (item.quantity ?? 1) < 1) return { error: 'Objeto no disponible' };
    if (p.kind === 'item' && item.maxUses > 0) {
      const usage = consumeInventoryItem(hero.inventory,p.index);
      if (usage.status !== 'used') return {error:'No quedan cargas. Elige otro objeto.'};
      return {...result,item,charge:true,manual:true,label:labels.item + ' · ' + item.name};
    }
    return { ...result, item, label: labels[p.kind] + ' · ' + item.name, manual: p.kind === 'item' };
  }
  if (p.kind === 'inspire') {
    const resource = inspirationPool(hero);
    if (!resource || ally.combatInspiration) return { error: 'Inspiración no disponible' };
    return { ...result, resource };
  }
  return { ...result, manual: ['other','bonus','reaction'].includes(p.kind) };
}

export function spend(hero, p, result) {
  if (result.gold) return { ...hero, coins: { ...hero.coins, po: hero.coins.po - result.gold } };
  if (result.charge) {
    const item = hero.inventory?.[p.index];
    if (item?.name !== p.name || !(item.maxUses > 0)) return hero;
    const usage = consumeInventoryItem(hero.inventory,p.index);
    return usage.status === 'used' ? {...hero,inventory:usage.nextInventory} : hero;
  }
  if (result.item && (p.kind === 'trade' || p.consume)) {
    return { ...hero, inventory: hero.inventory.flatMap((item, i) => i !== p.index ? [item] :
      item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []) };
  }
  if (result.resource?.owner === 'Bardo') return spendResource(hero, result.resource.name, 1) ?? hero;
  if (result.resource) return { ...hero, resources: hero.resources.map(r => r.name === result.resource.name ? { ...r, current: Math.max(0, r.current - 1) } : r) };
  if (!result.spell) return hero;
  const { conc, name } = result.spell;
  const cost = spellCost(hero, result.spell, result.level, result.cost?.pact);
  if (!cost || (result.level != null && cost.level !== result.level) ||
      (result.cost && result.cost.pact !== cost.pact)) return hero;
  const { level, pact } = cost;
  const next = { ...hero };
  if (conc) {
    next.concentration = name;
    next.concentrationId = p.id;
  }
  if (level) {
    const ordinary = characterSpellSlots(hero);
    const slots = [...(pact ? characterPactSlots(hero) : ordinary[level])];
    if (!slots.includes(true)) return hero;
    slots[slots.indexOf(true)] = false;
    if (pact) {
      next.slots = ordinary;
      next.pactSlots = slots;
    } else next.slots = { ...ordinary, [level]: slots };
  }
  return afterSpellCast(next, result.spell, level);
}
