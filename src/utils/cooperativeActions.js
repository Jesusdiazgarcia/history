import { canAct } from './turnOptions';
import { isEncounterEnemy } from './combatNavigation';
import { participants, ready, closed, cooperativeStatus } from './teamReadiness';

export const COOPERATIVE_KINDS = {
  combined: {
    label: 'Ataque combinado',
    icon: 'swords',
    description: 'Tras la aprobación del DM, cada héroe ataca al mismo enemigo en su turno. Cada ataque usa su acción habitual.',
  },
  assist: {
    label: 'Asistir a un compañero',
    icon: 'volunteer_activism',
    description: 'Usa Ayudar en tu turno. Tras aprobarlo el DM, tu aliado tendrá ventaja en su próximo ataque.',
  },
  strategy: {
    label: 'Coordinar estrategia',
    icon: 'psychology',
    description: 'Acordad un plan común para la escena o el combate.',
  },
};

const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const makeId = () => (typeof crypto !== 'undefined' && crypto.randomUUID
  ? crypto.randomUUID()
  : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function normalizeCooperativeActions(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item) => item && typeof item === 'object' && COOPERATIVE_KINDS[item.kind] && clean(item.leaderId))
    .slice(0, 24)
    .map((item) => ({
      ...item,
      id: clean(item.id) || makeId(),
      title: clean(item.title) || COOPERATIVE_KINDS[item.kind].label,
      status: cooperativeStatus(item),
      readyBy: Array.isArray(item.readyBy) ? [...new Set(item.readyBy.filter(Boolean))] : [],
    }));
}

export function createCooperativeAction(input) {
  const kind = input?.kind;
  const meta = COOPERATIVE_KINDS[kind];
  if (!meta) return null;
  const leaderId = clean(input.leaderId);
  const leaderName = clean(input.leaderName) || 'Héroe';
  const allyId = clean(input.allyId);
  const allyName = clean(input.allyName);
  const targetName = clean(input.targetName);
  const title = clean(input.title) || meta.label;
  const detail = clean(input.detail);
  if (!leaderId) return null;
  if ((kind === 'combined' || kind === 'assist') && (!allyId || allyId === leaderId || !allyName)) {
    return null;
  }
  if (kind === 'combined' && !targetName) return null;
  if (kind === 'strategy' && !detail && !clean(input.title)) return null;
  return {
    id: clean(input.id) || makeId(),
    kind,
    title,
    detail,
    leaderId,
    leaderName,
    allyId: allyId || '',
    allyName: allyName || '',
    targetId: clean(input.targetId),
    sessionId: clean(input.sessionId),
    targetName,
    status: 'preparada',
    readyBy: [],
    createdAt: new Date().toISOString(),
  };
}

export function toggleCooperativeReady(actions, actionId, characterId) {
  if (!Array.isArray(actions) || !actionId || !characterId) return actions || [];
  return actions.map((action) => {
    if (action.id !== actionId || closed(action) || !participants(action).includes(characterId)) return action;
    const readyBy = Array.isArray(action.readyBy) ? action.readyBy : [];
    const nextReady = readyBy.includes(characterId)
      ? readyBy.filter((id) => id !== characterId)
      : [...readyBy, characterId];
    return {
      ...action,
      readyBy: nextReady,
      status: ready({ ...action, readyBy: nextReady }) ? 'lista' : 'preparada',
    };
  });
}

export function setCooperativeStatus(actions, actionId, status, characterId) {
  return actions.map(action => {
    if (action.id !== actionId || closed(action) || !participants(action).includes(characterId)) return action;
    if (status === 'cancelada') return { ...action, status };
    if (status === 'resuelta' && !action.sessionId && ready(action)) return { ...action, status };
    return action;
  });
}

// La planificación es social. Solo el director puede activar el plan en la sesión.
export function teamProblem(plan, session, entries, heroes) {
  if (!plan || closed(plan) || !ready(plan) || plan.sessionId !== session.id || session.mode === 'manual') return 'Plan caducado';
  if (plan.kind === 'strategy') return '';
  if (!['combined', 'assist'].includes(plan.kind) || plan.leaderId === plan.allyId) return 'Revisa la pareja';
  for (const id of participants(plan)) {
    const actor = entries.find(entry => entry.charId === id);
    if (!actor || !heroes[id] || !session.claims[id]) return 'Ambos jugadores deben vincular sus fichas';
    if (!canAct(heroes[id], actor)) return heroes[id].name + ' no puede actuar';
    if ((plan.kind === 'combined' || plan.allyId === id) && !heroes[id].attacks?.length) return 'Falta un ataque en la ficha';
  }
  if (plan.kind === 'combined' && !entries.some(e => e.id === plan.targetId && isEncounterEnemy(e) && e.hp > 0)) return 'Objetivo fuera de combate';
  return '';
}

export function teamStep(session, heroId) {
  const plan = session.teamPlan;
  if (!plan || closed(plan) || !participants(plan).includes(heroId) || plan.done[heroId]) return null;
  if (plan.kind === 'combined') return { kind: 'attack', targetId: plan.targetId, text: 'Ataque combinado · ' + plan.targetName };
  if (heroId === plan.leaderId) return { kind: 'help', allyId: plan.allyId, text: 'Ayudar a ' + plan.allyName };
  if (plan.done[plan.leaderId]) return { kind: 'attack', advantage: plan.id, text: 'Ayuda de ' + plan.leaderName + ' · ventaja en este ataque' };
  return null;
}

export function advanceTeam(session, proposal, defeated = false) {
  const step = teamStep(session, proposal.hero);
  if (!step || step.kind !== proposal.kind || (step.allyId && step.allyId !== proposal.ally) ||
      (step.targetId && step.targetId !== (proposal.target?.id ?? proposal.target)) ||
      (step.advantage && step.advantage !== proposal.target?.assist)) return session;
  const plan = session.teamPlan;
  const done = { ...plan.done, [proposal.hero]: proposal.id };
  const complete = (defeated && plan.kind === 'combined') || participants(plan).every(id => done[id]);
  return { ...session, teamPlan: { ...plan, done, status: complete ? 'resuelta' : 'aprobada' } };
}

export function undoTeam(session, operation) {
  const plan = session.teamPlan;
  if (!plan || plan.status === 'cancelada' || !Object.values(plan.done).includes(operation)) return session;
  const done = Object.fromEntries(Object.entries(plan.done).filter(([, id]) => id !== operation));
  return { ...session, teamPlan: { ...plan, done, status: 'aprobada' } };
}

export function reviewTeam(session, plan, approve, entries, heroes) {
  if (!plan || plan.sessionId !== session.id || session.teamReviewed?.[plan.id]) return session;
  const active = session.teamPlan;
  const running = active?.status === 'aprobada';
  if (running && active.id === plan.id && !approve) {
    return { ...session, teamPlan: { ...active, status: 'cancelada' } };
  }
  if (approve && (running || teamProblem(plan, session, entries, heroes))) return session;
  const teamReviewed = { ...session.teamReviewed };
  if (!approve || plan.kind === 'strategy') {
    teamReviewed[plan.id] = approve ? 'resuelta' : 'cancelada';
    return { ...session, teamReviewed };
  }
  if (active) {
    if (active.id === plan.id) return session;
    teamReviewed[active.id] = active.status;
  }
  return { ...session, teamReviewed, teamPlan: { ...plan, status: 'aprobada', done: {} } };
}
