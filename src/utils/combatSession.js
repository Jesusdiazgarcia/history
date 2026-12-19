import { adjustedDamage } from './monsterRules';
import { closeAttack } from './tactics';
import { isEncounterEnemy } from './combatNavigation';
import { characterPactSlots, characterSpellSlots, effectiveRollMode, getAttackBonus, mod, saveTotal, skillTotal, diceSidesForFormula, parseAndRollFormula } from './character';
import { resolveAttackRoll, isCriticalHit } from './combatRules';
import { SKILLS } from '../data/skills';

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

export function undoReaction(session, proposalId) {
  const p = session.proposals[proposalId];
  if (p?.kind !== 'reaction' || p.status !== 'aprobada') return session;
  const req = session.requests[p.request];
  if (!req || req.closed || req.answers[p.hero]?.proposalId !== proposalId) return session;
  const answers = { ...req.answers };
  delete answers[p.hero];
  // Un cierre reservado con todas las respuestas ya no es válido.
  const reservations = { ...session.reservations };
  delete reservations[req.id];
  return { ...session, reservations,
    proposals: { ...session.proposals, [p.id]: { ...p, status: 'deshecha' } },
    requests: { ...session.requests, [req.id]: { ...req, answers } } };
}

export function resolveDamage(result, adjust = {}) {
  const hit = adjust.hit ?? result.hit;
  if (!hit) return { hit: false, damage: 0 };
  const raw = adjust.damage ?? (result.needsDamage ? '' : result.damage);
  const damage = Number(raw);
  if (String(raw).trim() === '' || !Number.isInteger(damage) || damage < 0 || damage > 9999)
    return { hit, error: 'Indica el daño del impacto (0 a 9999).' };
  return { hit, damage:adjustedDamage(result.target,damage,result.damageType) };
}
export const actionField = (kind, spell) => {
  if (kind === 'move') return 'movementUsed';
  if (kind === 'reaction') return 'reactionUsed';
  if (kind === 'bonus' || kind === 'inspire' || (kind === 'spell' && /adicional|bonus/i.test(spell?.time))) return 'bonusActionUsed';
  if (['trade', 'pass', 'end'].includes(kind)) return null;
  return 'actionUsed';
};
export function logEvent(session, event) {
  return { ...session, log: [event, ...session.log.filter(e => e.id !== event.id)].slice(0, 40) };
}

export function checkInfo(req, hero) {
  const skill = SKILLS.find(s => s.key === req.skill);
  const attr = req.kind === 'concentration' ? 'con' : req.ability;
  const advantage = req.kind === 'concentration' && hero.traits?.some(t => t.name?.includes('Conjurador de Guerra'));
  const roll = effectiveRollMode(hero, req.kind === 'skill' ? 'ability' : 'save', advantage ? 'adv' : 'normal',
    req.kind === 'skill' ? skill?.attr : attr, req.kind === 'skill' ? skill?.key : null);
  switch (req.kind) {
    case 'initiative': return { bonus: mod(hero.stats.des), mode: req.advantage?.includes(hero.id) ? 'adv' : 'normal' };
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
  const natural = mode === 'dis' ? Math.min(...result.rolls) : Math.max(...result.rolls);
  return { natural, total: natural + bonus, autoFail: Boolean(autoFail) };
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

export function combatSpellLevel(hero, spell) {
  if (!spell.level) return 0;
  const ordinary = characterSpellSlots(hero);
  const levels = Object.keys(ordinary).map(Number).filter(level => ordinary[level]?.includes(true));
  if (hero.pactLevel && characterPactSlots(hero).includes(true)) levels.push(Number(hero.pactLevel));
  return levels.sort((a, b) => a - b).find(level => level >= spell.level);
}

export function evaluateProposal(session, table, p, entries, heroes, spells, near) {
  const hero = heroes[p.hero];
  const actor = entries.find(e => e.charId === p.hero);
  const target = entries.find(e => e.id === p.target);
  const ally = heroes[p.ally];
  const spell = spells.find(s => s.id === p.spell);
  const field = actionField(p.kind, spell);
  const reaction = isReaction(p.kind);
  if (p.kind === 'end' && reactionOpen(session, table)) return { error: 'Resuelve o cancela las reacciones antes de terminar el turno.' };
  if (!hero || !actor || p.status || !Object.hasOwn(labels, p.kind) || session.mode === 'manual' ||
      !p.device || session.claims[p.hero] !== p.device || p.turn !== turnId(table)) return { error: 'Solicitud caducada' };
  if (reaction) {
    const req = session.requests[p.request];
    if (req?.kind !== 'reaction' || req.closed || req.turn !== p.turn || !req.heroes.includes(p.hero) || req.answers[p.hero]) return { error: 'Reacción cerrada' };
  } else if (p.kind !== 'trade' && table.activeCharacterId !== hero.id) return { error: 'Fuera de turno' };
  if (field && actor[field]) return { error: 'Ya se utilizó este recurso de turno' };
  if (!['pass','end'].includes(p.kind) && (hero.dead || hero.hp.current <= 0 || effectiveRollMode(hero, 'attack').cannotAct)) return { error: 'No puede actuar' };
  if (['help','trade','inspire'].includes(p.kind) && (!ally || ally === hero || !entries.some(e => e.charId === ally.id))) return { error: 'Falta un aliado' };
  const result = { hero, actor, field, ally, target, label: labels[p.kind] };
  if (p.kind === 'attack') {
    const attack = hero.attacks?.[p.index];
    if (!attack || attack.name !== p.name || !target || !isEncounterEnemy(target) || target.hp <= 0 ||
      !Number.isInteger(p.natural) || p.natural < 1 || p.natural > 20) return { error: 'Revisa el ataque y su objetivo' };
    const hit = resolveAttackRoll(p.natural, getAttackBonus(hero, attack), target.ac, target.cover);
    const critical = isCriticalHit(p.natural, target.conditions || [], closeAttack(actor,target,target.distance === near));
    const sides = diceSidesForFormula(attack.dmg, critical);
    const rolls = p.rolls;
    const valid = sides && Array.isArray(rolls) && sides.length === rolls.length &&
      sides.every((s,i) => Number.isInteger(rolls[i]) && rolls[i] >= 1 && rolls[i] <= s);
    const damage = valid && parseAndRollFormula(attack.dmg, critical, rolls);
    return { ...result, ...hit, damageType:attack.type, critical, label: attack.name, damage: damage ? Math.max(0, damage.total) : 0,
      needsDamage: !damage || damage.total > 9999, manual: hit.hit && (!damage || damage.total > 9999) };
  }
  if (p.kind === 'spell' || (p.kind === 'reaction' && p.spell)) {
    if (!spell || !hero.preparedSpells?.includes(spell.id) || /reacci|reaction/i.test(spell.time) !== reaction ||
        combatSpellLevel(hero, spell) == null) return { error: 'Conjuro o espacio no disponible' };
    const level = combatSpellLevel(hero, spell);
    if (p.level != null && p.level !== level) return { error: 'Cambió el espacio disponible. Vuelve a proponer el conjuro.' };
    return { ...result, spell, level, label: spell.name + (level > spell.level ? ' · nivel ' + level : ''), manual: true };
  }
  if (p.kind === 'trade' && p.gold != null) {
    if (!Number.isSafeInteger(p.gold) || p.gold <= 0 || (hero.coins?.po || 0) < p.gold || p.name !== p.gold + ' PO')
      return { error: 'Revisa el oro disponible' };
    return { ...result, gold: p.gold, label: 'Transferir ' + p.gold + ' PO', manual: true };
  }
  if (p.kind === 'item' || p.kind === 'trade') {
    const item = hero.inventory?.[p.index];
    if (!item || item.name !== p.name || (item.quantity ?? 1) < 1) return { error: 'Objeto no disponible' };
    return { ...result, item, label: labels[p.kind] + ' · ' + item.name, manual: p.kind === 'item' };
  }
  if (p.kind === 'inspire') {
    const resource = hero.resources?.find(r => /inspiraci/i.test(r.name) && r.current > 0);
    if (!resource || ally.combatInspiration) return { error: 'Inspiración no disponible' };
    return { ...result, resource };
  }
  return { ...result, manual: ['other','bonus','reaction'].includes(p.kind) };
}

export function spend(hero, p, result) {
  if (result.gold) return { ...hero, coins: { ...hero.coins, po: hero.coins.po - result.gold } };
  if (result.item && (p.kind === 'trade' || p.consume)) {
    return { ...hero, inventory: hero.inventory.flatMap((item, i) => i !== p.index ? [item] :
      item.quantity > 1 ? [{ ...item, quantity: item.quantity - 1 }] : []) };
  }
  if (result.resource) return { ...hero, resources: hero.resources.map(r => r.name === result.resource.name ? { ...r, current: Math.max(0, r.current - 1) } : r) };
  if (!result.spell) return hero;
  const { conc, name } = result.spell;
  const level = result.level ?? result.spell.level;
  const next = { ...hero };
  if (conc) {
    next.concentration = name;
    next.concentrationId = p.id;
  }
  if (level) {
    const ordinary = characterSpellSlots(hero);
    const pact = !ordinary[level]?.includes(true);
    const slots = [...(pact ? characterPactSlots(hero) : ordinary[level])];
    if (!slots.includes(true)) return hero;
    slots[slots.indexOf(true)] = false;
    if (pact) {
      next.slots = ordinary;
      next.pactSlots = slots;
    } else next.slots = { ...ordinary, [level]: slots };
  }
  return next;
}
