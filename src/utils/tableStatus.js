import { isReaction, labels, turnId } from './combatSession';
import { remainingAttacks } from './turnOptions';
import { actionProblem } from './combatGuidance';
import { effectiveCurrentHp } from './character';

const normalize = (value) =>
  typeof value === 'string'
    ? value.trim().toLocaleLowerCase('es-ES').replace(/\s+/g, ' ')
    : '';

export function dedupePublishedRecaps(recap, publishedRecaps) {
  const list = Array.isArray(publishedRecaps) ? publishedRecaps : [];
  if (!recap || typeof recap !== 'object') return list;
  const activeTitle = normalize(recap.sessionTitle);
  const activeSummary = normalize(recap.summary);
  if (!activeSummary) return list;

  return list.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const itemSummary = normalize(item.summary);
    const itemTitle = normalize(item.sessionTitle || item.title);
    if (itemSummary === activeSummary && (!activeTitle || !itemTitle || activeTitle === itemTitle)) {
      return false;
    }
    return true;
  });
}

export function resolvePlayerTableStatus({
  selectedCharacter,
  liveTable,
  activeLiveTurn,
  combatSession,
  partyCheck,
  board,
  recap,
}) {
  const objectives = Array.isArray(board?.objectives) ? board.objectives.filter(Boolean) : [];
  const knownObjective =
    (typeof recap?.objective === 'string' && recap.objective.trim()) ||
    objectives[0] ||
    '';
  const hasPublishedScene = typeof board?.sceneText === 'string' && board.sceneText.trim().length > 0;

  if (!selectedCharacter) {
    return {
      state: 'no_character',
      badge: 'Elige personaje',
      tone: 'warning',
      whoActs: activeLiveTurn ? activeLiveTurn.name : board?.sceneTitle || 'Fuera de combate',
      expected: 'Selecciona tu personaje para ver tus solicitudes, objetivos y acciones disponibles.',
      knownObjective,
      blockedReason: 'No hay ningún personaje presente seleccionado.',
      nextStep: 'Usa el selector de personaje o pide al DM que marque tu asistencia.',
      urgent: false,
      inCombat: Boolean(liveTable?.turns?.length),
    };
  }

  const heroId = selectedCharacter.id;
  const inCombat = Boolean(liveTable?.turns?.length);
  const turn = inCombat ? turnId(liveTable) : '';
  const liveEntry = Array.isArray(liveTable?.combatants)
    ? liveTable.combatants.find((entry) => entry?.characterId === heroId)
    : null;
  const isMyTurn = Boolean(inCombat && activeLiveTurn?.kind === 'hero' && activeLiveTurn.characterId === heroId);
  const whoActs = inCombat
    ? isMyTurn
      ? `Tú (${selectedCharacter.name})`
      : activeLiveTurn?.kind === 'enemy'
        ? 'Enemigo'
        : activeLiveTurn?.name || 'Por definir'
    : board?.sceneTitle || 'Exploración y narración';

  const requests = combatSession && typeof combatSession.requests === 'object'
    ? Object.values(combatSession.requests).filter(
      (req) => req && !req.closed && Array.isArray(req.heroes) && req.heroes.includes(heroId) &&
        !req.answers?.[heroId] && (req.kind !== 'reaction' || req.turn === turn),
    )
    : [];
  const pendingReaction = requests.find((req) => req.kind === 'reaction');
  const pendingRoll = requests.find((req) => req.kind !== 'reaction');

  const proposals = combatSession && typeof combatSession.proposals === 'object'
    ? Object.values(combatSession.proposals).filter((prop) => prop && prop.turn === turn)
    : [];
  const pendingOwn = proposals.find((prop) => prop.hero === heroId && !prop.status && !isReaction(prop.kind));
  const pendingOwnReaction = proposals.find((prop) => prop.hero === heroId && !prop.status && isReaction(prop.kind));
  const tradeOffer = proposals.find((prop) => prop.kind === 'trade' && prop.ally === heroId && !prop.status && !prop.accepted);

  const resolvedOwn = proposals
    .filter((prop) => prop.hero === heroId && Boolean(prop.status) && !isReaction(prop.kind))
    .at(-1) || null;

  const groupRequest = partyCheck?.request;
  const groupDue = Boolean(
    groupRequest?.characterIds?.includes(heroId) &&
    !(Array.isArray(partyCheck?.results) && partyCheck.results.some((res) => res.characterId === heroId)),
  );

  if (pendingReaction && !pendingOwnReaction) {
    const blocked = Boolean(liveEntry?.reactionUsed);
    return {
      state: 'reaction_due',
      badge: 'Reacción pendiente',
      tone: 'danger',
      whoActs,
      expected: `Responde a «${pendingReaction.label || 'Reacción'}» o elige «Dejar pasar».`,
      knownObjective,
      blockedReason: blocked ? 'Ya gastaste tu reacción hasta tu próximo turno.' : '',
      nextStep: blocked ? 'Pulsa «Dejar pasar» para no detener el combate.' : 'Revisa la reacción en el panel de combate y envíala.',
      urgent: true,
      inCombat,
    };
  }

  if (pendingRoll || groupDue) {
    const label = pendingRoll?.label || groupRequest?.label || 'Tirada solicitada';
    const dc = pendingRoll?.dc ?? groupRequest?.dc;
    return {
      state: 'roll_request',
      badge: 'Tirada solicitada',
      tone: 'gold',
      whoActs,
      expected: `El DM espera tu tirada: ${label}${dc ? ` (CD ${dc})` : ''}.`,
      knownObjective,
      blockedReason: '',
      nextStep: 'Usa el botón de tirada que aparece justo debajo.',
      urgent: true,
      inCombat,
    };
  }

  if (tradeOffer) {
    return {
      state: 'trade_offer',
      badge: 'Oferta recibida',
      tone: 'magic',
      whoActs,
      expected: `Te ofrecen «${tradeOffer.name || 'un objeto'}». Decide si aceptas o rechazas.`,
      knownObjective,
      blockedReason: '',
      nextStep: 'Acepta o rechaza el intercambio en el panel de combate.',
      urgent: true,
      inCombat,
    };
  }

  if (pendingOwn || pendingOwnReaction) {
    const currentProposal = pendingOwnReaction || pendingOwn;
    const actionLabel = labels[currentProposal.kind] || 'Acción';
    return {
      state: 'proposal_pending',
      badge: 'Acción enviada · pendiente',
      tone: 'magic',
      whoActs,
      expected: `${actionLabel} enviada al DM. Todavía no se ha ejecutado.`,
      knownObjective,
      blockedReason: 'No puedes enviar otra acción principal mientras esta siga pendiente.',
      nextStep: 'Espera a que el DM la apruebe o la rechace.',
      urgent: false,
      inCombat,
    };
  }

  const rejectedStatuses = new Set(['anulada', 'rechazada', 'rechazado']);
  if (resolvedOwn && rejectedStatuses.has(resolvedOwn.status) && isMyTurn) {
    return {
      state: 'proposal_rejected',
      badge: 'Acción rechazada',
      tone: 'danger',
      whoActs,
      expected: `Tu propuesta anterior (${labels[resolvedOwn.kind] || 'Acción'}) fue ${resolvedOwn.status === 'anulada' ? 'anulada por el DM' : 'rechazada'}.${resolvedOwn.reason ? ` Motivo: ${resolvedOwn.reason}` : ''}`,
      knownObjective,
      blockedReason: '',
      nextStep: 'Elige otra acción disponible y vuelve a enviarla; no se gastaron recursos.',
      urgent: true,
      inCombat,
    };
  }

  if (resolvedOwn && (resolvedOwn.status === 'aprobada' || resolvedOwn.status === 'procesada') && isMyTurn && liveEntry?.actionUsed) {
    return {
      state: 'proposal_approved',
      badge: 'Acción aprobada',
      tone: 'hp',
      whoActs,
      expected: `El DM ${resolvedOwn.status === 'procesada' ? 'procesó' : 'aprobó'} ${labels[resolvedOwn.kind] || 'tu acción'}.`,
      knownObjective,
      blockedReason: '',
      nextStep: remainingAttacks(selectedCharacter,liveEntry)
        ? 'Todavía puedes atacar. Elige arma y objetivo.'
        : 'Puedes usar tu movimiento o acción adicional, o finalizar el turno.',
      urgent: false,
      inCombat,
    };
  }

  if (isMyTurn) {
    const blockedReason = liveEntry ? actionProblem(selectedCharacter, liveEntry) : (
      effectiveCurrentHp(selectedCharacter) <= 0
        ? 'Estás a 0 PG. Revisa con el DM si debes tirar una salvación contra muerte.'
        : ''
    );
    return {
      state: 'my_turn',
      badge: blockedReason ? 'Tu turno · bloqueado' : 'Es tu turno',
      tone: blockedReason ? 'warning' : 'gold',
      whoActs,
      expected: blockedReason
        ? 'Tu personaje no puede actuar normalmente en este turno.'
        : 'Elige una acción y envíasela al DM o abre tu ficha para consultar tus opciones.',
      knownObjective,
      blockedReason,
      nextStep: blockedReason
        ? 'Sigue las indicaciones del DM o consulta tu estado en «Lo que me pasó a mí».'
        : 'Usa el panel de combate o marca un objetivo enemigo.',
      urgent: true,
      inCombat,
    };
  }

  if (inCombat) {
    return {
      state: 'waiting_combat',
      badge: 'En espera',
      tone: 'muted',
      whoActs,
      expected: 'Observa el turno actual y prepara lo que harás cuando te toque.',
      knownObjective,
      blockedReason: '',
      nextStep: 'Puedes anotar tu intención o revisar el estado del grupo.',
      urgent: false,
      inCombat,
    };
  }

  return {
    state: 'exploration',
    badge: 'Fuera de combate',
    tone: 'muted',
    whoActs,
    expected: knownObjective
      ? 'Sigue la escena con el grupo y participa cuando el DM te pida una tirada o decisión.'
      : hasPublishedScene
        ? 'Continúa la escena compartida y participa cuando el DM te pida una tirada o decisión.'
        : 'Espera a que el DM publique la siguiente escena, objetivo o votación.',
    knownObjective,
    blockedReason: '',
    nextStep: 'Puedes consultar tus misiones activas o enviar un aviso rápido al DM.',
    urgent: false,
    inCombat: false,
  };
}
