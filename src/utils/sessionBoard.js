import { publicMap } from './tactics';
import { inTurnOrder, isLairAction } from './combatRules';
import { isEncounterEnemy } from './combatNavigation';

const getEnemyHealthStatus = (entry, showHealth) => {
  if (entry.kind === 'hero' || isLairAction(entry) || !showHealth) return null;
  const current = Number(entry.hp);
  const max = Number(entry.maxHp);
  if (!Number.isFinite(current) || !Number.isFinite(max) || max <= 0) return null;

  const pct = Math.max(0, Math.min(100, Math.round((current / max) * 100)));
  if (pct === 0) return 'Caído';
  if (pct < 25) return 'Crítico';
  if (pct < 50) return 'Malherido';
  if (pct < 100) return 'Herido';
  return 'Ileso';
};

export function createLiveTableSnapshot({
  timer,
  turnId,
  terrain,
  mapSignal,
  entries,
  turnOrder,
  activeId,
  round,
  nameOf,
  showInitiative = true,
  showHealth = true,
  showConditions = true,
  showHeroEffects = false,
}) {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  // El listado de la escena conserva a los caídos y sus números públicos.
  const order = turnOrder ?? entries.filter(entry => isLairAction(entry)
    ? inTurnOrder(entry,entries) : entry.kind !== 'npc' || entry.hp == null || entry.hp > 0);
  const activeIndex = order.findIndex((entry) => entry.id === activeId);

  const enemyLabels = new Map();
  let enemyCount = 0;
  entries.forEach((entry) => {
    if (entry.kind === 'hero') return;
    const label = entry.companionOf ? 'Compañero' : (entry.lair || (!entry.side && !isEncounterEnemy(entry))) ? 'Escenario' :
      ({ ally: 'Aliado', neutral: 'Neutral', scenery: 'Escenario', summon: 'Invocación' })[entry.side] || 'Enemigo';
    enemyLabels.set(entry.id, label + ' ' + (++enemyCount));
  });
  const sharedMap = terrain?.shared ? publicMap(entries, terrain, mapSignal) : null;
  const visibleMapIds = new Set(sharedMap?.tokens.map((token) => token.id) || []);
  const publicEnemyName = (entry) => {
    const value = typeof entry.name === 'string' ? entry.name.trim() : '';
    const hasControlCharacters = [...value].some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    });
    if (!isEncounterEnemy(entry) || !visibleMapIds.has(entry.id) || !value || hasControlCharacters) {
      return enemyLabels.get(entry.id);
    }
    return value.slice(0, 80);
  };
  // El golpe se guarda con el id del atacante. Los enemigos se muestran con
  // su etiqueta pública para no revelar el nombre real.
  const lastHitFor = (entry) => {
    if (entry.kind !== 'hero' || !entry.lastHit) return null;
    const amount = Number(entry.lastHit.amount);
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const byId = typeof entry.lastHit.byId === 'string' ? entry.lastHit.byId : null;
    const attacker = byId ? entries.find((candidate) => candidate.id === byId) : null;
    const by = attacker
      ? attacker.kind === 'hero' ? nameOf(attacker) : enemyLabels.get(attacker.id) || 'un enemigo'
      : 'la mesa';
    return {
      amount,
      by,
      round: Math.max(1, Number(entry.lastHit.round) || 1),
    };
  };
  const publicEntry = (entry) => ({
    id: entry.id,
    kind: entry.kind === 'hero' ? 'hero' : 'enemy',
    ...(isLairAction(entry) || entry.side === 'scenery' ? { scenery:true } : {}),
    ...(entry.kind === 'npc' && !isEncounterEnemy(entry) ? { protectedTarget: true } : {}),
    characterId: entry.kind === 'hero' ? entry.charId : null,
    ...(entry.kind === 'hero' ? {
      actionUsed: !!entry.actionUsed, movementUsed: !!entry.movementUsed,
      ...(entry.attacksUsed > 0 ? { attacksUsed:entry.attacksUsed } : {}),
      ...(entry.lastGreatWeaponMasterTurn === turnId && turnId ? {lastGreatWeaponMasterTurn:turnId} : {}),
      ...(entry.lastChargerTurn === turnId && turnId ? {lastChargerTurn:turnId} : {}),
      ...(visibleMapIds.has(entry.id) && entry.lastMoveRoute?.length &&
          entry.lastMoveRoute.every(cell => !sharedMap.fog?.includes(cell))
        ? {lastMoveRoute:entry.lastMoveRoute} : {}),
      ...(entry.movedMeters ? { movedMeters: entry.movedMeters } : {}),
      ...(entry.shieldActive ? { shieldActive: true } : {}),
      ...(entry.effects?.some(e=>/^furia$/i.test(e?.name) && !e.damage) ? {rage:true} : {}),
      ...(entry.sneakUsed ? { sneakUsed: true } : {}),
      ...(entry.weaponBonuses ? { weaponBonuses: entry.weaponBonuses } : {}),
      ...(entry.effects?.some(e => e?.damage) ? { damageEffects: entry.effects.filter(e => e?.damage).map(e => e.damage) } : {}),
      reactionUsed: !!entry.reactionUsed, bonusActionUsed: !!entry.bonusActionUsed,
    } : {}),
    name: entry.kind === 'hero' ? nameOf(entry) : publicEnemyName(entry),
    initiative: showInitiative ? Number(entry.init) || 0 : null,
    active: activeIndex >= 0 && entry.id === activeId,
    effects: entry.kind === 'hero' && showHeroEffects && Array.isArray(entry.effects)
      ? entry.effects
        .filter((effect) => effect && typeof effect.name === 'string')
        .map((effect) => ({
          id: effect.id,
          name: effect.name,
          remainingTurns: Number.isFinite(Number(effect.remainingTurns))
            ? Number(effect.remainingTurns)
            : null,
        }))
      : [],
    healthStatus: getEnemyHealthStatus(entry, showHealth),
    lastHit: lastHitFor(entry),
  });
  const combatants = entries.map(publicEntry);
  const turns = activeIndex < 0
    ? []
    : Array.from({ length: Math.min(order.length, 3) }, (_, offset) =>
      publicEntry(order[(activeIndex + offset) % order.length]),
    );
  const active = turns[0] || null;

  return {
    ...(sharedMap ? { map: sharedMap } : {}),
    ...(terrain?.shared && terrain.enabled ? { moveByCell:true } : {}),
    ...(timer?.id ? { timer } : {}),
    round: Math.max(1, Number(round) || 1),
    activeCharacterId: active?.characterId || null,
    turnId: turnId || '',
    activeName: active?.name || null,
    activeKind: active?.kind || null,
    turns,
    combatants,
    showInitiative,
    showHealth,
    showConditions,
    showHeroEffects,
    updatedAt: new Date().toISOString(),
  };
}

export function revealPendingClue(session, playerBoard, clueIndex) {
  const privateClues = Array.isArray(session?.clues) ? session.clues : [];
  const clue = privateClues[clueIndex];
  if (typeof clue !== 'string' || !clue.trim()) return null;

  const publicClues = Array.isArray(playerBoard?.clues) ? playerBoard.clues : [];
  return {
    session: {
      ...session,
      clues: privateClues.filter((_, index) => index !== clueIndex),
    },
    playerBoard: {
      ...playerBoard,
      clues: publicClues.includes(clue) ? publicClues : [...publicClues, clue],
    },
  };
}

export function normalizePlayerPoll(poll) {
  if (!poll || typeof poll !== 'object') return null;
  const question = typeof poll.question === 'string' ? poll.question.trim() : '';
  const options = Array.isArray(poll.options)
    ? poll.options
      .filter((option) => option && typeof option.id === 'string' && typeof option.label === 'string')
      .map((option) => ({ id: option.id, label: option.label.trim() }))
      .filter((option) => option.label)
    : [];
  if (!question || options.length < 2) return null;

  const allowedOptions = new Set(options.map((option) => option.id));
  const votes = Object.fromEntries(
    Object.entries(poll.votes || {}).filter(
      ([characterId, optionId]) =>
        characterId && typeof optionId === 'string' && allowedOptions.has(optionId),
    ),
  );

  return { ...poll, question, options, votes };
}

export function recordPlayerVote(poll, characterId, optionId) {
  const normalized = normalizePlayerPoll(poll);
  if (!normalized || !characterId || !normalized.options.some((option) => option.id === optionId)) {
    return normalized;
  }
  return {
    ...normalized,
    votes: { ...normalized.votes, [characterId]: optionId },
  };
}

export function countPlayerPollVotes(poll) {
  const normalized = normalizePlayerPoll(poll);
  if (!normalized) return {};
  return normalized.options.reduce((counts, option) => ({
    ...counts,
    [option.id]: Object.values(normalized.votes).filter((vote) => vote === option.id).length,
  }), {});
}
