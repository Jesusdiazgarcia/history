import { canAct } from './turnOptions';
import { labels, turnId } from './combatSession';

const resources = {
  actionUsed: 'Acción', bonusActionUsed: 'Acción adicional',
  movementUsed: 'Movimiento', reactionUsed: 'Reacción',
};

// El destino revisado puede estar truncado por una trampa aún secreta.
export function publicActionLabel(kind, reviewedLabel, accepted) {
  if (kind === 'move' && !accepted) return labels.move;
  return reviewedLabel || labels[kind];
}

export function proposalCosts(p, result, hit) {
  const costs = [];
  if (p.kind === 'attack' && result.actor?.actionUsed) costs.push('Ataque extra');
  else if (resources[result.field]) costs.push(resources[result.field]);
  if (result.cost?.level) costs.push(result.cost.label);
  if (result.resource) costs.push('1 uso de ' + result.resource.name);
  if (result.charge) costs.push('1 carga de ' + result.item.name);
  else if (result.item && (p.consume || p.kind === 'trade')) costs.push('1 unidad de ' + result.item.name);
  if (result.gold) costs.push(result.gold + ' PO');
  if (result.pool?.sneak && hit) costs.push('Ataque furtivo');
  return costs;
}

export function actionProblem(hero, entry) {
  if (canAct(hero, entry)) return '';
  if (hero.dead || hero.deathSaves?.dead) return 'Tu personaje ha muerto. Consulta con el DM cómo continuar.';
  if ((hero.hp?.current ?? entry.hp) <= 0) return 'Estás a 0 PG. Revisa con el DM si debes tirar una salvación contra muerte.';
  const condition = [...(hero.conditions || []), ...(entry.conditions || [])]
    .find(c => ['Incapacitado','Paralizado','Petrificado','Aturdido','Inconsciente'].includes(c));
  return (condition || 'Sin acciones') + ' · Pide al DM que revise cuándo termina el efecto.';
}

export function turnPrompt({ reaction, request, group, own, active, step, problem, choice, target, actor }) {
  if (reaction) return 'Responde a la reacción o elige «Dejar pasar».';
  if (request || group) return 'El DM espera tu tirada. Usa el botón de la solicitud.';
  if (own) return 'Propuesta enviada. Espera la respuesta del DM.';
  if (!active) return actor ? 'Actúa ' + actor + '. Puedes preparar tu intención.' : 'Espera a que el DM te dé el turno.';
  if (problem) return problem;
  if (step) return step.text;
  if (choice === 'attack') return 'Revisa el daño y tira contra ' + target + '.';
  if (choice === 'spell') return 'Revisa el coste y los objetivos antes de proponer el conjuro.';
  return 'Revisa tu elección y envíala al DM.';
}

export function modeWarning(mode, { proposals, requests, team }) {
  if (mode === 'auto') return 'Se aprobarán automáticamente las acciones compatibles, incluidas las pendientes. ¿Activar el modo automático?';
  if (mode !== 'manual') return '';
  const changes = [
    proposals && 'las propuestas pendientes',
    requests && 'las solicitudes abiertas',
    team && 'el plan cooperativo en curso',
  ].filter(Boolean);
  return changes.length ? 'El modo manual cancelará ' + changes.join(' y ') + '. ¿Continuar?' : '';
}

export function turnWarning(session, table, entry) {
  const losses = [];
  if (session && table && Object.values(session.proposals || {}).some(p => !p.status && p.turn === turnId(table))) {
    losses.push('las propuestas pendientes');
  }
  const plan = session?.teamPlan;
  if (plan?.status === 'aprobada' && plan.kind === 'assist' && plan.done[plan.leaderId] &&
      table?.activeCharacterId === plan.allyId) losses.push('la ventaja por ayuda');
  if (entry?.effects?.some(e => e.remainingTurns <= 1)) {
    losses.push('los efectos con un turno restante');
  }
  return losses.length ? 'Al cambiar de turno caducan ' + losses.join(' y ') + '. ¿Continuar?' : '';
}

export function actionGroups(actions, choice, planned) {
  const priority = [...new Set([choice, planned, 'attack', 'spell', 'move', 'dodge', ...actions])]
    .filter(a => actions.includes(a)).slice(0, 4);
  return {
    main: actions.filter(a => priority.includes(a)),
    other: actions.filter(a => !priority.includes(a)),
  };
}
