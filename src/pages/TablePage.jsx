import { ConditionChange, LifeFill } from '../components/GameArt';
import { playSound } from '../utils/gameSound';
import { isReaction, propose, turnId } from '../utils/combatSession';
import PlayGuide from '../components/PlayGuide';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import { CampaignSyncBadge } from '../components/CampaignSharingStatus';
import RarityBadge from '../components/RarityBadge';
import AppSelect from '../components/AppSelect';
import EmptyState from '../components/EmptyState';
import BeginnerTip from '../components/BeginnerTip';
import { dedupePublishedRecaps, resolvePlayerTableStatus } from '../utils/tableStatus';
import { useReturn, useVisitState } from '../utils/navigation';
import { PlayerCombat } from '../components/CombatLink';
import { combatDeviceId } from '../utils/combatDevice';
import Camp from '../components/Camp';
import { SharedMap } from '../components/TacticalBoard';
import { visibleOnMap } from '../utils/tactics';
import { canAct, remainingMovement } from '../utils/turnOptions';
import CampaignStats from '../components/CampaignStats';
import CooperativeActions from '../components/CooperativeActions';
import DeedsHistory from '../components/DeedsHistory';
import PersonalJournalPanel from '../components/PersonalJournalPanel';
import { buildJournalKnownReferences, filterJournalEntries, matchJournalEntryReferences } from '../utils/personalJournal';
import { ResultsHistory, RewardNotice } from './combat/EncounterResults';
import { CharacterRequests } from '../components/CampaignAccess';
import { useGame } from '../context/GameContext';
import { markTableVisited } from '../utils/setupProgress';
import {
  hpBarClass,
  hpPct,
  hpTextClass,
  effectiveCurrentHp,
  effectiveMaxHp,
  effectiveRollMode,
} from '../utils/character';
import {
  countPlayerPollVotes,
  normalizePlayerPoll,
  recordPlayerVote,
} from '../utils/sessionBoard';
import {
  appendCampaignActivity,
  toggleCharacterQuestProgress,
  toggleLootInterest,
} from '../utils/campaignInteractions';
import {
  TABLE_CALL_OPTIONS,
  clearTableCall,
  normalizeTableCalls,
  setTableCall,
  tableCallLabel,
} from '../utils/tableCalls';
import { formatLastSyncedAt, getSyncStatusLabel } from '../utils/syncStatus';

const CONDITION_LIMIT = 3;

// Qué le toca hacer a un héroe ahora, sea o no su turno.
// «No puede actuar» sale de las mismas reglas que usa el combate.
const heroNextStep = ({ hero, hp, isTurn, concentrating }) => {
  if (hero?.dead || hero?.deathSaves?.dead) return 'Muerto. Necesita resurrección';
  if (hp <= 0) {
    return hero?.deathSaves?.stable ? 'Estable a 0 PG' : 'Salvación contra muerte · CD 10';
  }
  if (effectiveRollMode(hero, 'attack').cannotAct) return 'Sin acción este turno';
  if (isTurn) return 'Es tu turno';
  if (concentrating || (hero?.conditions || []).includes('Concentración')) {
    return 'Si recibe daño, salvación de Constitución. La CD es 10 o la mitad del daño, lo que sea mayor.';
  }
  if ((hero?.conditions || []).includes('Derribado')) return 'Levantarse cuesta la mitad del movimiento';
  if ((hero?.conditions || []).includes('Cegado')) return 'Ataca con desventaja';
  return 'En espera';
};
const DEFAULT_ALERT_SETTINGS = { turnAlerts: true, haptics: false };

const readLocalJson = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback;
  } catch {
    return fallback;
  }
};
const PUBLIC_ENEMY_HEALTH_STATUSES = new Set(['Caído', 'Crítico', 'Malherido', 'Herido', 'Ileso']);

const normalizeLiveCombatant = (turn, index, liveTable) => {
  const kind = turn.kind === 'hero' ? 'hero' : 'enemy';
  const initiative = liveTable.showInitiative === false || turn.initiative === null
    ? null
    : Number.isFinite(Number(turn.initiative)) ? Number(turn.initiative) : null;
  const suppliedEnemyName = typeof turn.name === 'string' ? turn.name.trim() : '';
  const hasControlCharacters = [...suppliedEnemyName].some((character) => {
    const code = character.charCodeAt(0);
    return code < 32 || code === 127;
  });
  const enemyName = suppliedEnemyName && suppliedEnemyName.length <= 80 && !hasControlCharacters
    ? suppliedEnemyName
    : `Enemigo ${index + 1}`;

  return {
    id: turn.id,
    kind,
    characterId: kind === 'hero' && typeof turn.characterId === 'string' ? turn.characterId : null,
    name: kind === 'hero' && typeof turn.name === 'string' ? turn.name : enemyName,
    initiative,
    active: Boolean(turn.active),
    protectedTarget: Boolean(turn.protectedTarget),
    healthStatus: liveTable.showHealth !== false && PUBLIC_ENEMY_HEALTH_STATUSES.has(turn.healthStatus)
      ? turn.healthStatus
      : null,
    effects: kind === 'hero' && liveTable.showHeroEffects !== false && Array.isArray(turn.effects)
      ? turn.effects.filter((effect) => effect && typeof effect.name === 'string')
      : [],
    lastHit: kind === 'hero' && turn.lastHit && Number.isFinite(Number(turn.lastHit.amount))
      ? {
          amount: Number(turn.lastHit.amount),
          by: typeof turn.lastHit.by === 'string' && turn.lastHit.by ? turn.lastHit.by : 'la mesa',
          round: Number.isFinite(Number(turn.lastHit.round)) ? Number(turn.lastHit.round) : 0,
        }
      : null,
  };
};

export default function TablePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { state: transfer } = useLocation();
  const previewMode = searchParams.get('preview') === 'dm';
  const goBack = useReturn(previewMode ? '/dm' : '/');
  const projectorMode = searchParams.get('projector') === '1';
  const {
    characters,
    activeCampaign,
    tableSelection,
    combatUserId,
    dashboardRole,
    campaignState,
    updateCampaignState,
    isCloudSync,
    syncStatus,
    onlineCount,
    lastSyncedAt,
    isCampaignLoading,
    partyCheck,
    rollHistory,
    clearRollHistory,
    toast,
    beginnerMode,
  } = useGame();
  const campaignId = activeCampaign?.id || 'baldur';
  const alertStorageKey = `dd5e-table-alerts-${campaignId}`;
  const [alertPreferences, setAlertPreferences] = useState(() => ({
    key: alertStorageKey,
    value: readLocalJson(alertStorageKey, DEFAULT_ALERT_SETTINGS),
  }));
  const alertSettings = alertPreferences.key === alertStorageKey
    ? alertPreferences.value
    : readLocalJson(alertStorageKey, DEFAULT_ALERT_SETTINGS);
  const lastActiveTurnId = useRef(undefined);
  const journalInputRef = useRef(null);
  const moveButton = useRef(null);
  const [localDevice] = useState(combatDeviceId);
  const sharedNotesRef = useRef(null);
  const [journalDraft, setJournalDraft] = useState('');
  const [journalTag, setJournalTag] = useState('Pista');
  const [sharedJournalQuery, setSharedJournalQuery] = useState('');
  const [playerArea, setPlayerAreaState] = useVisitState(
    'tableArea',
    () => searchParams.get('area') === 'cronica' ? 'cronica' : 'mesa',
    true,
  );
  const setPlayerArea = (area) => {
    setPlayerAreaState(area);
    const next = new URLSearchParams(searchParams);
    if (area === 'cronica') next.set('area', 'cronica');
    else next.delete('area');
    setSearchParams(next, { replace: true });
  };
  const {
    presentCharacters, playing: selectedCharacter, selectCharacter,
    status: assignmentStatus, retry, error: assignmentError, needsAssignment,
  } = tableSelection;
  const recap = campaignState.playerInfo?.playerRecap || {};
  const board = campaignState.playerInfo?.playerBoard || {};
  const liveTable = campaignState.liveTable;
  const liveTurnEntries = Array.isArray(liveTable?.turns)
    ? liveTable.turns.filter((turn) => turn && typeof turn.id === 'string')
    : [];
  const liveTurns = liveTurnEntries.map((turn, index) => normalizeLiveCombatant(turn, index, liveTable));
  const liveCombatantEntries = Array.isArray(liveTable?.combatants)
    ? liveTable.combatants.filter((entry) => entry && typeof entry.id === 'string')
    : liveTurnEntries;
  const participants = liveCombatantEntries.map((entry, index) =>
    normalizeLiveCombatant(entry, index, liveTable),
  );
  const liveCombatants = participants.filter(c => c.kind === 'hero' || visibleOnMap(liveTable.map, c.id));
  const myEntry = selectedCharacter && liveCombatantEntries.find(c =>
    c.kind === 'hero' && c.characterId === selectedCharacter.id);
  const activeLiveTurn = liveTurns.find((turn) => turn.active) || liveTurns[0];
  const turnKey = activeLiveTurn?.id ? turnId(liveTable) : null;
  const activeName = activeLiveTurn?.kind === 'enemy' ? 'Enemigo' : activeLiveTurn?.name || 'Héroe';
  const rawCombatTargets = campaignState.combatTargets;
  const combatTargets = rawCombatTargets && typeof rawCombatTargets === 'object' && !Array.isArray(rawCombatTargets)
    ? rawCombatTargets
    : {};
  const selectedTargetId = selectedCharacter && typeof combatTargets[selectedCharacter.id] === 'string'
    ? combatTargets[selectedCharacter.id]
    : '';
  const selectedCombatTarget = liveCombatants.find(
    (combatant) => combatant.kind === 'enemy' && !combatant.protectedTarget && combatant.healthStatus !== 'Caído' && combatant.id === selectedTargetId,
  ) || null;
  const poll = normalizePlayerPoll(campaignState.playerPoll);
  const pollCounts = countPlayerPollVotes(poll);
  const rawPartyLoot = campaignState.sharedPartyLoot;
  const partyLoot = rawPartyLoot && typeof rawPartyLoot === 'object' && !Array.isArray(rawPartyLoot)
    ? {
      po: 0,
      pp: 0,
      pc: 0,
      ...rawPartyLoot,
      items: Array.isArray(rawPartyLoot.items)
        ? rawPartyLoot.items.filter((item) => typeof item === 'string')
        : [],
    }
    : { po: 0, pp: 0, pc: 0, items: [] };
  const journal = Array.isArray(campaignState.sharedJournal)
    ? campaignState.sharedJournal.filter((entry) => entry && typeof entry.text === 'string')
    : [];
  const knownReferences = useMemo(
    () => buildJournalKnownReferences(campaignState),
    [campaignState],
  );
  const filteredSharedJournal = filterJournalEntries(journal, { query: sharedJournalQuery });
  const sharedNotes = typeof campaignState.sharedNotes === 'string' ? campaignState.sharedNotes : '';
  const showHealth = liveTable?.showHealth !== false;
  const showConditions = liveTable?.showConditions !== false;
  const playerInfo = campaignState.playerInfo || {};
  const playerQuests = Array.isArray(playerInfo.playerQuests) ? playerInfo.playerQuests : [];
  const playerNpcs = Array.isArray(playerInfo.playerNpcs) ? playerInfo.playerNpcs : [];
  const publishedRecaps = Array.isArray(playerInfo.publishedRecaps) ? playerInfo.publishedRecaps : [];
  const campaignDecisions = Array.isArray(playerInfo.campaignDecisions) ? playerInfo.campaignDecisions : [];
  const worldConsequences = Array.isArray(playerInfo.worldConsequences) ? playerInfo.worldConsequences : [];
  const lootOffers = Array.isArray(campaignState.lootOffers) ? campaignState.lootOffers : [];
  const sessionReadiness = campaignState.sessionReadiness || {};
  const selectedReadiness = selectedCharacter ? sessionReadiness[selectedCharacter.id] || {} : {};
  const syncLabel = !isCloudSync || !activeCampaign?.isRemote
    ? 'Solo este dispositivo'
    : getSyncStatusLabel(syncStatus, onlineCount, lastSyncedAt);
  const lastSyncedLabel = formatLastSyncedAt(lastSyncedAt);
  const syncTitle = lastSyncedLabel
    ? `Última sincronización: ${lastSyncedLabel} · ${onlineCount} en línea`
    : 'Esta campaña todavía no se ha sincronizado';
  const recentActivity = Array.isArray(campaignState.campaignActivity)
    ? campaignState.campaignActivity.slice(0, 5)
    : [];
  const activeCharacterTurn = Boolean(selectedCharacter &&
    activeLiveTurn?.kind === 'hero' && activeLiveTurn.characterId === selectedCharacter.id);
  const tableCalls = normalizeTableCalls(campaignState.tableCalls);
  const myTableCall = selectedCharacter ? tableCalls[selectedCharacter.id] || null : null;

  useEffect(() => {
    if (!previewMode && !projectorMode) markTableVisited();
  }, [previewMode, projectorMode]);

  useEffect(() => {
    if (alertPreferences.key !== alertStorageKey) return;
    try {
      localStorage.setItem(alertStorageKey, JSON.stringify(alertSettings));
    } catch (error) {
      console.error('No se pudieron guardar las preferencias de avisos.', error);
    }
  }, [alertPreferences.key, alertSettings, alertStorageKey]);

  useEffect(() => {
    if (previewMode || projectorMode || lastActiveTurnId.current === undefined) {
      lastActiveTurnId.current = turnKey;
      return;
    }
    if (lastActiveTurnId.current !== turnKey && activeCharacterTurn && alertSettings.turnAlerts) {
      playSound('turn');
      toast(`Es tu turno, ${selectedCharacter?.name || 'aventurero'}.`, 'gold');
      if (alertSettings.haptics && typeof navigator.vibrate === 'function') navigator.vibrate(35);
    }
    lastActiveTurnId.current = turnKey;
  }, [
    activeCharacterTurn, previewMode, projectorMode,
    turnKey,
    alertSettings.haptics,
    alertSettings.turnAlerts,
    selectedCharacter?.name,
    toast,
  ]);

  useEffect(() => {
    if (previewMode || projectorMode || (isCloudSync && syncStatus === 'syncing')) return;
    const legacy = {};
    if (campaignState.sharedPartyLoot === undefined) {
      legacy.sharedPartyLoot = readLocalJson(`dd5e-party-loot-${campaignId}`, { po: 0, pp: 0, pc: 0, items: [] });
    }
    if (campaignState.sharedJournal === undefined) {
      const entries = readLocalJson(`dd5e-journal-${campaignId}`, []);
      legacy.sharedJournal = Array.isArray(entries) ? entries : [];
    }
    if (campaignState.sharedNotes === undefined) {
      try {
        legacy.sharedNotes = localStorage.getItem(`dd5e-campaign-notes-v1-${campaignId}`) ||
          (campaignId === 'baldur' ? localStorage.getItem('dd5e-campaign-notes-v1') : '') ||
          '';
      } catch {
        legacy.sharedNotes = '';
      }
    }
    if (Object.keys(legacy).length) updateCampaignState(legacy);
  }, [
    campaignId, previewMode, projectorMode,
    campaignState.sharedJournal,
    campaignState.sharedNotes,
    campaignState.sharedPartyLoot,
    isCloudSync,
    syncStatus,
    updateCampaignState,
  ]);

  const targetAllowed = activeCampaign?.role !== 'member' || !campaignState.combatSession ||
    campaignState.combatSession.mode === 'manual' ||
    (combatUserId && campaignState.combatSession.claims?.[selectedCharacter?.id] === combatUserId);
  const canTarget = Boolean(!previewMode && !projectorMode && selectedCharacter && targetAllowed);
  const toggleCombatTarget = (enemyId) => {
    if (!canTarget || !liveCombatants.some(c => c.id === enemyId && c.kind === 'enemy' &&
      !c.protectedTarget && c.healthStatus !== 'Caído')) return;
    updateCampaignState((current) => {
      if (!visibleOnMap(current.liveTable?.map, enemyId)) return {};
      const currentTargets = current.combatTargets;
      const nextTargets = currentTargets && typeof currentTargets === 'object' && !Array.isArray(currentTargets)
        ? { ...currentTargets }
        : {};
      if (nextTargets[selectedCharacter.id] === enemyId) delete nextTargets[selectedCharacter.id];
      else nextTargets[selectedCharacter.id] = enemyId;
      return { combatTargets: nextTargets };
    });
  };

  const saveJournalEntry = (event) => {
    event.preventDefault();
    if (previewMode) return;
    const text = journalDraft.trim();
    if (!text) return;
    updateCampaignState((current) => ({
      sharedJournal: [{
        id: crypto.randomUUID(),
        session: recap.sessionTitle || 'Actual',
        tag: journalTag,
        text,
        author: selectedCharacter?.name || 'Grupo',
        createdAt: new Date().toISOString(),
      }, ...(Array.isArray(current.sharedJournal) ? current.sharedJournal : [])],
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter?.name || 'Grupo',
        action: 'añadió una nota al diario compartido',
      }),
    }));
    setJournalDraft('');
  };

  const vote = (optionId) => {
    if (previewMode || !selectedCharacter || !poll) return;
    const previousOptionId = poll.votes[selectedCharacter.id];
    updateCampaignState((current) => ({
      playerPoll: recordPlayerVote(current.playerPoll, selectedCharacter.id, optionId),
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: 'votó en la decisión del grupo',
      }),
    }));
    toast('Voto guardado.', 'gold', {
      label: 'Deshacer',
      onClick: () => updateCampaignState((current) => {
        const currentPoll = normalizePlayerPoll(current.playerPoll);
        if (!currentPoll) return {};
        const votes = { ...currentPoll.votes };
        if (previousOptionId) votes[selectedCharacter.id] = previousOptionId;
        else delete votes[selectedCharacter.id];
        return {
          playerPoll: { ...currentPoll, votes },
          campaignActivity: appendCampaignActivity(current.campaignActivity, {
            actor: selectedCharacter.name,
            action: 'deshizo su voto',
          }),
        };
      }),
    });
  };

  const updateSharedNotes = (notes) =>
    !previewMode && updateCampaignState({ sharedNotes: notes });

  const sendTableCall = (kind) => {
    if (previewMode || !selectedCharacter) return;
    const isSame = myTableCall?.kind === kind;
    const option = TABLE_CALL_OPTIONS.find((item) => item.kind === kind);
    updateCampaignState((current) => ({
      tableCalls: isSame
        ? clearTableCall(current.tableCalls, selectedCharacter.id)
        : setTableCall(current.tableCalls, selectedCharacter.id, kind, selectedCharacter.name),
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: isSame ? 'retiró su aviso al DM' : option?.action || 'envió un aviso al DM',
      }),
    }));
    toast(isSame ? 'Aviso retirado.' : 'Aviso enviado al DM.', 'gold');
  };

  const updateSessionReadiness = (patch) => {
    if (previewMode || !selectedCharacter) return;
    updateCampaignState((current) => ({
      sessionReadiness: {
        ...(current.sessionReadiness || {}),
        [selectedCharacter.id]: {
          ...(current.sessionReadiness?.[selectedCharacter.id] || {}),
          ...patch,
          updatedAt: new Date().toISOString(),
        },
      },
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: 'actualizó su preparación para la sesión',
      }),
    }));
  };

  const reportQuestProgress = (questId) => {
    if (previewMode || !selectedCharacter) return;
    const quest = playerQuests.find((item) => item.id === questId);
    const hadReported = Boolean(quest?.progressByCharacter?.[selectedCharacter.id]);
    updateCampaignState((current) => ({
      playerInfo: {
        ...(current.playerInfo || {}),
        playerQuests: toggleCharacterQuestProgress(
          current.playerInfo?.playerQuests,
          questId,
          selectedCharacter.id,
        ),
      },
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: hadReported ? 'retiró un avance de misión' : 'reportó un avance de misión',
      }),
    }));
    toast(hadReported ? 'Avance retirado.' : 'Avance reportado.', 'gold', {
      label: 'Deshacer',
      onClick: () => updateCampaignState((current) => ({
        playerInfo: {
          ...(current.playerInfo || {}),
          playerQuests: toggleCharacterQuestProgress(
            current.playerInfo?.playerQuests,
            questId,
            selectedCharacter.id,
          ),
        },
      })),
    });
  };

  const toggleInterest = (offerId) => {
    if (previewMode || !selectedCharacter) return;
    const offer = lootOffers.find((item) => item.id === offerId);
    const wasInterested = Boolean(offer?.interestedCharacterIds?.includes(selectedCharacter.id));
    updateCampaignState((current) => ({
      lootOffers: toggleLootInterest(current.lootOffers, offerId, selectedCharacter.id),
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: selectedCharacter.name,
        action: wasInterested ? 'retiró su interés en un objeto' : 'marcó interés en un objeto',
      }),
    }));
    toast(wasInterested ? 'Interés retirado.' : 'Interés guardado.', 'gold', {
      label: 'Deshacer',
      onClick: () => updateCampaignState((current) => ({
        lootOffers: toggleLootInterest(current.lootOffers, offerId, selectedCharacter.id),
      })),
    });
  };

  const objectiveLines = Array.isArray(board.objectives) ? board.objectives : [];
  const clueLines = Array.isArray(board.clues) ? board.clues : [];
  const uniquePublishedRecaps = dedupePublishedRecaps(recap, publishedRecaps);
  const tableStatus = resolvePlayerTableStatus({
    selectedCharacter,
    liveTable,
    activeLiveTurn,
    combatSession: campaignState.combatSession,
    partyCheck,
    board,
    recap,
  });
  const STATUS_TONE_CLASS = {
    danger: 'border-semantic-danger/60 bg-semantic-danger/10 text-semantic-danger',
    gold: 'border-accent-gold/60 bg-accent-gold/10 text-accent-gold',
    magic: 'border-semantic-magic/50 bg-semantic-magic/10 text-semantic-magic',
    hp: 'border-semantic-hp/50 bg-semantic-hp/10 text-semantic-hp',
    warning: 'border-semantic-warning/50 bg-semantic-warning/10 text-semantic-warning',
    muted: 'border-outline/40 bg-surface-1 text-text-secondary',
  };
  const STATUS_BADGE_CLASS = {
    danger: 'bg-semantic-danger/20 text-semantic-danger',
    gold: 'bg-accent-gold/20 text-accent-gold',
    magic: 'bg-semantic-magic/20 text-semantic-magic',
    hp: 'bg-semantic-hp/20 text-semantic-hp',
    warning: 'bg-semantic-warning/20 text-semantic-warning',
    muted: 'bg-surface-2 text-text-secondary',
  };
  const hasSameSceneText = Boolean(
    board.sceneTitle &&
    recap.objective &&
    board.sceneText &&
    recap.objective.trim() === board.sceneText.trim(),
  );
  const publishedScene = board.sceneText && !hasSameSceneText && (
    <section aria-labelledby="published-scene-title" className="rounded-xl border border-accent-gold/40 bg-surface-1 p-md shadow-sm sm:p-lg">
      <div className="flex items-center gap-xs text-label-sm font-semibold uppercase tracking-wide text-accent-gold">
        <Icon name="auto_stories" size={18} />
        Escena compartida
      </div>
      <h2 id="published-scene-title" className="mt-xs epic-heading text-title-md text-text-primary [overflow-wrap:anywhere]">
        {board.sceneTitle || 'Aventura en curso'}
      </h2>
      <p className="mt-sm whitespace-pre-wrap break-words text-body-md leading-relaxed text-text-primary">
        {board.sceneText}
      </p>
    </section>
  );
  const playerAreaVisibility = (area) => (playerArea === area ? 'contents' : 'hidden');
  const showCombatActions = !previewMode && !projectorMode && selectedCharacter && liveTable?.combatants &&
    campaignState.combatSession && campaignState.combatSession.mode !== 'manual';
  const session = campaignState.combatSession;
  const device = activeCampaign?.isRemote ? combatUserId : localDevice;
  const canMove = showCombatActions && liveTable.moveByCell && myEntry && device &&
    liveTable.activeCharacterId === selectedCharacter.id && session.claims[selectedCharacter.id] === device &&
    liveTable.map?.tokens?.some(t=>t.id===myEntry.id) && canAct(selectedCharacter,myEntry) &&
    remainingMovement(selectedCharacter,myEntry)>0 && !Object.values(session.proposals).some(p =>
      !p.status && p.hero===selectedCharacter.id && p.turn===turnKey && !isReaction(p.kind));
  const requestMove = target => {
    const proposal = {id:crypto.randomUUID(),hero:selectedCharacter.id,device,kind:'move',turn:turnKey,target};
    updateCampaignState(current => current.combatSession?.id===session.id && current.liveTable
      ? {combatSession:propose(current.combatSession,current.liveTable,proposal)} : {});
  };
  const pickDestination = () => {
    moveButton.current?.click();
    moveButton.current?.focus({preventScroll:true});
    moveButton.current?.scrollIntoView({block:'center'});
  };
  const intent = transfer?.attack;
  const openAttack = showCombatActions && intent && intent.session === campaignState.combatSession.id &&
    intent.hero === selectedCharacter.id && intent.hero === liveTable.activeCharacterId &&
    intent.turn === liveTable.turnId && intent.round === liveTable.round &&
    selectedCharacter.attacks?.[intent.index]?.name === intent.name;
  useEffect(() => {
    if (!openAttack) return;
    const frame = requestAnimationFrame(() => {
      const section = document.getElementById('acciones');
      section?.focus({ preventScroll: true });
      section?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [openAttack]);

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className={`mx-auto flex ${projectorMode ? 'max-w-[1400px]' : 'max-w-[1200px]'} items-center justify-between gap-sm px-md py-sm sm:px-lg`}>
          <div className="min-w-0">
            <p className="text-label-sm text-text-muted">
              {projectorMode ? 'Proyector de mesa' : 'Mesa compartida'}
            </p>
            <h1 className="fantasy-title epic-heading truncate text-title-lg text-accent-gold">
              {activeCampaign?.name || 'Campaña'}
            </h1>
            {!projectorMode && <CampaignSyncBadge campaign={activeCampaign} isCloudSync={isCloudSync}
              syncStatus={syncStatus} syncLabel={syncLabel} syncTitle={syncTitle} className="mt-xs sm:hidden" />}
          </div>
          <div className="flex shrink-0 items-center gap-xs">
            {!projectorMode && <CampaignSyncBadge campaign={activeCampaign} isCloudSync={isCloudSync}
              syncStatus={syncStatus} syncLabel={syncLabel} syncTitle={syncTitle} className="hidden sm:inline-flex" />}
            {projectorMode ? (
              <button
                type="button"
                onClick={() => navigate('/mesa')}
                className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 px-sm text-label-sm text-text-primary"
              >
                <Icon name="close" size={16} />
                Salir
              </button>
            ) : previewMode ? (
              <button
                type="button"
                onClick={goBack}
                className="inline-flex min-h-11 items-center gap-xs rounded bg-semantic-magic/15 px-sm text-label-sm text-semantic-magic"
              >
                <Icon name="arrow_back" size={16} />
                Volver
              </button>
            ) : (
              <button
                type="button"
                onClick={goBack}
                aria-label="Volver"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 border-subtle text-text-secondary"
              >
                <Icon name="arrow_back" size={18} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className={`mx-auto flex ${projectorMode ? 'max-w-[1400px]' : 'max-w-[1200px]'} flex-col gap-md px-md py-md pb-24 sm:px-lg sm:py-lg`}>
        {projectorMode ? (
          <section className="flex min-h-[calc(100vh-7rem)] flex-col justify-center gap-lg rounded-xl border border-accent-gold/35 bg-surface-1 p-lg text-center sm:p-2xl">
            <div>
              <p className="text-label-sm font-semibold uppercase tracking-[0.2em] text-accent-gold">
                {activeCampaign?.name || 'Campaña'}
              </p>
              <h2 className="mt-sm epic-heading text-3xl text-text-primary sm:text-5xl">
                {board.sceneTitle || 'La aventura continúa'}
              </h2>
              {board.sceneText && (
                <p className="mx-auto mt-md max-w-3xl whitespace-pre-wrap text-body-md text-text-secondary sm:text-title-md">
                  {board.sceneText}
                </p>
              )}
            </div>
            {activeLiveTurn && (
              <div className="mx-auto w-full max-w-[42rem] rounded-lg border border-semantic-magic/35 bg-surface-2 p-md">
                <p className="text-label-sm uppercase tracking-wide text-semantic-magic">
                  Combate · Ronda {liveTable.round}
                </p>
                <p className="mt-xs epic-heading text-title-lg text-text-primary">
                  {activeLiveTurn.name}
                </p>
                <p className="mt-xs text-label-sm text-text-secondary">
                  {liveTurns.slice(0, 3).map((turn) => turn.name).join(' · ')}
                </p>
              </div>
            )}
            {(objectiveLines.length > 0 || clueLines.length > 0) && (
              <div className="mx-auto grid w-full max-w-3xl grid-cols-1 gap-sm text-left sm:grid-cols-2">
                {objectiveLines.slice(0, 2).map((objective, index) => (
                  <p key={`objective-${index}`} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">
                    <span className="block text-label-sm text-accent-gold">Objetivo</span>
                    {objective}
                  </p>
                ))}
                {clueLines.slice(0, 2).map((clue, index) => (
                  <p key={`clue-${index}`} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">
                    <span className="block text-label-sm text-semantic-magic">Pista</span>
                    {clue}
                  </p>
                ))}
              </div>
            )}
          </section>
        ) : (
          <>
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'loading' && (
          <p className="rounded-lg border border-outline/30 bg-surface-1 p-sm text-body-sm text-text-secondary" role="status">
            <Icon name="progress_activity" size={17} className="mr-xs inline motion-safe:animate-spin text-accent-gold" />
            Revisando las fichas que tienes asignadas…
          </p>
        )}
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'error' && (
          <div className="flex flex-col gap-xs rounded-lg border border-semantic-warning/35 bg-semantic-warning/10 p-sm sm:flex-row sm:items-center sm:justify-between" role="alert">
            <p className="text-body-sm text-text-secondary">{assignmentError}</p>
            <button type="button" onClick={retry} className="min-h-11 shrink-0 rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold">
              Reintentar
            </button>
          </div>
        )}
        {needsAssignment && (
          <CharacterRequests key={campaignId} cid={campaignId} />
        )}
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'unavailable' && (
          <p className="rounded-lg border border-semantic-warning/30 bg-semantic-warning/10 p-sm text-label-sm text-text-secondary" role="status">
            Las asignaciones no están disponibles en esta campaña; se conserva el acceso anterior a sus fichas.
          </p>
        )}
        <nav aria-label="Secciones de la mesa" className="grid grid-cols-2 gap-xs rounded-xl border-subtle bg-surface-1 p-xs sm:gap-sm sm:p-sm">
          <button
            type="button"
            onClick={() => setPlayerArea('mesa')}
            aria-pressed={playerArea === 'mesa'}
            className={`flex min-h-12 min-w-0 items-center justify-center gap-xs rounded-md border px-xs py-xs text-center transition-colors sm:min-h-16 sm:justify-start sm:gap-sm sm:p-sm sm:text-left ${
              playerArea === 'mesa'
                ? 'border-accent-gold/55 bg-accent-gold/10 text-accent-gold shadow-sm shadow-accent-gold/10'
                : 'border-transparent bg-surface-2/70 text-text-secondary hover:border-outline/40 hover:text-text-primary'
            }`}
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${playerArea === 'mesa' ? 'bg-accent-gold/15' : 'bg-surface-1'}`}>
              <Icon name="groups" size={18} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-body-sm font-semibold">Partida</span>
              <span className="hidden text-label-sm sm:block">Turnos y misiones</span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => setPlayerArea('cronica')}
            aria-pressed={playerArea === 'cronica'}
            className={`flex min-h-12 min-w-0 items-center justify-center gap-xs rounded-md border px-xs py-xs text-center transition-colors sm:min-h-16 sm:justify-start sm:gap-sm sm:p-sm sm:text-left ${
              playerArea === 'cronica'
                ? 'border-accent-gold/55 bg-accent-gold/10 text-accent-gold shadow-sm shadow-accent-gold/10'
                : 'border-transparent bg-surface-2/70 text-text-secondary hover:border-outline/40 hover:text-text-primary'
            }`}
          >
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${playerArea === 'cronica' ? 'bg-accent-gold/15' : 'bg-surface-1'}`}>
              <Icon name="menu_book" size={18} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-body-sm font-semibold">Crónica</span>
              <span className="hidden text-label-sm sm:block">Diario y recompensas</span>
            </span>
          </button>
        </nav>
        {beginnerMode && !previewMode && (
          <BeginnerTip title={playerArea === 'mesa' ? 'Partida · lo importante ahora' : 'Crónica · recupera el hilo'}>
            {playerArea === 'mesa'
              ? 'Revisa quién está presente y el turno activo. El selector cambia la ficha con la que participas.'
              : 'Aquí encontrarás el historial de encuentros, las notas y las pistas. Vuelve a «Partida» para ver el turno y las misiones.'}
          </BeginnerTip>
        )}
        <div id="mesa-partida" className={playerAreaVisibility('mesa')}>
        {previewMode && (
          <aside className="rounded-lg border border-semantic-magic/40 bg-semantic-magic/10 p-md">
            <p className="flex items-center gap-xs text-label-lg font-semibold text-semantic-magic">
              <Icon name="visibility" size={18} />
              Vista previa de jugador
            </p>
            <p className="mt-xs text-body-sm text-text-secondary">
              Aquí ves lo que has compartido con el grupo. Puedes consultarlo sin participar ni modificarlo.
            </p>
          </aside>
        )}
        {!tableStatus.urgent && publishedScene}
        {!previewMode && !liveTable && selectedCharacter && (
          <RewardNotice key={[campaignId, selectedCharacter.id, campaignState.encounterResults?.[0]?.id].join('/')}
            milestones={campaignState.progression === 'milestones'}
            campaignId={campaignId} results={campaignState.encounterResults} hero={selectedCharacter} />
        )}
        {!presentCharacters.length && !needsAssignment && !['loading', 'error'].includes(assignmentStatus) && (
          <EmptyState
            icon="person_search"
            loading={Boolean(isCampaignLoading && !characters.length)}
            title={isCampaignLoading && !characters.length
              ? 'Cargando la campaña compartida'
              : characters.length
                ? 'No hay personajes presentes'
                : 'Tu mesa todavía no tiene personajes'}
            description={isCampaignLoading && !characters.length
              ? 'Estamos cargando las fichas y la información compartida.'
              : characters.length
                ? 'Pídele al DM que marque la asistencia para que puedas elegir tu ficha.'
                : 'Vuelve al grupo para crear una ficha o espera a que el DM comparta los personajes de la campaña.'}
            actionLabel={previewMode || (isCampaignLoading && !characters.length)
              ? undefined
              : 'Volver al grupo'}
            onAction={previewMode || (isCampaignLoading && !characters.length)
              ? undefined
              : () => navigate('/')}
          />
        )}
        {presentCharacters.length > 0 && !previewMode && (
          <div className="flex flex-col gap-xs rounded-lg border-subtle bg-surface-1 p-md text-label-sm text-text-secondary">
            <span className="font-semibold text-text-primary">Tu personaje en esta mesa</span>
            {selectedCharacter && presentCharacters.length === 1 ? (
              <span className="break-words text-body-sm text-accent-gold">{selectedCharacter.name}</span>
            ) : <AppSelect
              ariaLabel="Tu personaje en esta mesa"
              value={selectedCharacter?.id || ''}
              onChange={selectCharacter}
              placeholder="Elige con quién jugar"
              options={presentCharacters.map(character => ({ value: character.id, label: character.name }))}
            />}
          </div>
        )}

        <section
          id={showCombatActions ? undefined : 'acciones'}
          tabIndex={-1}
          aria-live={tableStatus.urgent ? 'assertive' : 'polite'}
          aria-labelledby="player-situation-title"
          className={`rounded-lg border p-md ${STATUS_TONE_CLASS[tableStatus.tone] || STATUS_TONE_CLASS.muted}`}
        >
          <div className="flex flex-wrap items-start justify-between gap-xs">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-xs">
                <span className={`inline-flex items-center rounded-full px-sm py-0.5 text-label-sm font-semibold ${STATUS_BADGE_CLASS[tableStatus.tone] || STATUS_BADGE_CLASS.muted}`}>
                  {tableStatus.badge}
                </span>
                <span className="text-label-sm text-text-secondary">
                  {tableStatus.inCombat
                    ? `Ronda ${liveTable.round}`
                    : board.sceneText?.trim() ? 'Escena en curso' : 'Exploración'}
                </span>
              </div>
              <h2 id="player-situation-title" className="mt-xs epic-heading text-title-md text-text-primary [overflow-wrap:anywhere]">
                {tableStatus.inCombat ? `Actúa: ${tableStatus.whoActs}` : 'Qué puedes hacer ahora'}
              </h2>
            </div>
            <BeginnerTip compact title="Qué muestra esta tarjeta">
              <p>Resume en un vistazo quién actúa, si el DM espera una acción o tirada tuya y cuál es el objetivo conocido del grupo.</p>
            </BeginnerTip>
          </div>
          <p className="mt-xs text-body-sm text-text-primary">{tableStatus.expected}</p>
          {tableStatus.blockedReason && (
            <p className="mt-xs text-label-sm font-semibold text-semantic-warning">
              Bloqueada: {tableStatus.blockedReason}
            </p>
          )}
          <p className="mt-xs text-label-sm text-text-secondary">
            Siguiente paso: {tableStatus.nextStep}
          </p>
          {tableStatus.knownObjective && (
            <p className="mt-sm rounded bg-surface-2/80 px-sm py-xs text-label-sm text-text-primary">
              <strong className="text-accent-gold">Objetivo conocido:</strong> {tableStatus.knownObjective}
            </p>
          )}
        </section>
        {tableStatus.urgent && publishedScene}

        {liveTable?.map ? (
          <SharedMap key={[campaignId, campaignState.combatSession?.id, selectedCharacter?.id].join(':')}
            table={{ ...liveTable, combatants: participants }}
            onMove={canMove ? requestMove : undefined} moveButton={moveButton}
            movement={myEntry && !previewMode ? remainingMovement(selectedCharacter, myEntry) : null}
            heroId={selectedCharacter?.id} targetId={selectedCombatTarget?.id}
            onTarget={canTarget ? toggleCombatTarget : undefined} />
        ) : liveCombatants.length > 0 && (
          <p className="text-label-sm text-text-secondary">El DM aún no comparte el tablero.</p>
        )}
        {showCombatActions && (
          <section id="acciones" className="scroll-mt-36" tabIndex={-1} aria-label="Acciones de combate">
            <PlayerCombat key={campaignState.combatSession.id + selectedCharacter.id} initialAttack={openAttack ? intent.index : 0}
              pickDestination={canMove ? pickDestination : undefined}
              hero={selectedCharacter} heroes={presentCharacters} target={selectedCombatTarget} changeTarget={toggleCombatTarget}/>
          </section>
        )}
        {!previewMode && !projectorMode && selectedCharacter && <Camp hero={selectedCharacter} heroes={presentCharacters}/>}
        {!projectorMode && !previewMode && <PlayGuide topic="table" hero={selectedCharacter}/>}
        {!projectorMode && (
          <CooperativeActions
            selectedCharacter={selectedCharacter}
            heroes={presentCharacters}
            liveCombatants={liveCombatants}
            readOnly={previewMode}
          />
        )}
        {selectedCharacter && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-sm text-accent-gold">Avisos al DM</h2>
            <p className="mt-xs text-body-sm text-text-secondary">
              {previewMode
                ? 'La vista previa no envía avisos.'
                : 'Toca un aviso para enviarlo. Tócalo otra vez para retirarlo.'}
            </p>
            <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-3">
              {TABLE_CALL_OPTIONS.map((option) => {
                const pressed = myTableCall?.kind === option.kind;
                return (
                  <button
                    key={option.kind}
                    type="button"
                    onClick={() => sendTableCall(option.kind)}
                    aria-pressed={pressed}
                    disabled={previewMode}
                    className={`min-h-11 rounded border px-sm text-label-lg font-semibold disabled:opacity-50 ${
                      pressed
                        ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                        : 'border-outline/30 bg-surface-2 text-text-primary'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {myTableCall && (
              <p className="mt-xs text-label-sm text-semantic-warning">
                Enviado: {tableCallLabel(myTableCall.kind)}.
              </p>
            )}
          </section>
        )}

        {selectedCharacter && !previewMode && (
          <details className="group rounded-lg border-subtle bg-surface-1 px-md">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-text-secondary">
              <span className="flex items-center gap-xs">
                <Icon name="notifications" size={16} className="text-accent-gold" />
                Avisos de turno
              </span>
              <Icon name="expand_more" size={16} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="pb-sm">
              <label className="flex min-h-11 items-center gap-sm text-body-sm text-text-primary">
                <input
                  type="checkbox"
                  checked={Boolean(alertSettings.turnAlerts)}
                  onChange={(event) => setAlertPreferences({
                    key: alertStorageKey,
                    value: { ...alertSettings, turnAlerts: event.target.checked },
                  })}
                />
                Avisarme cuando empiece mi turno
              </label>
              <label className="flex min-h-11 items-center gap-sm text-body-sm text-text-primary">
                <input
                  type="checkbox"
                  checked={Boolean(alertSettings.haptics)}
                  onChange={(event) => setAlertPreferences({
                    key: alertStorageKey,
                    value: { ...alertSettings, haptics: event.target.checked },
                  })}
                />
                Vibrar al avisar (si el dispositivo lo permite)
              </label>
              <p className="text-label-sm text-text-muted">El sonido sigue la preferencia global de audio.</p>
            </div>
          </details>
        )}

        {recentActivity.length > 0 && (
          <section className="rounded-lg border border-outline/30 bg-surface-1 p-md">
            {recentActivity.length > 0 && (
              <details className="group mt-xs">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between text-label-sm text-text-secondary">
                  <span className="flex items-center gap-xs"><Icon name="history" size={17} /> Cambios recientes · {recentActivity.length}</span>
                  <Icon name="expand_more" size={16} className="transition-transform group-open:rotate-180" />
                </summary>
                <ul className="flex flex-col gap-xs pb-xs">
                  {recentActivity.map((entry) => (
                    <li key={entry.id} className="rounded bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                      <strong className="text-text-primary">{entry.actor}</strong> {entry.action}
                      {Number.isFinite(Date.parse(entry.createdAt)) && (
                        <time className="ml-xs text-text-muted" dateTime={entry.createdAt}>
                          {new Date(entry.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                        </time>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}

        {selectedCharacter && (
          <section className="rounded-lg border border-accent-gold/35 bg-surface-1 p-md">
            <div className="flex flex-col gap-xs">
              <h2 className="epic-heading text-title-md text-accent-gold">¿Listo para la sesión?</h2>
              <p className="text-body-sm text-text-secondary">
                Confirma que tu ficha y tus recursos están al día. Si necesitas ayuda, avisa al DM aquí.
              </p>
            </div>
            <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-3">
              {[
                ['sheetReady', 'Ficha revisada'],
                ['resourcesReady', 'Recursos revisados'],
                ['needsHelp', 'Necesito ayuda'],
              ].map(([key, label]) => (
                <label key={key} className="flex min-h-11 items-center gap-sm rounded bg-surface-2 px-sm text-body-sm text-text-primary">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedReadiness[key])}
                    onChange={(event) => updateSessionReadiness({ [key]: event.target.checked })}
                    disabled={previewMode}
                  />
                  {label}
                </label>
              ))}
            </div>
            {previewMode && (
              <p className="mt-xs text-label-sm text-text-muted">La vista previa no permite enviar confirmaciones.</p>
            )}
          </section>
        )}

        {liveCombatants.length > 0 ? (
          <section
            aria-live="polite"
            aria-labelledby="live-table-title"
            className={`rounded-lg border p-md ${
              activeCharacterTurn
                ? 'border-accent-gold bg-accent-gold/10'
                : 'border-semantic-magic/40 bg-surface-1'
            }`}
          >
            <div className="flex items-start justify-between gap-sm">
              <div>
                <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-magic">
                  {activeLiveTurn
                    ? `Combate en curso · Ronda ${liveTable.round}`
                    : `Encuentro preparado · Ronda ${liveTable.round}`}
                </p>
                <h2
                  key={activeCharacterTurn ? turnKey : 'other-turn'}
                  id="live-table-title"
                  className={`mt-xs epic-heading text-title-lg text-text-primary ${activeCharacterTurn ? 'player-turn-arrive' : ''}`}
                >
                  {activeCharacterTurn
                    ? '¡Es tu turno!'
                    : activeLiveTurn?.kind === 'enemy'
                      ? 'Turno del enemigo'
                      : activeLiveTurn
                        ? `Actúa ${activeName}`
                        : 'Enemigos en escena'}
                </h2>
                <p className="mt-xs text-body-sm text-text-secondary">
                  {activeCharacterTurn
                    ? 'Cuenta qué quieres intentar. La ficha de tu personaje está a un toque.'
                    : activeLiveTurn
                      ? `Ahora: ${activeName}`
                      : 'Marca un objetivo y tira tu ataque desde la ficha; el DM verá a quién elegiste.'}
                </p>
              </div>
              <Icon name="swords" size={22} className="text-accent-gold" />
            </div>
            {liveTurns.length > 0 && (
              <div className="mt-md grid grid-cols-1 gap-xs sm:grid-cols-3">
                {liveTurns.map((turn, index) => (
                  <div
                    key={turn.id}
                    className={`rounded p-sm ${
                      index === 0 ? 'bg-accent-gold/15 border border-accent-gold/30' : 'bg-surface-2'
                    }`}
                  >
                    <p className="text-label-sm text-text-muted">
                      {index === 0 ? 'Ahora' : index === 1 ? 'Siguiente' : 'Después'}
                    </p>
                    <p className="truncate text-body-sm font-semibold text-text-primary">{turn.name}</p>
                    {turn.initiative !== null && (
                      <p className="text-label-sm text-text-secondary">Iniciativa {turn.initiative}</p>
                    )}
                    {turn.kind === 'hero' && turn.effects?.length > 0 && (
                      <ul className="mt-xs flex flex-col gap-1">
                        {turn.effects.map((effect) => (
                          <li key={effect.id} className="text-label-sm text-semantic-magic">
                            {effect.name}{Number.isFinite(effect.remainingTurns) ? ` · ${effect.remainingTurns} turnos` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
            <div className="mt-md">
              <div className="flex flex-wrap items-center justify-between gap-xs">
                <h3 className="text-label-lg font-semibold text-text-primary">Todos los combatientes</h3>
                <span className="text-label-sm text-text-muted">{liveCombatants.length} en escena</span>
              </div>
              <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2 lg:grid-cols-3">
                {liveCombatants.map((combatant) => {
                  const isSelectedTarget = selectedCombatTarget?.id === combatant.id;
                  const canSelectTarget = canTarget && combatant.healthStatus !== 'Caído';
                  return (
                    <article
                      key={combatant.id}
                      className={`rounded-lg border p-sm ${
                        combatant.active
                          ? 'border-accent-gold/50 bg-accent-gold/10'
                          : 'border-outline/30 bg-surface-2'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-sm">
                        <div className="min-w-0">
                          <p className="truncate text-body-sm font-semibold text-text-primary">
                            {combatant.name}
                          </p>
                          <p className="text-label-sm text-text-secondary">
                            {combatant.kind === 'enemy' ? 'Enemigo' : 'Aventurero'}
                            {combatant.initiative !== null ? ` · Iniciativa ${combatant.initiative}` : ''}
                          </p>
                        </div>
                        {combatant.active && (
                          <span className="shrink-0 rounded-full bg-accent-gold/20 px-xs py-0.5 text-label-sm text-accent-gold">
                            Actuando
                          </span>
                        )}
                      </div>
                      {combatant.kind === 'enemy' && !combatant.protectedTarget && (
                        <div className="mt-sm flex items-center justify-between gap-xs">
                          {combatant.healthStatus && (
                            <span className="text-label-sm text-text-secondary">
                              {combatant.healthStatus}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleCombatTarget(combatant.id)}
                            disabled={!canSelectTarget}
                            aria-pressed={isSelectedTarget}
                            aria-label={`${isSelectedTarget ? 'Quitar' : 'Elegir'} ${combatant.name} como objetivo`}
                            className={`min-h-11 rounded px-sm text-label-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${
                              isSelectedTarget
                                ? 'bg-accent-gold text-on-accent-gold'
                                : 'bg-surface-1 text-accent-gold'
                            }`}
                          >
                            {combatant.healthStatus === 'Caído'
                              ? 'Fuera de combate'
                              : isSelectedTarget
                                ? 'Objetivo elegido'
                                : 'Elegir objetivo'}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
              <p className="mt-sm text-label-sm text-text-secondary" aria-live="polite">
                {selectedCombatTarget
                  ? `Tu objetivo: ${selectedCombatTarget.name}. El DM verá esta selección.`
                  : selectedCharacter
                    ? 'Elige un enemigo para marcarlo como objetivo.'
                    : 'Selecciona tu personaje para poder marcar un objetivo.'}
              </p>
            </div>
            {activeCharacterTurn && !previewMode && (
              <button
                type="button"
                onClick={() => navigate(`/hoja/${selectedCharacter.id}`)}
                className="mt-md min-h-11 w-full rounded bg-accent-gold px-md text-label-lg font-semibold text-on-accent-gold"
              >
                Abrir mi ficha
              </button>
            )}
          </section>
        ) : (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-text-primary">La aventura sigue fuera de combate</h2>
            <p className="mt-xs text-body-sm text-text-secondary">
              Cuando el DM inicie el combate, aquí aparecerán la ronda y el orden de turnos.
            </p>
          </section>
        )}

        {presentCharacters.length > 0 && (
          <section
            aria-labelledby="hero-aftermath-title"
            className="rounded-lg border border-accent-gold/25 bg-surface-1 p-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <h2 id="hero-aftermath-title" className="epic-heading text-title-md text-accent-gold">
                Lo que me pasó a mí
              </h2>
              <span className="text-label-sm text-text-muted">Estado y último golpe de cada héroe</span>
            </div>
            <ul className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2">
              {presentCharacters.map((hero) => {
                const current = effectiveCurrentHp(hero);
                const max = effectiveMaxHp(hero);
                const conditions = Array.isArray(hero.conditions) ? hero.conditions : [];
                const live = liveCombatants.find((combatant) => combatant.characterId === hero.id);
                const isTurn = Boolean(live?.active);
                const isMe = hero.id === selectedCharacter?.id;
                return (
                  <li
                    key={hero.id}
                    className={`rounded-lg border p-sm ${
                      isTurn ? 'border-accent-gold/50 bg-accent-gold/10' : 'border-outline/30 bg-surface-2'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-sm">
                      <p className="min-w-0 text-body-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                        {hero.name}
                        {isMe && (
                          <span className="ml-xs rounded-full bg-accent-gold/20 px-xs py-0.5 text-label-sm text-accent-gold">
                            Tú
                          </span>
                        )}
                      </p>
                      {isTurn && (
                        <span className="shrink-0 rounded-full bg-accent-gold/20 px-xs py-0.5 text-label-sm text-accent-gold">
                          Actuando
                        </span>
                      )}
                    </div>
                    <p className={`mt-xs text-label-sm font-semibold ${hpTextClass(hero)}`}>
                      {current} / {max} PG
                    </p>
                    {conditions.length > 0 && (
                      <ConditionChange as="p" changeKey={conditions.join('|')} className="mt-xs text-label-sm text-text-secondary">
                        {conditions.join(' · ')}
                      </ConditionChange>
                    )}
                    {live?.lastHit && (
                      <p className="mt-xs text-label-sm text-text-secondary">
                        Último golpe: {live.lastHit.amount} de daño de {live.lastHit.by}
                        {live.lastHit.round ? ` · ronda ${live.lastHit.round}` : ''}
                      </p>
                    )}
                    <p className="mt-xs text-label-sm text-semantic-magic">
                      {heroNextStep({
                        hero,
                        hp: current,
                        isTurn,
                        concentrating: Boolean(hero.concentration),
                      })}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {poll && (
          <section className="rounded-lg border border-semantic-magic/40 bg-surface-1 p-md">
            <p className="text-label-sm font-semibold uppercase tracking-wide text-semantic-magic">Decisión del grupo</p>
            <h2 className="mt-xs epic-heading text-title-md text-text-primary">{poll.question}</h2>
            {!selectedCharacter && (
              <p className="mt-sm text-body-sm text-text-secondary">Selecciona un personaje para votar.</p>
            )}
            <div className="mt-sm flex flex-col gap-xs">
              {poll.options.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  disabled={!selectedCharacter || previewMode}
                  onClick={() => vote(option.id)}
                  aria-pressed={poll.votes[selectedCharacter?.id] === option.id}
                  className={`flex min-h-11 items-center justify-between gap-sm rounded border px-sm text-left text-body-sm ${
                    poll.votes[selectedCharacter?.id] === option.id
                      ? 'border-accent-gold bg-accent-gold/10 text-accent-gold'
                      : 'border-outline/30 bg-surface-2 text-text-primary'
                  } disabled:opacity-50`}
                >
                  <span>{option.label}</span>
                  <span className="text-label-sm text-text-muted">{pollCounts[option.id] || 0}</span>
                </button>
              ))}
            </div>
            {selectedCharacter && (
              <p className="mt-xs text-label-sm text-text-muted">
                Puedes cambiar tu voto. Tu elección se guarda como {selectedCharacter.name}.
              </p>
            )}
          </section>
        )}

        </div>
        <div id="mesa-cronica" className={playerAreaVisibility('cronica')}>
        {!previewMode && <>
          <CampaignStats key={campaignId + '/' + selectedCharacter?.id} campaignId={campaignId}
            hero={selectedCharacter} results={campaignState.encounterResults} rolls={rollHistory}
            dm={!previewMode && dashboardRole === 'dm' && activeCampaign?.role !== 'member'} />
          <DeedsHistory deeds={campaignState.deedsByCharacter?.[selectedCharacter?.id] || []} compact />
          <PersonalJournalPanel
            title={selectedCharacter ? `Diario personal · ${selectedCharacter.name}` : 'Diario personal'}
            entries={campaignState.personalJournals?.[selectedCharacter?.id] || []}
            references={knownReferences}
          />
        </>}
        <ResultsHistory results={campaignState.encounterResults} hero={selectedCharacter}
          player={previewMode || dashboardRole !== 'dm' || activeCampaign?.role === 'member'} />
        {!previewMode && rollHistory.length > 0 && (
          <details className="group rounded-lg border-subtle bg-surface-1 p-md">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
              <span className="flex items-center gap-xs">
                <Icon name="casino" size={18} className="text-accent-gold" />
                <span className="epic-heading text-title-md text-text-primary">Historial de tiradas</span>
                <span className="text-label-sm text-text-muted">{rollHistory.length}</span>
              </span>
              <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
            </summary>
            <p className="mt-xs text-label-sm text-text-muted">
              Guardado solo en este dispositivo; muestra las tiradas recibidas durante esta campaña.
            </p>
            <ol className="mt-sm flex max-h-80 flex-col gap-xs overflow-y-auto">
              {rollHistory.slice(0, 12).map((roll) => (
                <li key={roll.id} className="flex items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs">
                  <div className="min-w-0">
                    <p className="truncate text-body-sm text-text-primary">
                      <span className="font-semibold">{roll.player}</span> · {roll.label}
                    </p>
                    <p className="text-label-sm text-text-muted">{roll.detail}</p>
                  </div>
                  <span className="shrink-0 rounded bg-surface-1 px-sm py-xs text-label-lg font-bold text-accent-gold tabular-data">
                    {roll.total}
                  </span>
                </li>
              ))}
            </ol>
            {!previewMode && (
              <button
                type="button"
                onClick={clearRollHistory}
                className="mt-sm min-h-11 rounded px-sm text-label-sm text-text-secondary hover:text-semantic-danger"
              >
                Limpiar historial de este dispositivo
              </button>
            )}
          </details>
        )}

        {recap.summary && (
          <section className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
            <div className="mb-sm flex items-center gap-xs">
              <Icon name="history_edu" size={18} className="text-semantic-magic" />
              <h2 className="epic-heading text-title-md text-semantic-magic">Última sesión</h2>
            </div>
            <p className="whitespace-pre-wrap text-body-sm text-text-primary">{recap.summary}</p>
            {recap.rewards && (
              <p className="mt-sm text-label-sm text-accent-gold">Recompensas: {recap.rewards}</p>
            )}
          </section>
        )}

        {uniquePublishedRecaps.length > 0 && (
          <details className="group rounded-lg border-subtle bg-surface-1 p-md">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
              <span className="flex items-center gap-xs">
                <Icon name="history_edu" size={18} className="text-semantic-magic" />
                <span className="epic-heading text-title-md text-text-primary">Resúmenes anteriores</span>
                <span className="text-label-sm text-text-muted">{uniquePublishedRecaps.length}</span>
              </span>
              <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-sm flex flex-col gap-xs">
              {uniquePublishedRecaps.map((archive) => (
                <article key={archive.id} className="rounded bg-surface-2 p-sm">
                  <h3 className="text-body-sm font-semibold text-text-primary">{archive.sessionTitle || archive.title}</h3>
                  <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{archive.summary}</p>
                  {archive.rewards && <p className="mt-xs text-label-sm text-accent-gold">Recompensas: {archive.rewards}</p>}
                </article>
              ))}
            </div>
          </details>
        )}

        </div>
        <div className={playerAreaVisibility('mesa')}>
        {playerQuests.length > 0 && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Misiones del grupo</h2>
            <div className="mt-sm flex flex-col gap-xs">
              {playerQuests.map((quest) => {
                const assignedToCharacter = !quest.characterIds?.length ||
                  quest.characterIds.includes(selectedCharacter?.id);
                const reportedProgress = Boolean(quest.progressByCharacter?.[selectedCharacter?.id]);
                return (
                  <article key={quest.id} className="flex flex-col gap-xs rounded bg-surface-2 p-sm sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-body-sm font-semibold text-text-primary">{quest.title}</h3>
                      <p className="text-label-sm text-text-secondary">
                        {quest.status}{assignedToCharacter ? ' · Para ti' : ' · Para otro personaje'}
                      </p>
                      {quest.consequenceNotes?.length > 0 && (
                        <p className="text-label-sm text-accent-gold">
                          Actualización: {quest.consequenceNotes.at(-1).text}
                        </p>
                      )}
                    </div>
                    {quest.status === 'Activa' && assignedToCharacter && (
                      <button
                        type="button"
                        onClick={() => reportQuestProgress(quest.id)}
                        disabled={previewMode || !selectedCharacter}
                        aria-pressed={reportedProgress}
                        className={`min-h-11 rounded px-md text-label-sm font-semibold ${
                          reportedProgress ? 'bg-semantic-hp/15 text-semantic-hp' : 'bg-surface-1 text-accent-gold'
                        } disabled:opacity-50`}
                      >
                        {reportedProgress ? 'Avance reportado' : 'Reportar avance'}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        </div>
        <div className={playerAreaVisibility('cronica')}>
        {playerNpcs.length > 0 && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-semantic-magic">Personas conocidas</h2>
            <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2">
              {playerNpcs.map((npc) => (
                <article key={npc.id} className="flex items-start gap-sm rounded bg-surface-2 p-sm">
                  {npc.portrait && (
                    <img
                      src={npc.portrait}
                      alt={`Retrato de ${npc.name}`}
                      className="h-20 w-16 shrink-0 rounded object-cover"
                    />
                  )}
                  <div className="min-w-0">
                    <h3 className="text-body-sm font-semibold text-text-primary">{npc.name}</h3>
                    {npc.description && <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{npc.description}</p>}
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {(campaignDecisions.length > 0 || worldConsequences.length > 0) && (
          <section className="grid grid-cols-1 gap-md sm:grid-cols-2">
            {campaignDecisions.length > 0 && (
              <div className="rounded-lg border-subtle bg-surface-1 p-md">
                <h2 className="text-label-lg font-semibold text-semantic-magic">Decisiones del grupo</h2>
                <ul className="mt-sm flex flex-col gap-xs">
                  {campaignDecisions.slice(0, 5).map((decision) => (
                    <li key={decision.id} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">{decision.text}</li>
                  ))}
                </ul>
              </div>
            )}
            {worldConsequences.length > 0 && (
              <div className="rounded-lg border-subtle bg-surface-1 p-md">
                <h2 className="text-label-lg font-semibold text-accent-gold">Cambios en el mundo</h2>
                <ul className="mt-sm flex flex-col gap-xs">
                  {worldConsequences.slice(0, 5).map((consequence) => (
                    <li key={consequence.id} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">{consequence.text}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        </div>
        <div className={playerAreaVisibility('mesa')}>
        {lootOffers.some((offer) => offer.status !== 'assigned') && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Botín disponible</h2>
            <p className="mt-xs text-body-sm text-text-secondary">Marca qué objetos te interesan para que el DM pueda repartirlos.</p>
            <div className="mt-sm flex flex-col gap-xs">
              {lootOffers.filter((offer) => offer.status !== 'assigned').map((offer) => {
                const interested = Boolean(selectedCharacter && offer.interestedCharacterIds?.includes(selectedCharacter.id));
                return (
                  <button
                    key={offer.id}
                    type="button"
                    onClick={() => toggleInterest(offer.id)}
                    disabled={previewMode || !selectedCharacter}
                    aria-pressed={interested}
                    className={`flex min-h-11 items-center justify-between gap-sm rounded px-sm text-left text-body-sm ${
                      interested ? 'bg-accent-gold/15 text-accent-gold' : 'bg-surface-2 text-text-primary'
                    } disabled:opacity-50`}
                  >
                    <span className="flex min-w-0 flex-wrap items-center gap-xs">
                      <span>{offer.name}</span>
                      <RarityBadge item={offer.name} compact />
                    </span>
                    <span className="text-label-sm">{interested ? 'Me interesa' : `${offer.interestedCharacterIds?.length || 0} interesados`}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {(recap.nextLead || recap.knownNames) && (
          <section className="grid grid-cols-1 gap-xs sm:grid-cols-2" aria-label="Pistas y referencias">
            {[
              ['Siguiente pista', recap.nextLead],
              ['Personas y lugares', recap.knownNames],
            ].filter(([, value]) => value).map(([label, value]) => (
              <article key={label} className="rounded-lg border-subtle bg-surface-1 p-md">
                <h2 className="text-label-lg font-semibold text-accent-gold">{label}</h2>
                <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">{value}</p>
              </article>
            ))}
          </section>
        )}

        {(objectiveLines.length > 0 || clueLines.length > 0) && (
          <section className="rounded-lg border-subtle bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Misiones y pistas del grupo</h2>
            <div className="mt-sm grid grid-cols-1 gap-md sm:grid-cols-2">
              {objectiveLines.length > 0 && (
                <div>
                  <h3 className="text-label-lg font-semibold text-text-primary">Objetivos</h3>
                  <ul className="mt-xs flex flex-col gap-xs">
                    {objectiveLines.map((item, index) => (
                      <li key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {clueLines.length > 0 && (
                <div>
                  <h3 className="text-label-lg font-semibold text-text-primary">Pistas conocidas</h3>
                  <ul className="mt-xs flex flex-col gap-xs">
                    {clueLines.map((item, index) => (
                      <li key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </section>
        )}

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="favorite" size={18} className="text-semantic-hp" />
              <span className="epic-heading text-title-md text-text-primary">Estado del grupo</span>
              <span className="text-label-sm text-text-muted">{presentCharacters.length}</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2">
            {presentCharacters.map((character) => (
              <article key={character.id} className="rounded bg-surface-2 p-sm">
                <div className="flex items-center justify-between gap-sm">
                  <h3 className="truncate text-body-sm font-semibold text-text-primary">{character.name}</h3>
                  {showHealth && (
                    <span className={`shrink-0 text-label-sm font-semibold ${hpTextClass(character)}`}>
                      {effectiveCurrentHp(character)}/{effectiveMaxHp(character)} PG
                    </span>
                  )}
                </div>
                {showHealth && (
                  <div className="mt-xs h-1.5 overflow-hidden rounded-full bg-surface-1">
                    <LifeFill key={character.id} pct={hpPct(character)} tone={hpBarClass(character)} value={effectiveCurrentHp(character)} />
                  </div>
                )}
                {showConditions && Array.isArray(character.conditions) && character.conditions.length > 0 && (
                  <ConditionChange changeKey={character.conditions.join('|')} className="mt-xs flex flex-wrap gap-xs">
                    {character.conditions.slice(0, CONDITION_LIMIT).map((condition) => (
                      <span key={condition} className="rounded-full bg-semantic-warning/15 px-xs py-0.5 text-label-sm text-semantic-warning">
                        {condition}
                      </span>
                    ))}
                    {character.conditions.length > CONDITION_LIMIT && (
                      <span className="text-label-sm text-text-muted">+{character.conditions.length - CONDITION_LIMIT}</span>
                    )}
                  </ConditionChange>
                )}
              </article>
            ))}
            {presentCharacters.length === 0 && (
              <p className="text-body-sm text-text-secondary">
                El DM todavía no ha marcado quién participa hoy. Tu ficha sigue guardada en el grupo.
              </p>
            )}
          </div>
        </details>

        </div>
        <div className={playerAreaVisibility('cronica')}>
        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="savings" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Botín compartido</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-sm flex flex-wrap gap-xs">
            {[
              ['PO', partyLoot.po],
              ['PP', partyLoot.pp],
              ['PC', partyLoot.pc],
            ].map(([label, amount]) => (
              <span key={label} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary">
                {amount || 0} {label}
              </span>
            ))}
            {(partyLoot.items || []).map((item, index) => (
              <span key={`${item}-${index}`} className="rounded bg-surface-2 px-sm py-xs text-body-sm text-text-secondary">{item}</span>
            ))}
          </div>
        </details>

        <details id="diario-grupo" className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex min-w-0 flex-wrap items-center gap-xs">
              <Icon name="menu_book" size={18} className="shrink-0 text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Diario del grupo</span>
              <span className="shrink-0 text-label-sm text-text-muted">{journal.length}</span>
              <span className="shrink-0 rounded-full bg-surface-2 px-xs py-0.5 text-label-sm text-text-secondary">Compartido</span>
            </span>
            <Icon name="expand_more" size={18} className="shrink-0 text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-xs text-label-sm text-text-secondary">
            Visible para todo el grupo. Para consultar solo lo que presenció tu personaje usa «Diario personal» arriba.
          </p>
          {!previewMode && <form onSubmit={saveJournalEntry} className="mt-sm flex flex-col gap-xs">
            <div className="grid grid-cols-1 gap-xs sm:grid-cols-[1fr_auto]">
              <div className="flex flex-col gap-xs text-label-sm text-text-secondary">
                <span>Tipo de nota</span>
                <AppSelect
                  ariaLabel="Tipo de nota del diario compartido"
                  value={journalTag}
                  onChange={setJournalTag}
                  options={['Misión', 'PNJ', 'Lugar', 'Pista']}
                />
              </div>
              {selectedCharacter && (
                <p className="self-end pb-sm text-label-sm text-text-muted">Como {selectedCharacter.name}</p>
              )}
            </div>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Nota para el grupo
              <textarea
                ref={journalInputRef}
                rows={2}
                value={journalDraft}
                onChange={(event) => setJournalDraft(event.target.value)}
                placeholder="Una pista, un nombre o una decisión..."
                className="resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
              />
            </label>
            <button type="submit" disabled={!journalDraft.trim()} className="min-h-11 w-full rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-50">
              Añadir al diario compartido
            </button>
          </form>}
          {previewMode && <p className="mt-sm text-label-sm text-text-muted">El diario está en modo de solo lectura durante la vista previa.</p>}
          {journal.length > 0 && (
            <input
              type="search"
              value={sharedJournalQuery}
              onChange={(event) => setSharedJournalQuery(event.target.value)}
              placeholder="Buscar en el diario del grupo…"
              aria-label="Buscar en el diario del grupo"
              className="mt-sm min-h-11 w-full rounded bg-surface-2 px-sm text-body-sm text-text-primary"
            />
          )}
          <div className="mt-sm flex max-h-80 flex-col gap-xs overflow-y-auto">
            {filteredSharedJournal.slice(0, 30).map((entry) => {
              const matches = matchJournalEntryReferences(entry, knownReferences);
              return (
                <article key={entry.id} className="rounded bg-surface-2 p-sm [overflow-wrap:anywhere]">
                  <p className="text-label-sm text-accent-gold">
                    {entry.author || 'Grupo'} · {entry.session || 'Campaña'} · {entry.tag || 'Nota'}
                  </p>
                  <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-primary">{entry.text}</p>
                  {matches.length > 0 && (
                    <div className="mt-xs flex flex-wrap gap-1">
                      {matches.map((match) => (
                        <span key={`${match.kind}-${match.value}`} className="rounded-full bg-surface-1 px-xs py-0.5 text-label-sm text-accent-gold">
                          {match.label}: {match.value}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
            {journal.length > 0 && filteredSharedJournal.length === 0 && (
              <p className="text-label-sm text-text-muted">No hay entradas que coincidan con tu búsqueda.</p>
            )}
            {journal.length === 0 && (
              <EmptyState
                compact
                icon="menu_book"
                title="El diario del grupo está vacío"
                description={previewMode
                  ? 'El DM todavía no ha publicado entradas.'
                  : 'Añade una primera nota arriba para compartirla con el grupo.'}
                actionLabel={!previewMode ? 'Escribir nota' : undefined}
                onAction={!previewMode ? () => journalInputRef.current?.focus() : undefined}
              />
            )}
          </div>
        </details>

        <details className="group rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-xs">
              <Icon name="edit_note" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-text-primary">Notas compartidas</span>
            </span>
            <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-sm flex flex-col gap-xs text-label-sm text-text-secondary">
            <label htmlFor="shared-campaign-notes">Visibles para todo el grupo</label>
            {!sharedNotes.trim() && (
              <EmptyState
                compact
                icon="edit_note"
                title="Todavía no hay notas compartidas"
                description="Guarda aquí un plan o detalle que todos deban recordar."
                actionLabel={!previewMode ? 'Escribir nota' : undefined}
                onAction={!previewMode ? () => sharedNotesRef.current?.focus() : undefined}
              />
            )}
            <textarea
              ref={sharedNotesRef}
              id="shared-campaign-notes"
              rows={3}
              value={sharedNotes}
              onChange={(event) => updateSharedNotes(event.target.value)}
              disabled={previewMode}
              placeholder="Anota un plan o un detalle que todos deban recordar..."
              className="resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
            />
          </div>
        </details>
        </div>
          </>
        )}
      </main>
    </div>
  );
}
