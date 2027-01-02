import PlayGuide from '../components/PlayGuide';
import SubclassActions from '../components/sheet/SubclassActions';
import { actionPlan, advanceFeatures, resolveSubclassAction } from '../utils/subclassActions';
import { attackStillHits, modifierOptionsFor } from '../utils/subclassReactions';
import { attackSound, hasCoinReward, playSound } from '../utils/gameSound';
import { explainCheck } from '../utils/guide';
import Camp from '../components/Camp';
import { settleTokens, closeAttack, visibleOnMap } from '../utils/tactics';
import DmTools from './combat/DmTools';
import { SharedMap } from '../components/TacticalBoard';
import { adjustedDamage, monsterProfile, damageTypes, phaseTransition, initialForm } from '../utils/monsterRules';
import { attackBonus, monsterCheck, selectedWeapon, validMonsterDamage, weaponLabel } from '../utils/monsterOptions';
import { normalizeMonsterLibrary, removeMonsterTemplate, saveMonsterTemplate } from '../utils/monsterLibrary';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { combatSnapshot, reverseCombatOperation } from '../utils/combatIntegrity';
import { areSyncValuesEqual } from '../utils/syncStatus';
import { useLocation, useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import { EncounterResults, Victory } from './combat/EncounterResults';
import { bossTitle, combatPhase, isEncounterEnemy } from '../utils/combatNavigation';
import { recordHpDeeds, removeOperationDeeds } from '../utils/deeds';
import { teamOutcome, finishTeam } from '../utils/cooperativeActions';
import { turnWarning } from '../utils/combatGuidance';
import { AnimatedValue, ConditionChange, LifeFill } from '../components/GameArt';
import { announceCritical } from '../utils/gameArt';
import { applyReward, closeEncounter, emptyLoot, pendingXp, splitRewards, combineRewards, trackParticipation } from '../utils/encounterRewards';
import ArmorShield from '../components/ArmorShield';
import CombatDirector from '../components/CombatDirector';
import AttackHistory, { LastAttack } from './combat/AttackHistory';
import HealthAdjustment from './combat/HealthAdjustment';
import MonsterBuilderDetails from './combat/MonsterBuilderDetails';
import { useTableClock } from '../components/useTableClock';
import { startClock, pauseClock } from '../utils/tableClock';
import { appendAttack, attackRecord } from '../utils/attackRecord';
import { newSession, logEvent, quickAttackCost, reactionOpen, undoCombatRequests, turnId as sharedTurn, reactionCandidates, turnSpells } from '../utils/combatSession';
import { applyAttack, attackDamage, extraDamage, remainingAttacks, sneakDice } from '../utils/turnOptions';
import { hasFeat } from '../utils/featRules';
import AppSelect from '../components/AppSelect';
import { useReturn } from '../utils/navigation';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import BeginnerTip from '../components/BeginnerTip';
import RulesModal from '../components/RulesModal';
import PromptDialog from '../components/PromptDialog';
import ConfirmDialog from '../components/ConfirmDialog';
import { useGame } from '../context/GameContext';
import { ATTRS, SKILLS, SRD_MONSTERS, SPELLS } from '../data/dndData';
import EncounterBalance from '../components/EncounterBalance';
import {
  mod,
  hpPct,
  hpBarClass,
  signed,
  parseAndRollFormula,
  damagePool,
  rollDamageFormula,
  saveTotal,
  skillTotal,
  effectiveRollMode,
  effectiveD20Total,
  exhaustionD20Penalty,
  applyCharacterDamage,
  healCharacter,
  needsDeathSave,
  resolveDeathSave,
  effectiveCurrentHp,
  effectiveMaxHp,
  armorRuleEffects,
  getAttackBonus,
  attackCriticalMinimum,
  initiativeProfile,
  subclassDie,
} from '../utils/character';
import { decrementActorEffects } from '../utils/dmTools';
import { createLiveTableSnapshot } from '../utils/sessionBoard';
import {
  isCombatantTurnEligible,
  inTurnOrder,
  canChangeHp,
  syncHeroEntry,
  validTargets,
  targetsMissingCondition,
  isLairAction,
  isCriticalHit,
  featCover, resolveAttackRoll,
  resolveConcentration,
  matchesConcentration,
  resetEncounterEntries,
} from '../utils/combatRules';
import CombatantPortrait from './combat/CombatantPortrait';
import CombatantStatusPill from './combat/CombatantStatusPill';
import TurnBudget from '../components/TurnBudget';
import CardPanel from './combat/CardPanel';
import {
  CONDITIONS,
  CONDITION_GROUPS,
  CONDITION_ICONS,
  DEFAULT_PLAYER_DISPLAY,
  DEFAULT_SHORTCUTS,
  DISTANCES,
  EMPTY_ENCOUNTER,
  SHORTCUT_OPTIONS,
  STORAGE_KEY,
  hpToneClass,
  loadCombatFavorites,
  loadEncounter,
  loadPlayerDisplay,
  resetTurnActions,
} from './combat/combatData';
import './CombatPage.css';


const SIDES = { enemy: 'Enemigo', ally: 'Aliado', neutral: 'Neutral', summon: 'Invocación', scenery: 'Escenario' };

export default function CombatPage() {
  const navigate = useNavigate();
  const goBack = useReturn();
  const {
    characters,
    updateCharacter,
    replaceCharacters,
    restParty,
    toast,
    activeCampaign,
    listCampaignCharacterAssignments,
    subscribeCampaignCharacterAssignments,
    isCampaignLoading,
    campaignState,
    privateCampaignState,
    updatePrivateCampaignState,
    partyCheck,
    requestPartyCheck,
    submitPartyCheckResult,
    clearPartyCheck,
    beginnerMode, guideLevel,
    updateCampaignState,
    requestDiceRoll,
  } = useGame();
  const campaignId = activeCampaign?.id || 'baldur';
  const [characterAssignmentView, setCharacterAssignmentView] = useState({ campaignId: '', status: 'idle', assignments: [], error: '' });
  const [characterAssignmentRetry, setCharacterAssignmentRetry] = useState(0);
  useEffect(() => {
    if (!activeCampaign?.isRemote || activeCampaign.role !== 'member') {
      return undefined;
    }
    let cancelled = false;
    listCampaignCharacterAssignments(campaignId).then((result) => {
      if (cancelled) return;
      setCharacterAssignmentView({
        campaignId,
        status: result.ok ? 'ready' : result.unavailable ? 'unavailable' : 'error',
        assignments: result.ok ? result.assignments : [],
        error: result.error || '',
      });
    }).catch(() => {
      if (!cancelled) setCharacterAssignmentView({
        campaignId,
        status: 'error',
        assignments: [],
        error: 'No pudimos revisar tus fichas asignadas. Reintenta para continuar.',
      });
    });
    return () => { cancelled = true; };
  }, [activeCampaign?.isRemote, activeCampaign?.role, campaignId, characterAssignmentRetry, listCampaignCharacterAssignments]);
  const assignmentIsCurrent = characterAssignmentView.campaignId === campaignId;
  const assignmentStatus = activeCampaign?.isRemote && activeCampaign.role === 'member'
    ? assignmentIsCurrent ? characterAssignmentView.status : 'loading'
    : 'idle';
  useEffect(() => {
    if (!activeCampaign?.isRemote || activeCampaign.role !== 'member') return undefined;
    return subscribeCampaignCharacterAssignments(campaignId, () => {
      setCharacterAssignmentView((current) => ({ ...current, status: 'loading' }));
      setCharacterAssignmentRetry((current) => current + 1);
    }) || undefined;
  }, [activeCampaign?.isRemote, activeCampaign?.role, campaignId, subscribeCampaignCharacterAssignments]);
  const [encountersByCampaign, setEncountersByCampaign] = useState(() => ({
    [campaignId]: loadEncounter(campaignId) || EMPTY_ENCOUNTER,
  }));
  const encounter = encountersByCampaign[campaignId] || loadEncounter(campaignId) || EMPTY_ENCOUNTER;
  const setEncounter = useCallback((updater) => {
    setEncountersByCampaign((current) => {
      const previous = current[campaignId] || loadEncounter(campaignId) || EMPTY_ENCOUNTER;
      return {
        ...current,
        [campaignId]: settleTokens(typeof updater === 'function' ? updater(previous) : updater),
      };
    });
  }, [campaignId]);
  const { state: transfer } = useLocation();
  const sceneEncounter = transfer?.campaign === campaignId && transfer.sceneEncounter;
  const [sceneEncounterLoading, setSceneEncounterLoading] = useState(false);
  const sceneEncounterLock = useRef(false);
  const dismissSceneEncounter = () => navigate('/combate', { replace: true, state: null });
  const [fromGuide] = useState(() => transfer?.campaign === campaignId && transfer.npc);
  const [npcForm, setNpcForm] = useState(fromGuide || {
    name: '',
    bonus: 0,
    hp: 10,
    ac: 12,
    xp: 50,
    atkName: 'Ataque',
    atkBonus: 4,
    atkDmg: '1d6+2',
  });
  const [editingMonsterId, setEditingMonsterId] = useState('');
  const [monsterDeleteId, setMonsterDeleteId] = useState('');
  const monsterLibrary = normalizeMonsterLibrary(privateCampaignState.monsterLibrary);
  const canManageMonsterLibrary = Boolean(activeCampaign) &&
    (!activeCampaign.isRemote || activeCampaign.role === 'owner');
  const [bestiaryQuery, setBestiaryQuery] = useState('');
  const [timers, setTimers] = useState({});
  const clockKey = campaignId + '/' + (encounter.turnId || '');
  const turnTimer = timers[clockKey] ?? (Object.hasOwn(timers,clockKey) ? null :
    campaignState.liveTable?.turnId === encounter.turnId ? campaignState.liveTable?.timer : null);
  const turnSeconds = useTableClock(turnTimer,60);
  const timerRunning = !!turnTimer?.endsAt && turnSeconds > 0;
  const setTurnClock = (timer, turn = encounter.turnId) => setTimers({[campaignId + '/' + (turn || '')]:timer});
  const [playerView, setPlayerView] = useState(false);
  const [flippedCombatantId, setFlippedCombatantId] = useState(null);
  const [combatantCardAnimationId, setCombatantCardAnimationId] = useState(null);
  const [sharingLiveTable, setSharingLiveTable] = useState(() => {
    try {
      return localStorage.getItem(`dd5e-share-live-table-${campaignId}`) === 'true';
    } catch {
      return false;
    }
  });
  const [sharingLiveTableCampaignId, setSharingLiveTableCampaignId] = useState(campaignId);
  const sharingForActiveCampaign =
    sharingLiveTable && sharingLiveTableCampaignId === campaignId && activeCampaign?.role !== 'member';
  const [playerDisplaySettings, setPlayerDisplaySettings] = useState(() => loadPlayerDisplay(campaignId));
  const playerChannelRef = useRef(null);
  const [focusMode, setFocusMode] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesQuery, setRulesQuery] = useState('');
  const undoStackRef = useRef([]);
  const reversedTurn = useRef(null);
  const latestCombat = useRef(null);
  const [undoCount, setUndoCount] = useState(0);
  const [turnChecklistByKey, setTurnChecklistByKey] = useState({});
  const [groupCheckForm, setGroupCheckForm] = useState({ kind: 'skill', skill: 'percepcion', ability: 'sab', dc: 15 });
  const [groupRollCharacterId, setGroupRollCharacterId] = useState('');
  const [favoriteName, setFavoriteName] = useState('');
  const [quickCheckForm, setQuickCheckForm] = useState({
    actorId: '',
    kind: 'skill',
    skill: 'percepcion',
    ability: 'des',
    mode: 'normal',
    dc: 15,
    targetId: '',
    attackIndex: 0,
    damage: '',
  });
  const [quickCheckResult, setQuickCheckResult] = useState(null);
  const [quickCheckContext, setQuickCheckContext] = useState(null);
  const [quickRestoreHero, setQuickRestoreHero] = useState('');
  const [quickModifierBusy, setQuickModifierBusy] = useState(false);
  const [favoriteChecksByCampaign, setFavoriteChecksByCampaign] = useState(() => ({
    [campaignId]: loadCombatFavorites(campaignId),
  }));
  const favoriteChecks = favoriteChecksByCampaign[campaignId] || loadCombatFavorites(campaignId);
  const [lootForm, setLootForm] = useState(emptyLoot);
  const [finishing, setFinishing] = useState(null);
  const [victoryId, setVictoryId] = useState(null);
  const victory = victoryId && campaignState.encounterResults?.find(item => item.id === victoryId);
  const canFinish = !playerView && activeCampaign?.role !== 'member' && !isCampaignLoading;
  const reviewing = canFinish && finishing === campaignId;
  const [encounterEnv, setEncounterEnv] = useState('Mazmorra');
  const [aoeForm, setAoeForm] = useState({ attr: 'des', dc: 14, dmg: 20, targetGroup: 'all', spell: false, shieldMaster: false });
  const [explorationMins, setExplorationMins] = useState(0);
  const [effectForm, setEffectForm] = useState({ targetId: '', name: '', duration: 1, damage:'' });
  const [shortcuts, setShortcuts] = useState(() => {
    try {
      return { ...DEFAULT_SHORTCUTS, ...JSON.parse(localStorage.getItem('dd5e-combat-shortcuts-v1') || '{}') };
    } catch {
      return DEFAULT_SHORTCUTS;
    }
  });
  const keyboardActionsRef = useRef({});
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return undefined;
    const channel = new BroadcastChannel(`dm-player-${activeCampaign?.id || 'baldur'}`);
    playerChannelRef.current = channel;
    channel.onmessage = (event) => {
      if (event.data?.type === 'player-view') setPlayerView(Boolean(event.data.value));
      if (event.data?.settings) setPlayerDisplaySettings({ ...DEFAULT_PLAYER_DISPLAY, ...event.data.settings });
    };
    return () => {
      playerChannelRef.current = null;
      channel.close();
    };
  }, [activeCampaign?.id]);

  useEffect(() => {
    setPlayerDisplaySettings({
      ...DEFAULT_PLAYER_DISPLAY,
      ...(privateCampaignState.dmTools?.playerDisplay || loadPlayerDisplay(campaignId)),
    });
  }, [campaignId, privateCampaignState.dmTools?.playerDisplay]);

  useEffect(() => {
    setFlippedCombatantId(null);
  }, [campaignId, playerView]);

  const togglePlayerView = () => {
    const next = !playerView;
    setPlayerView(next);
    playerChannelRef.current?.postMessage({
      type: 'player-view',
      value: next,
      settings: playerDisplaySettings,
    });
  };
  const [selectedTargets, setSelectedTargets] = useState([]);
  const [npcTargetId, setNpcTargetId] = useState('');
  const [massAmount, setMassAmount] = useState(5);
  const [massType,setMassType] = useState('');
  const [creditTurn, setCreditTurn] = useState(null);
  const [massCondition, setMassCondition] = useState('Derribado');
  const [saveEncounterOpen, setSaveEncounterOpen] = useState(false);
  const [encounterName, setEncounterName] = useState('');
  const [encounterLibrary, setEncounterLibrary] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('dd5e-encounter-library-v1') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (turnTimer?.endsAt && !turnSeconds) toast('¡Tiempo de turno agotado!', 'danger');
  }, [turnTimer?.endsAt, turnSeconds, toast]);

  // Une los héroes del grupo con los combatientes guardados.
  useEffect(() => {
    setEncounter((prev) => {
      const heroes = new Map(characters.map(h=>[h.id,h]));
      const kept = prev.entries.filter(entry=>entry.kind!=='hero' || heroes.has(entry.charId)).map(entry=>{
        return entry.kind === 'hero' ? syncHeroEntry(entry, heroes.get(entry.charId)) : entry;
      });
      const known = new Set(kept.filter((e) => e.kind === 'hero').map((e) => e.charId));
      const added = characters
        .filter((c) => !known.has(c.id))
        .map((c) => syncHeroEntry({ id: `hero-${c.id}`, kind: 'hero', charId: c.id, init: 0, effects: [] }, c));
      if (kept.length === prev.entries.length && !added.length && kept.every((e,i)=>e===prev.entries[i])) return prev;
      return { ...prev, entries: [...kept, ...added] };
    });
  }, [characters, setEncounter]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY(campaignId), JSON.stringify(encounter));
    } catch {
      toast('No se guardó el encuentro en este dispositivo. Libera espacio antes de recargar.', 'danger');
    }
  }, [encounter, campaignId, toast]);

  useEffect(() => {
    try {
      setSharingLiveTable(localStorage.getItem(`dd5e-share-live-table-${campaignId}`) === 'true');
    } catch {
      setSharingLiveTable(false);
    }
    setSharingLiveTableCampaignId(campaignId);
  }, [campaignId]);

  useEffect(() => {
    try {
      localStorage.setItem('dd5e-combat-shortcuts-v1', JSON.stringify(shortcuts));
    } catch {
      /* storage unavailable */
    }
  }, [shortcuts]);

  useEffect(() => {
    try {
      localStorage.setItem(`dd5e-combat-favorites-${campaignId}`, JSON.stringify(favoriteChecks));
    } catch {
      /* storage unavailable */
    }
  }, [favoriteChecks, campaignId]);

  useEffect(() => {
    try {
      localStorage.setItem('dd5e-encounter-library-v1', JSON.stringify(encounterLibrary));
    } catch {
      /* storage unavailable */
    }
  }, [encounterLibrary]);

  useEffect(() => {
    const key = `dd5e-pending-treasure-${campaignId}`;
    try {
      const pending = JSON.parse(localStorage.getItem(key) || 'null');
      if (!pending || !['po', 'pp', 'pc'].every((coin) => Number.isFinite(Number(pending[coin])))) return;
      setLootForm({ po: Math.max(0, Number(pending.po)), pp: Math.max(0, Number(pending.pp)), pc: Math.max(0, Number(pending.pc)) });
      localStorage.removeItem(key);
      toast('Botín cargado: puedes ajustar las monedas antes de repartir', 'gold');
    } catch {
      toast('No se pudo cargar el botín preparado', 'danger');
    }
  }, [campaignId, toast]);

  const heroById = useMemo(
    () => Object.fromEntries(characters.map((c) => [c.id, c])),
    [characters],
  );
  const presentCharacters = useMemo(
    () => {
      const attendance = campaignState.playerInfo?.attendance || {};
      const isRemotePlayer = activeCampaign?.isRemote && activeCampaign.role === 'member';
      if (isRemotePlayer && (assignmentStatus === 'loading' || assignmentStatus === 'error')) return [];
      const assignedIds = new Set(characterAssignmentView.assignments.map((assignment) => assignment.character_id));
      return characters.filter((character) => (
        attendance[character.id] !== false &&
        (!isRemotePlayer || assignmentStatus === 'unavailable' || assignedIds.has(character.id))
      ));
    },
    [activeCampaign?.isRemote, activeCampaign?.role, assignmentStatus, characterAssignmentView.assignments, campaignState.playerInfo?.attendance, characters],
  );
  const presentCharacterIds = useMemo(
    () => new Set(presentCharacters.map((character) => character.id)),
    [presentCharacters],
  );
  const quickActorId = presentCharacters.some((character) => character.id === quickCheckForm.actorId)
    ? quickCheckForm.actorId
    : presentCharacters[0]?.id || '';
  const quickRestoreOptions = useMemo(() => {
    if (quickCheckForm.mode === 'normal') return [];
    const requested = quickCheckForm.mode === 'advantage' ? 'adv' : 'dis';
    return presentCharacters.flatMap(hero => {
      const entry = encounter.entries.find(item => item.kind === 'hero' && item.charId === hero.id);
      if (!entry || entry.reactionUsed) return [];
      const option = modifierOptionsFor(hero, { kind: 'ability', self: false, mode: requested, beforeRoll: true })
        .find(item => item.action.title === 'Restaurar el equilibrio');
      return option ? [{ heroId: hero.id, heroName: hero.name, actionKey: option.action.key, balance: option.balance }] : [];
    });
  }, [quickCheckForm.mode, presentCharacters, encounter.entries]);
  const quickModifierOptions = useMemo(() => {
    if (!quickCheckContext) return [];
    const options = [];
    for (const hero of presentCharacters) {
      const entry = encounter.entries.find(item => item.kind === 'hero' && item.charId === hero.id);
      if (!entry) continue;
      const self = hero.id === quickCheckContext.heroId;
      let candidates = [];
      if (quickCheckContext.kind === 'attack') {
        if (quickCheckContext.success) continue;
        candidates = modifierOptionsFor(hero, {
          kind: 'attack', self, missed: true, mode: quickCheckContext.mode,
          critical: quickCheckContext.critical, fumble: quickCheckContext.natural === 1,
        }).filter(option => self || ['Golpe guiado', 'Torcer la suerte'].includes(option.action.title));
      } else {
        candidates = modifierOptionsFor(hero, {
          kind: quickCheckContext.kind, self, mode: quickCheckContext.mode,
          succeeded: quickCheckContext.success,
        }).filter(option => self ? option.action.title === 'Suerte del Oscuro' : option.action.title === 'Torcer la suerte');
      }
      for (const option of candidates) {
        if (option.needsReaction && entry.reactionUsed) continue;
        if (quickCheckContext.applied.some(item => item.heroId === hero.id && item.actionKey === option.actionKey)) continue;
        options.push({ ...option, heroName: hero.name,
          choices: option.action.title === 'Torcer la suerte' ? ['bonus'] : option.choices });
      }
    }
    return options;
  }, [quickCheckContext, presentCharacters, encounter.entries]);
  const requestedCharacters = partyCheck?.request
    ? presentCharacters.filter((character) => (partyCheck.request.characterIds || []).includes(character.id))
    : [];
  const responseCharacterId = requestedCharacters.some((character) => character.id === groupRollCharacterId)
    ? groupRollCharacterId
    : requestedCharacters[0]?.id || '';
  const rawPlayerCombatTargets = campaignState.combatTargets;
  const playerCombatTargets = rawPlayerCombatTargets &&
    typeof rawPlayerCombatTargets === 'object' &&
    !Array.isArray(rawPlayerCombatTargets)
    ? rawPlayerCombatTargets
    : {};

  const nameOf = (entry) =>
    entry.kind === 'hero' ? heroById[entry.charId]?.name || 'Héroe' : entry.name;

  const dexOf = (entry) =>
    entry.kind === 'hero'
      ? mod(heroById[entry.charId]?.stats?.des ?? 10)
      : Number(entry.initBonus) || 0;

  // Mismo criterio para ordenar la lista y para elegir el primer turno (desempate por DES).
  const compareEntries = (a, b) =>
    b.init - a.init ||
    dexOf(b) - dexOf(a) ||
    nameOf(a).localeCompare(nameOf(b), 'es', { sensitivity: 'base' });

  const sorted = useMemo(
    () => encounter.entries
      .filter((entry) => entry.kind !== 'hero' || presentCharacterIds.has(entry.charId))
      .sort(compareEntries),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [encounter.entries, heroById, presentCharacterIds],
  );
  useEffect(() => {
    setSelectedTargets(ids => {
      const valid = validTargets(sorted, ids);
      return valid.length === ids.length ? ids : valid;
    });
  }, [sorted]);
  const turnOrder = useMemo(
    () => sorted.filter(e => inTurnOrder(e, sorted, heroById[e.charId])),
    [sorted, heroById],
  );
  const activeIndex = turnOrder.findIndex((entry) => entry.id === encounter.activeId);
  const activeEntry = activeIndex >= 0 ? turnOrder[activeIndex] : null;
  // Un combatiente sale del orden cuando cae: los PNJ a 0 PG y los héroes muertos.
  // Un héroe a 0 PG sigue en iniciativa: tira salvación contra muerte.
  const isOutOfTurn = (entry) => {
    if (!entry || isLairAction(entry)) return false;
    if (entry.kind === 'hero') {
      const hero = heroById[entry.charId];
      return Boolean(hero?.dead || hero?.deathSaves?.dead);
    }
    return (entry.hp ?? 0) <= 0;
  };
  const fallenEntries = sorted.filter(isOutOfTurn);

  // Una indicación temporal no forma parte del encuentro, el historial ni los diseños.
  const [indication, setIndication] = useState(null);
  const signalScope = JSON.stringify([campaignId, encounter.encounterId, encounter.turnId,
    encounter.round, activeEntry?.id, sharingForActiveCampaign]);
  if (indication && (indication.scope !== signalScope || indication.terrain !== encounter.terrain)) {
    setIndication(null);
  }
  const mapSignal = indication?.cells;
  const onSignal = cells => setIndication(cells.length
    ? { scope: signalScope, terrain: encounter.terrain, cells } : null);

  const liveTableSnapshot = useMemo(() => createLiveTableSnapshot({
    timer: turnTimer,
    turnId: encounter.turnId,
    terrain: encounter.terrain,
    mapSignal,
    entries: sorted,
    turnOrder,
    activeId: activeEntry?.id || null,
    round: encounter.round,
    nameOf: (entry) => heroById[entry.charId]?.name || 'Héroe',
    showInitiative: playerDisplaySettings.showInitiative,
    showHealth: playerDisplaySettings.showHealth,
    showConditions: playerDisplaySettings.showConditions,
    showHeroEffects: playerDisplaySettings.showHeroEffects,
  }), [
    turnTimer,
    sorted,
    encounter.terrain,
    mapSignal,
    turnOrder,
    encounter.turnId,
    activeEntry?.id,
    encounter.round,
    heroById,
    playerDisplaySettings.showInitiative,
    playerDisplaySettings.showHealth,
    playerDisplaySettings.showConditions,
    playerDisplaySettings.showHeroEffects,
  ]);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('local-combat-ambience', { detail: liveTableSnapshot }));
    return () => window.dispatchEvent(new CustomEvent('local-combat-ambience'));
  }, [liveTableSnapshot]);

  useEffect(() => {
    if (!sharingForActiveCampaign || isCampaignLoading) return;
    const currentSnapshot = campaignState.liveTable;
    // Los ecos de sincronización recrean las fichas y su marca de tiempo.
    const unchanged = currentSnapshot && liveTableSnapshot
      ? areSyncValuesEqual({ ...currentSnapshot, updatedAt: '' }, { ...liveTableSnapshot, updatedAt: '' })
      : !currentSnapshot && !liveTableSnapshot;
    const session = campaignState.combatSession || newSession();
    const previous = reversedTurn.current === liveTableSnapshot?.turnId ? null : currentSnapshot;
    const outcome = teamOutcome(session, sorted, previous, liveTableSnapshot);
    if (campaignState.combatSession && unchanged && !outcome) return;
    const last = undoStackRef.current.at(-1);
    const cause = last?.after?.encounter.entries === encounter.entries && last?.turnAfter === encounter.turnId
      && last?.teamId === session.teamPlan?.id ? last?.id : null;
    const newTurn = liveTableSnapshot?.activeName && (liveTableSnapshot.turnId !== currentSnapshot?.turnId ||
      liveTableSnapshot.turns[0]?.id !== currentSnapshot?.turns?.[0]?.id);
    const turnEvent = newTurn && { id: crypto.randomUUID(), round: liveTableSnapshot.round,
      text: 'Turno de ' + liveTableSnapshot.activeName, icon: 'flag' };
    updateCampaignState(current => {
      const latest = current.combatSession || session;
      const revised = latest.teamPlan?.id === session.teamPlan?.id
        ? finishTeam(latest, teamOutcome(latest, sorted, previous, liveTableSnapshot), cause, encounter.round) : latest;
      return {
        liveTable: liveTableSnapshot,
        combatSession: turnEvent ? logEvent(revised, turnEvent) : revised,
        ...(!liveTableSnapshot ? { combatTargets: {} } : liveTableSnapshot.map?.fog?.length ? {
          combatTargets: Object.fromEntries(Object.entries(current.combatTargets || {})
            .filter(([, id]) => visibleOnMap(liveTableSnapshot.map, id))),
        } : {}),
      };
    });
  }, [campaignState.combatSession, campaignState.liveTable, liveTableSnapshot, sorted, encounter.entries, encounter.turnId, encounter.round, sharingForActiveCampaign, isCampaignLoading, updateCampaignState]);

  const activeHero = activeEntry?.kind === 'hero' ? heroById[activeEntry.charId] : null;
  const creditKey = JSON.stringify([campaignId, encounter.turnId, activeHero?.id, selectedTargets]);
  const activeHp = activeEntry
    ? activeHero ? effectiveCurrentHp(activeHero) : activeEntry.hp
    : 0;
  const activeMaxHp = activeEntry
    ? activeHero ? effectiveMaxHp(activeHero) : activeEntry.maxHp
    : 0;
  const activeHpPct = activeMaxHp
    ? Math.max(0, Math.min(100, Math.round((activeHp / activeMaxHp) * 100)))
    : 0;
  const activeConditions = activeEntry?.conditions?.length
    ? activeEntry.conditions
    : Array.isArray(activeHero?.conditions) ? activeHero.conditions : [];
  const npcTarget = presentCharacters.find((character) => character.id === npcTargetId) || null;
  useEffect(() => {
    setNpcTargetId('');
  }, [activeEntry?.id, campaignId, encounter.round]);
  const nextEntry = turnOrder.length
    ? turnOrder[(activeIndex >= 0 ? activeIndex + 1 : 0) % turnOrder.length]
    : null;
  const turnKey = activeEntry ? `${encounter.round}:${activeEntry.id}` : '';
  const checkedTurnSteps = turnChecklistByKey[turnKey] || [];
  const activeTurnReminders = activeEntry
    ? [
        ...(needsDeathSave(activeHero) ? ['Realizar salvación contra muerte al inicio del turno.'] : []),
        ...(activeHero?.concentration ? [`Concentración activa: ${activeHero.concentration}. Si recibe daño, revisar salvación de CON.`] : []),
        ...(activeEntry.reactionUsed ? ['La reacción ya se utilizó en esta ronda.'] : []),
        ...(activeEntry.effects || [])
          .filter((effect) => effect.remainingTurns === 1)
          .map((effect) => `${effect.name} termina al cerrar este turno.`),
      ]
    : [];
  const turnChecklistItems = activeEntry
    ? [
        { id: 'actions', label: 'Acción, movimiento y reacción revisados' },
        ...(needsDeathSave(activeHero) ? [{ id: 'death-save', label: 'Tirada de salvación contra muerte' }] : []),
        ...(activeHero?.concentration ? [{ id: 'concentration', label: 'Concentración revisada si recibió daño' }] : []),
        ...(activeEntry.effects || [])
          .filter((effect) => effect.remainingTurns === 1)
          .map((effect) => ({ id: `effect-${effect.id}`, label: `Resolver fin de ${effect.name}` })),
      ]
    : [];
  const activeChecklistDone = turnChecklistItems.filter((item) => checkedTurnSteps.includes(item.id)).length;
  const extraAttacks = activeHero && activeEntry?.actionUsed ? remainingAttacks(activeHero, activeEntry) : 0;
  const remainingTurnActions = activeEntry
    ? [
        !activeEntry.actionUsed && 'acción',
        extraAttacks > 0 && (extraAttacks === 1 ? '1 ataque' : `${extraAttacks} ataques`),
        !activeEntry.bonusActionUsed && 'acción adicional',
        !activeEntry.movementUsed && 'movimiento',
        !activeEntry.reactionUsed && 'reacción',
      ].filter(Boolean)
    : [];

  useLayoutEffect(() => {
    undoStackRef.current = [];
    setFinishing(null);
    setLootForm(emptyLoot);
    setUndoCount(0);
  }, [campaignId]);

  useLayoutEffect(() => {
    latestCombat.current = { campaignId, encounter, characters,
      session: sharingForActiveCampaign ? campaignState.combatSession : null, table: liveTableSnapshot };
    const operation = undoStackRef.current.at(-1);
    if (operation && !operation.after) {
      operation.after = combatSnapshot(encounter, characters);
      operation.turnAfter = encounter.turnId;
    }
  });

  const recordUndo = (label, id = crypto.randomUUID(), rewardContext) => {
    const current = latestCombat.current;
    if (current.campaignId !== campaignId) return;
    const before = combatSnapshot(current.encounter, current.characters);
    const operation = { id, before, label, turnBefore: current.encounter.turnId, rewardContext,
      teamId: campaignState.combatSession?.teamPlan?.id };
    undoStackRef.current = [...undoStackRef.current.slice(-19), operation];
    setUndoCount(undoStackRef.current.length);
    return id;
  };

  const restoreSharing = shared => {
    if (!shared) return;
    setSharingLiveTable(true);
    setSharingLiveTableCampaignId(campaignId);
    updateCampaignState(shared);
    try { localStorage.setItem('dd5e-share-live-table-' + campaignId, 'true'); }
    catch { toast('No se guardó la preferencia de compartir.', 'danger'); }
  };

  const undoLastAction = () => {
    const operation = undoStackRef.current.at(-1);
    if (!operation?.after) return;
    const result = reverseCombatOperation(operation, encounter, characters);
    if (result.conflicts.length) {
      toast('No se deshizo la acción porque los mismos datos cambiaron después. Se conservaron los cambios.', 'danger');
      return;
    }
    const closing = operation.rewardContext;
    if (closing && (campaignState.combatSession || campaignState.lootOffers?.some(
      offer => offer.encounterId === operation.id && (offer.status === 'assigned' || offer.interestedCharacterIds?.length)
    ))) {
      toast('Hay una sesión activa o botín en uso. Se conservó el cierre.', 'danger');
      return;
    }
    undoStackRef.current.pop();
    updateCampaignState(current => {
      const deedsByCharacter = removeOperationDeeds(current.deedsByCharacter, operation.id);
      return deedsByCharacter === current.deedsByCharacter ? {} : { deedsByCharacter };
    });
    if (operation.rewardContext) {
      updateCampaignState(current => ({
        encounterResults: (current.encounterResults || []).filter(item => item.id !== operation.id),
        lootOffers: (current.lootOffers || []).filter(item => item.encounterId !== operation.id),
      }));
      setLootForm(operation.rewardContext.loot);
      restoreSharing(closing.shared);
    }
    const turnId = closing ? operation.turnBefore : result.turnChanged ? crypto.randomUUID() : encounter.turnId;
    if (result.turnChanged) reversedTurn.current = turnId;
    setEncounter({ ...result.encounter, turnId });
    for (const hero of result.updates) updateCharacter(hero.id, () => hero);
    if (sharingForActiveCampaign && campaignState.combatSession) {
      const event = { id: crypto.randomUUID(), reverses: operation.id, text: 'El DM deshizo la última acción', round: result.encounter.round };
      updateCampaignState(current => current.combatSession?.id === campaignState.combatSession.id
        ? { combatSession: logEvent(undoCombatRequests(current.combatSession, operation.id), event) }
        : {});
    }
    setUndoCount(undoStackRef.current.length);
    toast(`Acción deshecha: ${operation.label}`, 'gold');
  };

  const focusPendingImpact = () => {
    const target = document.querySelector('[data-pending-impact="true"]');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    target.focus({ preventScroll: true });
  };
  const pendingImpactEntries = encounter.entries.filter((entry) => Boolean(entry.pendingImpact));
  const blockedByReaction = () => {
    if (pendingImpactEntries.length > 0) {
      focusPendingImpact();
      toast('Resuelve el impacto pendiente antes de cambiar el turno.', 'gold');
      return true;
    }
    if (!sharingForActiveCampaign || !reactionOpen(campaignState.combatSession, campaignState.liveTable)) return false;
    toast('Resuelve o cancela las reacciones antes de cambiar el turno.', 'gold');
    return true;
  };
  const initiativeAdvantage = entry => entry.initAdv ||
    (entry.kind === 'hero' && initiativeProfile(heroById[entry.charId]).advantage);

  const rollInitiative = async (answers = {}, confirm, operationId, startTimer = false) => {
    if (blockedByReaction()) return false;
    const eligible = turnOrder.filter(entry => isCombatantTurnEligible(entry) && !isOutOfTurn(entry));
    if (!eligible.length) {
      toast('Añade combatientes antes de tirar iniciativa', 'danger');
      return;
    }
    const supplied = entry => entry.kind === 'hero' && Number.isInteger(answers[entry.charId]?.natural) &&
      answers[entry.charId].natural >= 1 && answers[entry.charId].natural <= 20;
    const diceSides = eligible.filter(entry => !isLairAction(entry) && !supplied(entry)).flatMap((entry) => initiativeAdvantage(entry) ? [20, 20] : [20]);
    const roll = diceSides.length ? await requestDiceRoll({ title: 'Iniciativa', dice: diceSides }) : { rolls: [] };
    if (!roll) return;
    const current = latestCombat.current;
    if (current.campaignId !== campaignId || current.encounter !== encounter || current.characters !== characters) {
      toast('El encuentro cambió durante la tirada. Revisa la iniciativa antes de continuar.', 'danger');
      return false;
    }
    if (confirm && !confirm()) return false;
    let rollIndex = 0;
    const resultsById = new Map(eligible.map((entry) => {
      if (isLairAction(entry)) return [entry.id,20];
      if (supplied(entry)) return [entry.id, answers[entry.charId].natural];
      const first = roll.rolls[rollIndex++];
      const second = initiativeAdvantage(entry) ? roll.rolls[rollIndex++] : null;
      return [entry.id, second === null ? first : Math.max(first, second)];
    }));
    recordUndo('tirada de iniciativa', operationId);
    const turnId = crypto.randomUUID();
    if (startTimer || timerRunning) setTurnClock(startClock(60),turnId);
    setEncounter((prev) => {
      const entries = prev.entries.map((entry) => {
        const d20 = resultsById.get(entry.id);
        if (d20 === undefined) return entry;
        if (entry.kind === 'hero') {
          const hero = heroById[entry.charId];
          return { ...resetTurnActions(entry), init: effectiveD20Total(hero, d20 + initiativeProfile(hero).bonus) };
        }
        return { ...resetTurnActions(entry), init: entry.lair ? 20 : d20 + (Number(entry.initBonus) || 0) };
      });
      const order = entries.filter(entry => resultsById.has(entry.id)).sort(compareEntries);
      return { ...prev, ...trackParticipation(prev, presentCharacterIds, turnId), entries, activeId: order[0]?.id || null, round: 1, turnId };
    });
    playSound('turn');
    toast('Iniciativa tirada. Empieza el primer turno', 'gold');
    return true;
  };

  const confirmTurnChange = (ending = false) => {
    const message = turnWarning(sharingForActiveCampaign ? campaignState.combatSession : null,
      campaignState.liveTable, ending ? activeEntry : null);
    return !message || window.confirm(message);
  };
  const stepTurn = (direction, operationId) => {
    if (blockedByReaction()) return;
    if (!turnOrder.length) return;
    if (!operationId && !confirmTurnChange(direction > 0)) return;
    let next;
    let wrapped = false;
    if (activeIndex >= 0) {
      next = (activeIndex + direction + turnOrder.length) % turnOrder.length;
      wrapped = direction > 0 && next === 0;
    } else {
      const previousIndex = sorted.findIndex((entry) => entry.id === encounter.activeId);
      if (previousIndex < 0) {
        next = direction > 0 ? 0 : turnOrder.length - 1;
      } else {
        for (let step = 1; step <= sorted.length; step += 1) {
          const rosterIndex = ((previousIndex + direction * step) % sorted.length + sorted.length) % sorted.length;
          const nextIndex = turnOrder.findIndex((entry) => entry.id === sorted[rosterIndex].id);
          if (nextIndex < 0) continue;
          next = nextIndex;
          wrapped = direction > 0 && rosterIndex < previousIndex;
          break;
        }
      }
    }
    if (next === undefined) return;
    recordUndo(direction > 0 ? 'cambio de turno' : 'turno anterior', operationId);
    const nextId = turnOrder[next].id;
    const turnId = crypto.randomUUID();
    if (wrapped) tickFeatures(1);
    const endingActorId = direction > 0 ? activeEntry?.id : null;
    const expiringEffects = endingActorId
      ? (activeEntry?.effects || []).filter((effect) => effect.remainingTurns <= 1)
      : [];
    setEncounter((prev) => {
      const ticked = endingActorId
        ? decrementActorEffects(prev.entries, endingActorId)
        : { entries: prev.entries, expired: [] };
      const round = prev.round + (wrapped ? 1 : 0);
      return {
        ...prev,
        ...trackParticipation(prev, presentCharacterIds, turnId),
        activeId: nextId,
        turnId,
        round,
        entries: ticked.entries.map((entry) => entry.id === nextId ? resetTurnActions(entry) : entry),
        log: [
          ...ticked.expired.map((effect) => `R${round} · Efecto terminado: ${effect}`),
          `R${round} · Turno: ${nameOf(turnOrder[next])}`,
          ...(prev.log || []),
        ].slice(0, 35),
      };
    });
    playSound('turn');
    if (expiringEffects.length) {
      toast(`Terminan: ${expiringEffects.map((effect) => effect.name).join(', ')}`, 'gold');
    }
    setTurnClock(timerRunning ? startClock(60) : null,turnId);
  };

  const tickFeatures = rounds => {
    if (characters.some(c => c.combatInspiration?.remaining || Object.keys(c.subclassEffects || {}).length)) {
      replaceCharacters(list => list.map(c => advanceFeatures(c, rounds)));
    }
  };

  const setActive = (id) => {
    if (blockedByReaction()) return;
    if (!turnOrder.some((entry) => entry.id === id)) return;
    if (id === encounter.activeId) return;
    if (!confirmTurnChange()) return;
    playSound('turn');
    recordUndo('cambiar combatiente activo');
    const turnId = crypto.randomUUID();
    setEncounter((prev) => ({
      ...prev,
      ...trackParticipation(prev, presentCharacterIds, turnId),
      activeId: id,
      turnId,
      entries: prev.entries.map((entry) => entry.id === id ? resetTurnActions(entry) : entry),
    }));
  };

  const toggleTurnAction = (id, field) => {
    recordUndo(`actualizar turno: ${field}`);
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, [field]: !entry[field], ...(field==='actionUsed' ? {attacksUsed:0} : {}), ...(field==='movementUsed' && entry[field] ? {movedMeters:0} : {}) } : entry,
      ),
    }));
  };

  const toggleChecklistItem = (itemId) => {
    setTurnChecklistByKey((current) => {
      const currentSteps = current[turnKey] || [];
      const nextSteps = currentSteps.includes(itemId)
        ? currentSteps.filter((id) => id !== itemId)
        : [...currentSteps, itemId];
      return { ...current, [turnKey]: nextSteps };
    });
  };

  const adjustSpellSlot = (hero, level, direction) => {
    const availableSlots = [...(hero.slots?.[level] || [])];
    const slotIndex = direction < 0
      ? availableSlots.findIndex(Boolean)
      : availableSlots.findIndex((available) => !available);
    if (slotIndex < 0) return;
    recordUndo(`ranura de nivel ${level}`);
    availableSlots[slotIndex] = direction > 0;
    updateCharacter(hero.id, (character) => ({
      ...character,
      slots: { ...(character.slots || {}), [level]: availableSlots },
    }));
  };

  const adjustCharacterResource = (hero, index, direction) => {
    const resource = hero.resources?.[index];
    if (!resource) return;
    const current = Math.max(0, Math.min(Number(resource.max) || 0, (Number(resource.current) || 0) + direction));
    if (current === resource.current) return;
    recordUndo(`recurso ${resource.name}`);
    updateCharacter(hero.id, (character) => ({
      ...character,
      resources: (character.resources || []).map((item, itemIndex) =>
        itemIndex === index ? { ...item, current } : item,
      ),
    }));
  };

  const saveFavoriteCheck = () => {
    const name = favoriteName.trim();
    if (!name) {
      toast('Escribe un nombre para guardar esta acción', 'danger');
      return;
    }
    const favorite = {
      id: crypto.randomUUID(),
      name,
      kind: quickCheckForm.kind,
      skill: quickCheckForm.skill,
      ability: quickCheckForm.ability,
      attackIndex: Number(quickCheckForm.attackIndex) || 0,
      damage: quickCheckForm.damage,
      mode: quickCheckForm.mode,
      dc: quickCheckForm.dc,
    };
    const next = [...favoriteChecks, favorite].slice(-8);
    setFavoriteChecksByCampaign((current) => ({ ...current, [campaignId]: next }));
    setFavoriteName('');
    toast(`Acción guardada: ${name}`, 'heal');
  };

  const runFavoriteCheck = (favorite) => {
    rollQuickCheck(null, {
      ...favorite,
      actorId: quickActorId,
      targetId: quickCheckForm.targetId,
    });
  };

  const removeFavoriteCheck = (id) => {
    setFavoriteChecksByCampaign((current) => ({
      ...current,
      [campaignId]: favoriteChecks.filter((favorite) => favorite.id !== id),
    }));
  };

  const addTemporaryEffect = (event) => {
    event.preventDefault();
    const name = effectForm.name.trim();
    const targetId = effectForm.targetId || activeEntry?.id;
    if (!name || !canChangeHp(sorted.find(e=>e.id===targetId))) {
      toast('Elige un objetivo y escribe el efecto', 'danger');
      return;
    }
    const duration = Math.max(1, Number(effectForm.duration) || 1);
    const damage = extraDamage(effectForm.damage);
    if (effectForm.damage.trim() && !damage) return toast('Indica daño adicional como 1d6 o 2.', 'danger');
    recordUndo('aplicar efecto');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) => entry.id === targetId
        ? { ...entry, effects: [...(entry.effects || []), { id: crypto.randomUUID(), name, remainingTurns: duration, damage }] }
        : entry),
      log: [`R${prev.round} · ${name} aplicado (${duration} turno${duration === 1 ? '' : 's'})`, ...(prev.log || [])].slice(0, 35),
    }));
    setEffectForm((current) => ({ ...current, name: '', damage:'' }));
  };

  const updateShortcut = (action, key) => {
    if (key && Object.entries(shortcuts).some(([otherAction, assigned]) => otherAction !== action && assigned === key)) {
      toast('Ese atajo ya está asignado a otra acción', 'danger');
      return;
    }
    setShortcuts((current) => ({ ...current, [action]: key }));
  };

  const setInit = (id, value) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, init: Number(value) || 0 } : entry,
      ),
    }));

  const toggleCondition = (id, condition, shouldRecord = true) => {
    const target = encounter.entries.find((e) => e.id === id);
    if (!canChangeHp(target)) return;
    if (shouldRecord) recordUndo(`estado ${condition}`);
    const current = target.conditions || [];
    const has = current.includes(condition);
    let nextConds = has ? current.filter((c) => c !== condition) : [...current, condition];
    const losesConcentration = !has &&
      ['Incapacitado', 'Paralizado', 'Petrificado', 'Aturdido', 'Inconsciente'].includes(condition);
    if (losesConcentration) nextConds = nextConds.filter((item) => item !== 'Concentración');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, conditions: nextConds, pendingSaves:losesConcentration || (has && condition==='Concentración') ? [] : entry.pendingSaves } : entry,
      ),
    }));
    if (target.kind === 'hero') {
      updateCharacter(target.charId, (c) => ({
        ...c,
        conditions: nextConds,
        ...(losesConcentration || (has && condition==='Concentración') ? { concentration: '', concentrationId: null } : {}),
      }));
    }
  };

  const setCover = (id, cover) => {
    recordUndo('cambiar cobertura');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, cover } : e)),
    }));
  };

  const toggleInitAdv = (id) => {
    recordUndo('cambiar ventaja de iniciativa');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, initAdv: !e.initAdv } : e)),
    }));
  };

  const toggleReaction = (id) => {
    recordUndo('cambiar reacción');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, reactionUsed: !e.reactionUsed } : e)),
    }));
  };

  const cycleDistance = (id) => {
    recordUndo('cambiar distancia');
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => {
        if (e.id !== id) return e;
        const idx = DISTANCES.indexOf(e.distance || DISTANCES[0]);
        return { ...e, distance: DISTANCES[(idx + 1) % DISTANCES.length] };
      }),
    }));
  };

  const runAoeSave = async (e) => {
    e.preventDefault();
    const targets = presentCharacters.filter(
      (hero) => aoeForm.targetGroup === 'all' || (hero.marchOrder || 'Centro') === aoeForm.targetGroup,
    );
    if (!targets.length) {
      toast('No hay personajes presentes en esa formación', 'danger');
      return;
    }
    const dc = Math.max(1, Number(aoeForm.dc) || 10);
    const dmg = Math.max(0, Number(aoeForm.dmg) || 0);
    const checks = targets.map((hero) => {
      const entry = encounter.entries.find(item => item.kind === 'hero' && item.charId === hero.id);
      const mageSlayerAdvantage = aoeForm.spell && hasFeat(hero, 'azote-magos');
      return {
        hero,
        entry,
        shieldMaster: aoeForm.shieldMaster && aoeForm.attr === 'des' && hasFeat(hero, 'maestro-escudos') &&
          armorRuleEffects(hero).shield && !entry?.reactionUsed,
        ...effectiveRollMode(hero, 'save', mageSlayerAdvantage ? 'adv' : 'normal', aoeForm.attr),
      };
    });
    const diceSides = checks.flatMap(({ mode }) => mode === 'normal' ? [20] : [20, 20]);
    const diceRoll = await requestDiceRoll({ title: 'Salvaciones de área', dice: diceSides });
    if (!diceRoll) return;
    recordUndo('salvación de área');
    let failed = 0;
    const outcomes = [];
    let rollIndex = 0;
    checks.forEach(({ hero, entry, mode, autoFail, shieldMaster }) => {
      const first = diceRoll.rolls[rollIndex++];
      const second = mode === 'normal' ? null : diceRoll.rolls[rollIndex++];
      const natural = second === null
        ? first
        : mode === 'adv' ? Math.max(first, second) : Math.min(first, second);
      const roll = effectiveD20Total(hero, natural + saveTotal(hero, aoeForm.attr));
      const ok = !autoFail && roll >= dc;
      if (!ok) failed += 1;
      const shieldMasterUsed = dmg > 0 && ok && shieldMaster;
      const taken = shieldMasterUsed ? 0 : ok ? Math.floor(dmg / 2) : dmg;
      outcomes.push(`${hero.name}: ${roll} · ${ok ? 'éxito' : autoFail ? 'fallo automático' : 'fallo'} · ${taken} de daño`);
      if (shieldMasterUsed && entry) setEncounter(prev => ({
        ...prev, entries: prev.entries.map(item => item.id === entry.id ? { ...item, reactionUsed: true } : item),
      }));
      if (taken > 0) {
        changeHp({ kind: 'hero', charId: hero.id, conditions: [] }, -taken, false);
      }
    });
    if (!diceRoll.manual) {
      addCombatLog(`Área (${aoeForm.attr.toUpperCase()} CD ${dc}, ${dmg} daño): ${failed}/${targets.length} fallaron · ${outcomes.join(' · ')}`);
    }
    toast(`Área: ${failed}/${targets.length} fallaron salvación`, failed > 0 ? 'danger' : 'heal');
  };

  const offerReaction = (candidates, trigger, label) => {
    const {combatSession:session,liveTable} = campaignState;
    if (!sharingForActiveCampaign || !session || session.mode === 'manual' ||
        !liveTable || liveTable.turnId !== encounter.turnId) return null;
    const turn = sharedTurn(liveTable);
    const heroes = reactionCandidates(session,turn,candidates,heroById);
    if (!heroes.length) return null;
    const id = 'reaction-'+(undoStackRef.current.at(-1)?.id || crypto.randomUUID());
    const req = {id,kind:'reaction',trigger,turn,heroes,answers:{},label};
    updateCampaignState(current=>current.combatSession?.id === session.id ? {
      combatSession:{...current.combatSession,requests:{...current.combatSession.requests,[id]:req}},
    } : {});
    return id;
  };

  const strike = (entry,target,legendary=false,weapon=selectedWeapon(entry)) => {
    if (!validMonsterDamage(weapon.damage)) return toast('Revisa los dados de daño en Monstruos.', 'gold');
    if (target && !legendary && (entry.actionUsed || (entry.strikesUsed||0)>=monsterProfile(entry).strikes)) {
      return toast('No quedan ataques en este turno.', 'gold');
    }
    const pool = attackDamage(null,entry,{name:weapon.name,dmg:weapon.damage});
    return rollCombatAttack(entry.name,weapon.name || 'Ataque',attackBonus(entry,weapon),pool.formula,target,entry,legendary);
  };

  const rollCombatAttack = async (attackerName, atkName, atkBonus, atkDmg, targetHero = null, source = null, legendary = false, criticalMin = 20) => {
    const attackerCharacter = source?.kind === 'npc' ? null :
      Object.values(heroById).find((character) => character.name === attackerName);
    if (targetHero) {
      if (encounter.entries.some(e=>e.charId===targetHero.id && e.pendingImpact)) {
        return toast('Resuelve el impacto anterior antes de volver a atacar a este personaje.', 'gold');
      }
      const attackerEntry = source || encounter.entries.find((entry) => entry.kind === 'npc' && entry.name === attackerName);
      const near = closeAttack(attackerEntry, encounter.entries.find(e=>e.charId===targetHero.id),
        (encounter.entries.find(e=>e.charId===targetHero.id)?.distance || DISTANCES[0])===DISTANCES[0],encounter.terrain);
      const attackerState = attackerEntry || attackerCharacter || {};
      const targetEntry = encounter.entries.find(
        (entry) => entry.kind === 'hero' && entry.charId === targetHero.id,
      ) || {
        kind: 'hero',
        charId: targetHero.id,
        conditions: [],
        cover: 0,
      };
      const { mode: attackerMode, cannotAct } = effectiveRollMode(attackerState, 'attack');
      if (cannotAct) {
        toast(`${attackerName} no puede atacar mientras esté incapacitado`, 'danger');
        return;
      }
      const targetConditions = [
        ...(targetEntry.conditions || []),
        ...(targetHero.conditions || []),
      ];
      let advantage = attackerMode === 'adv';
      let disadvantage = attackerMode === 'dis';
      if (['Cegado', 'Paralizado', 'Petrificado', 'Restringido', 'Aturdido', 'Inconsciente']
        .some((condition) => targetConditions.includes(condition))) advantage = true;
      if (targetConditions.includes('Invisible')) disadvantage = true;
      if (targetConditions.includes('Derribado')) {
        if (near) advantage = true;
        else disadvantage = true;
      }
      const mode = advantage === disadvantage ? 'normal' : advantage ? 'adv' : 'dis';
      const attackRoll = await requestDiceRoll({
        attack: true, mode,
        damage: damagePool(atkDmg),
        title: `${attackerName}: ${atkName}`,
        dice: mode === 'normal' ? [20] : [20, 20],
      });
      if (!attackRoll) return;
      const [first, secondRoll] = attackRoll.rolls;
      const second = mode === 'normal' ? null : secondRoll;
      const d20 = second === null
        ? first
        : mode === 'adv' ? Math.max(first, second) : Math.min(first, second);
      const targetArmorClass = (Number(targetHero.ac) || 0) + (targetEntry.cover || 0) + (targetEntry.shieldActive ? 5 : 0);
      const { total, hit } = resolveAttackRoll(d20, effectiveD20Total(attackerState, atkBonus), targetArmorClass);
      const critical = hit && isCriticalHit(
        d20,
        targetConditions,
        near,
      );
      let damageRoll = null;
      let dmgRes = null;
      if (hit) {
        const damage = damagePool(atkDmg, critical);
        if (damage?.dice.length) {
          damageRoll = await requestDiceRoll({
            title: `Daño: ${atkName}`, damage, impact: `Impacto ${total} vs. CA ${targetArmorClass} · ${targetHero.name}`,
          });
          if (!damageRoll) return;
        }
        dmgRes = rollDamageFormula(atkDmg, critical, damageRoll?.rolls || null) ||
          parseAndRollFormula(atkDmg, critical, damageRoll?.rolls || null);
      }
      const dmgText = dmgRes ? ` · Daño ${dmgRes.total}` : '';
      const tag = critical ? ' ¡CRÍTICO!' : d20 === 1 ? ' ¡PIFIA!' : '';

      if (source && latestCombat.current.encounter.turnId !== encounter.turnId) {
        toast('El turno cambió antes de completar el ataque.','danger');
        return;
      }
      playSound(attackSound({ name: atkName }));
      if (critical && d20 !== 20) announceCritical();
      recordUndo('ataque de enemigo');
      if (source) setEncounter(prev=>({...prev,entries:prev.entries.map(e=>{
        if (e.id!==source.id) return e;
        if (legendary) return {...e, legendaryUsed:(e.legendaryUsed||0)+1, lastLegendaryTurn:encounter.turnId};
        const strikesUsed = (e.strikesUsed||0)+1;
        return {...e,strikesUsed,actionUsed:strikesUsed>=monsterProfile(e).strikes};
      })}));
      const hasShield = !critical && total < targetArmorClass+5 && turnSpells(targetHero,targetEntry,SPELLS).some(sp=>sp.id===8);
      const defensive = targetHero.traits?.some(t=>/esquiva asombrosa|parada|represalia/i.test(t.name));
      const hasSubclassReaction = encounter.entries.some(entry => {
        if (entry.kind !== 'hero') return false;
        const hero = heroById[entry.charId];
        if (!hero) return false;
        const self = entry.charId === targetHero.id;
        const options = [
          ...modifierOptionsFor(hero, { kind: 'attack', self: false, succeeded: true, mode: 'normal' })
            .filter(option => ['Palabras cortantes', 'Torcer la suerte'].includes(option.action.title)),
          ...modifierOptionsFor(hero, { kind: 'damage', self, incomingAttack: true }),
        ];
        return options.some(option => (!option.needsReaction || !entry.reactionUsed) &&
          option.action.balance?.current >= Math.max(1, option.action.cost || 1));
      });
      const sentinels = encounter.entries.filter(entry => {
        if (entry.kind !== 'hero' || entry.charId === targetHero.id || entry.reactionUsed) return false;
        const hero = heroById[entry.charId];
        return hasFeat(hero, 'centinela') && closeAttack(entry, attackerEntry, false,encounter.terrain);
      });
      if (sentinels.length) offerReaction(sentinels, 'opportunity', `${attackerName} atacó a un aliado dentro de tu alcance. Puedes usar Centinela.`);
      const requestId = hit && dmgRes?.total>0 && !targetEntry.pendingImpact && (hasShield || defensive) &&
        offerReaction([targetEntry],'hit','Impacto '+total+' · '+dmgRes.total+' de daño. '+(hasShield ? 'Puedes lanzar Escudo.' : '¿Usar tu reacción defensiva?'));
      if (hit && dmgRes?.total>0 && !targetEntry.pendingImpact && (requestId || hasSubclassReaction)) {
        setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===targetEntry.id ? {...e,
          pendingImpact:{ impactId: requestId || crypto.randomUUID(), requestId: requestId || null, damage: dmgRes.total, critical, total, ac: targetArmorClass,
            sourceId: attackerEntry?.id, natural: d20, targetCharId: targetHero.id,
            attackerName, attackName: atkName, modifiers: [] } } : e)}));
        toast(requestId ? 'Esperando la reacción de '+targetHero.name+'. El daño está pendiente.' :
          'Puedes aplicar una reacción de subclase antes de resolver el daño.', 'gold');
        return;
      }
      if (hit && dmgRes) changeHp(targetEntry, -dmgRes.total, false, critical, attackerEntry?.id || null);
      toast(
        `${attackerName} (${atkName}) → ${targetHero.name}: ${total} vs CA ${targetArmorClass}, ${hit ? 'impacto' : 'fallo'}${tag}${dmgText}`,
        hit ? 'danger' : 'gold',
      );
      if (!attackRoll.manual && !damageRoll?.manual) {
        addCombatLog(
          `${attackerName} atacó a ${targetHero.name} con ${atkName}: ${total} vs CA ${targetArmorClass} (${hit ? 'impacto' : 'fallo'})${tag}${dmgText}`,
        );
      }
      return;
    }

    const attackRoll = await requestDiceRoll({
      attack: true,
      damage: damagePool(atkDmg),
      title: `${attackerName}: ${atkName}`,
      dice: [20],
    });
    if (!attackRoll) return;
    const [d20] = attackRoll.rolls;
    const total = attackerCharacter
      ? effectiveD20Total(attackerCharacter, d20 + (Number(atkBonus) || 0))
      : d20 + (Number(atkBonus) || 0);
    const isCrit = d20 >= criticalMin;
    const damage = d20 === 1 ? null : damagePool(atkDmg, isCrit);
    let damageRoll = null;
    if (damage?.dice.length) {
      damageRoll = await requestDiceRoll({ title: `Daño: ${atkName}`, damage, impact: `Ataque ${total} · ${attackerName}` });
      if (!damageRoll) return;
    }
    const dmgRes = damage && (rollDamageFormula(atkDmg, isCrit, damageRoll?.rolls || null) ||
      parseAndRollFormula(atkDmg, isCrit, damageRoll?.rolls || null));
    recordUndo('tirada de ataque');
    playSound(attackSound({ name: atkName }));
    const dmgText = dmgRes ? ` · Daño ${dmgRes.total}` : '';
    const tag = isCrit ? ' ¡CRÍTICO!' : d20 === 1 ? ' ¡PIFIA!' : '';
    const penalty = attackerCharacter ? exhaustionD20Penalty(attackerCharacter) : 0;
    toast(`${attackerName} (${atkName}): ${total}${penalty ? ` · −${penalty} por agotamiento` : ''}${tag}${dmgText}`, isCrit ? 'heal' : d20 === 1 ? 'danger' : 'gold');
    if (!attackRoll.manual && !damageRoll?.manual) {
      addCombatLog(`${attackerName} atacó con ${atkName}: ${total}${tag}${dmgText}`);
    }
  };

  const distributeLoot = (e) => {
    e.preventDefault();
    if (!presentCharacters.length) {
      toast('Marca al menos un personaje presente antes de repartir el botín', 'danger');
      return;
    }
    const rows = splitRewards(presentCharacters, lootForm);
    if (!rows.length || !rows.some(r => r.po || r.pp || r.pc)) return;
    recordUndo('repartir botín');
    grantRewards(rows);
    rememberRewards(rows);
    setLootForm(emptyLoot);
    toast('Botín repartido entre ' + rows.length + ' personajes.', 'heal');
  };

  const generateEncounter = async () => {
    const pools = {
      Bosque: ['Goblin', 'Lobo', 'Oso Lechuza', 'Araña Gigante'],
      Mazmorra: ['Goblin', 'Orco', 'Ogro', 'Araña Gigante'],
      Catacumbas: ['Esqueleto', 'Zombi', 'Cultista'],
    };
    const poolNames = pools[encounterEnv] || pools.Mazmorra;
    const candidates = SRD_MONSTERS.filter((m) => poolNames.includes(m.name));
    const count = 2 + Math.floor(Math.random() * 2);
    const bases = Array.from({ length: count }, () =>
      candidates[Math.floor(Math.random() * candidates.length)] || SRD_MONSTERS[0],
    );
    const roll = await requestDiceRoll({
      title: 'Iniciativa del encuentro generado',
      dice: bases.map(() => 20),
    });
    if (!roll) return;
    const spawned = bases.map((base, idx) => ({
      id: crypto.randomUUID(),
      tile: undefined, pendingSaves:[], strikesUsed:0, spentSkill:false, skillUsed:false, legendaryUsed:0, actionUsed:false,
      kind: 'npc',
      name: `${base.name} (${idx + 1})`,
      initBonus: base.bonus,
      init: roll.rolls[idx] + base.bonus,
      hp: base.hp,
      maxHp: base.hp,
      ac: base.ac,
      xp: base.xp,
      atkName: base.atkName,
      atkBonus: base.atkBonus,
      atkDmg: base.atkDmg,
    }));
    recordUndo('generar encuentro');
    setEncounter((prev) => ({ ...prev, entries: [...prev.entries, ...spawned] }));
    toast(`Encuentro generado (${encounterEnv}): ${count} enemigos`, 'gold');
  };

  const groupNpcInitiatives = () => {
    recordUndo('agrupar iniciativas');
    setEncounter((prev) => {
      const seen = {};
      const entries = prev.entries.map((e) => {
        if (e.kind !== 'npc' || isLairAction(e)) return e;
        const base = e.name.replace(/\s+\(\d+\)$/, '');
        if (seen[base] === undefined) {
          seen[base] = e.init;
        }
        return { ...e, squadKey: base, init: seen[base] };
      });
      return { ...prev, entries };
    });
    toast('Iniciativas de enemigos iguales agrupadas', 'gold');
  };

  const rollRandomLoot = async () => {
    const avgLvl = presentCharacters.length
      ? Math.max(1, Math.round(presentCharacters.reduce((s, c) => s + c.level, 0) / presentCharacters.length))
      : 1;
    const roll = await requestDiceRoll({ title: 'Botín aleatorio', dice: [20, 30, 50] });
    if (!roll) return;
    const [goldDie, silver, copper] = roll.rolls;
    const po = avgLvl * (goldDie + 10);
    const pp = silver;
    const pc = copper;
    setLootForm({ po, pp, pc });
    toast(`Tesoro generado: ${po} PO, ${pp} PP, ${pc} PC`, 'gold');
  };

  const duplicateNpc = (entry) => {
    if (entry.kind !== 'npc') return;
    recordUndo(`duplicar ${entry.name}`);
    const base = entry.name.replace(/\s+\(\d+\)$/, '');
    const count = encounter.entries.filter(
      (e) => e.kind === 'npc' && e.name.startsWith(base),
    ).length;
    const copy = {
      ...resetTurnActions(initialForm(entry)),
      tile:undefined, spentSkill:false, abilityState:{}, pendingSaves:[], lastHit:null,
      id: crypto.randomUUID(),
      name: `${base} (${count + 1})`,
      squadKey: entry.squadKey || base,
      hp: entry.maxHp,
      xpClaimed: false,
      conditions: [],
      effects: [],
    };
    setEncounter((prev) => ({ ...prev, entries: [...prev.entries, copy] }));
    toast(`${copy.name} duplicado`, 'gold');
  };

  const selectNpcSquad = (entry) => {
    const squadKey = entry.squadKey || entry.name.replace(/\s+\(\d+\)$/, '');
    const squadIds = encounter.entries
      .filter((candidate) => candidate.kind === 'npc' && canChangeHp(candidate))
      .filter((candidate) => (candidate.squadKey || candidate.name.replace(/\s+\(\d+\)$/, '')) === squadKey)
      .map((candidate) => candidate.id);
    setSelectedTargets((current) => {
      const allSelected = squadIds.every((id) => current.includes(id));
      return allSelected
        ? current.filter((id) => !squadIds.includes(id))
        : [...new Set([...current, ...squadIds])];
    });
  };

  const toggleDeathSave = (hero, field, index) => {
    if (!needsDeathSave(hero)) return;
    recordUndo('salvación contra muerte');
    const current = hero.deathSaves?.[field] || 0;
    const nextVal = current === index + 1 ? index : index + 1;
    updateCharacter(hero.id, (c) => ({
      ...c,
      deathSaves: {
        ok: field === 'ok' ? nextVal : c.deathSaves?.ok || 0,
        fail: field === 'fail' ? nextVal : nextVal >= 3 ? 0 : c.deathSaves?.fail || 0,
        stable: field === 'ok' ? nextVal >= 3 : Boolean(c.deathSaves?.stable),
        dead: field === 'fail' ? nextVal >= 3 : Boolean(c.dead),
      },
      dead: field === 'fail' ? nextVal >= 3 : c.dead,
    }));
  };

  const rollDeathSave = async (hero) => {
    if (!needsDeathSave(hero)) return;
    const roll = await requestDiceRoll({
      title: `Salvación contra muerte: ${hero.name}`,
      dice: [20],
    });
    if (!roll) return;
    recordUndo('salvación contra muerte');
    const [natural] = roll.rolls;
    const result = resolveDeathSave(hero, natural);
    if (!updateCharacter(hero.id, c => resolveDeathSave(c, natural).character)) return;
    const labels = {
      revived: `${hero.name}: 20 natural, recupera 1 PG`,
      'critical-failure': `${hero.name}: 1 natural, dos fallos`,
      failure: `${hero.name}: fallo en salvación contra muerte`,
      success: `${hero.name}: éxito en salvación contra muerte`,
      stable: `${hero.name}: queda estable`,
      dead: `${hero.name}: ha muerto`,
    };
    if (!roll.manual) addCombatLog(`Salvación contra muerte · d20 = ${natural} · ${labels[result.result]}`);
    toast(labels[result.result], ['dead', 'failure', 'critical-failure'].includes(result.result) ? 'danger' : 'heal');
  };

  useEffect(() => {
    keyboardActionsRef.current = { shortcuts, rollInitiative, stepTurn };
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || document.querySelector('dialog[open]')) return;
      // Las flechas navegan por la cuadrícula y Espacio activa el control enfocado.
      if (document.activeElement?.closest('.map-tool, .shared-map') &&
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' ', 'Enter'].includes(e.key)) return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
      const pressed = e.key.toLowerCase();
      if (playerView && pressed !== 'v') return;
      const { shortcuts: currentShortcuts, rollInitiative: roll, stepTurn: step } = keyboardActionsRef.current;
      const shortcutAction = Object.entries(currentShortcuts).find(([, key]) => key && key.toLowerCase() === pressed)?.[0];
      if (shortcutAction === 'startCombat') {
        e.preventDefault();
        roll({},undefined,undefined,true);
        return;
      }
      if (shortcutAction === 'rollInitiative') {
        e.preventDefault();
        roll();
        return;
      }
      if (shortcutAction === 'nextTurn') {
        e.preventDefault();
        step(1);
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        step(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        step(1);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRulesQuery('');
        setRulesOpen(true);
      } else if (e.key.toLowerCase() === 'v') {
        e.preventDefault();
        setPlayerView((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playerView]);

  const rollOneInitiative = async (id) => {
    const entry = encounter.entries.find((item) => item.id === id);
    if (!entry) return;
    const hero = entry.kind === 'hero' ? heroById[entry.charId] : null;
    const bonus = hero ? initiativeProfile(hero).bonus : Number(entry.initBonus) || 0;
    const hasAdvantage = initiativeAdvantage(entry);
    const roll = await requestDiceRoll({
      title: `Iniciativa: ${nameOf(entry)}`,
      mode: hasAdvantage ? 'adv' : 'normal',
      dice: hasAdvantage ? [20, 20] : [20],
    });
    if (!roll) return;
    recordUndo('iniciativa individual');
    const natural = hasAdvantage ? Math.max(...roll.rolls) : roll.rolls[0];
    const total = hero ? effectiveD20Total(hero, natural + bonus) : natural + bonus;
    const penalty = hero ? exhaustionD20Penalty(hero) : 0;
    toast(
      `${nameOf(entry)}: d20${hasAdvantage ? ' (Ventaja)' : ''} ${natural}${signed(bonus)}${penalty ? ` −${penalty} por agotamiento` : ''} = ${total}`,
      'gold',
    );
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === id ? { ...item, init: total } : item,
      ),
    }));
  };

  const addCombatLog = (text) =>
    setEncounter((prev) => ({
      ...prev,
      log: [`R${prev.round} · ${text}`, ...(prev.log || [])].slice(0, 35),
    }));

  const rollConcentration = async (entry, check) => {
    const latestEntry = latestCombat.current?.encounter.entries.find(e=>e.id===entry.id);
    if (!latestEntry?.pendingSaves?.some(s=>s.id===check.id) ||
        !matchesConcentration(latestEntry,latestCombat.current.characters.find(h=>h.id===entry.charId),check)) return;
    const hero = heroById[entry.charId];
    const hasWarCaster = hero?.traits?.some(t=>/Conjurador de Guerra|Lanzador en combate/.test(t.name));
    const {mode} = hero ? effectiveRollMode(hero,'save',hasWarCaster?'adv':'normal','con') : {mode:'normal'};
    const bonus = hero ? saveTotal(hero,'con') : monsterCheck(entry,'con').bonus ?? 0;
    const roll = await requestDiceRoll({title:'Concentración · '+nameOf(entry),mode,dice:mode==='normal'?[20]:[20,20]});
    if (!roll) return;
    const latest = latestCombat.current;
    const current = latest?.encounter.entries.find(e=>e.id===entry.id);
    if (!current?.pendingSaves?.some(s=>s.id===check.id) ||
        !matchesConcentration(current, latest.characters.find(h=>h.id===entry.charId), check)) return;
    const natural = subclassDie(hero, mode==='dis'?Math.min(...roll.rolls):Math.max(...roll.rolls), 'concentration');
    const total = effectiveD20Total(hero, natural+bonus);
    const ok = total>=check.dc;
    recordUndo('salvación de concentración');
    setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id!==entry.id?e:resolveConcentration(e,check.id,ok))}));
    if (hero && !ok) updateCharacter(hero.id,h=>({...h,concentration:'',concentrationId:null,conditions:(h.conditions||[]).filter(c=>c!=='Concentración')}));
    const penalty = hero ? exhaustionD20Penalty(hero) : 0;
    const text = nameOf(entry)+' · '+natural+' '+signed(bonus)+(penalty?' −'+penalty+' por agotamiento':'')+' = '+total+' contra CD '+check.dc+' · '+(ok?'Mantiene concentración':'Pierde concentración');
    toast(text,ok?'heal':'danger');
    addCombatLog(text);
  };
  const queueSave = (entry,damage,spell) => {
    if (!entry) return;
    const hero = heroById[entry.charId];
    const check = {id:crypto.randomUUID(),dc:Math.max(10,Math.floor(damage/2)),spell,
      castId:spell ? hero?.concentrationId ?? null : null};
    setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===entry.id?
      {...e,pendingSaves:[...(e.pendingSaves||[]).filter(s=>matchesConcentration(e,hero,s)),check]}:e)}));
    toast(nameOf(entry)+' · Concentración CD '+check.dc,'danger',{label:'Tirar CON',onClick:()=>rollConcentration(entry,check)});
  };

  const changeHp = (entry, amount, shouldRecord = true, critical = false, sourceId = null, damageType = null, credit = null) => {
    if (!canChangeHp(entry)) return;
    const creditChange = (targetId, before, after, label, enemy) => {
      if (!credit?.heroId || !credit.operationId) return;
      updateCampaignState(current => ({
        deedsByCharacter: recordHpDeeds(current.deedsByCharacter, {
          ...credit, targetId, before, after, label, enemy, critical,
        }),
      }));
    };
    if (entry.kind === 'hero') {
      const hero = heroById[entry.charId];
      if (!hero) return;
      if (amount < 0) {
        if (shouldRecord) recordUndo('daño al héroe');
        const dmg = Math.abs(amount);
        const damageResult = applyCharacterDamage(hero, dmg, critical, damageType);
        const actorEntry = encounter.entries.find(e=>e.charId===hero.id);
        const hasConc = Boolean(hero.concentration) || actorEntry?.conditions?.includes('Concentración');
        const clearEncounterConcentration = () =>
          setEncounter((prev) => ({
            ...prev,
            entries: prev.entries.map((item) =>
              item.id === actorEntry?.id
                ? { ...item, pendingSaves:[], conditions: (item.conditions || []).filter((condition) => condition !== 'Concentración') }
                : item,
            ),
          }));
        if (!updateCharacter(hero.id, c => applyCharacterDamage(c, dmg, critical, damageType).character)) return;
        // El golpe queda anotado en la entrada del héroe para mostrarlo en la mesa.
        const attackerEntry = sourceId
          ? encounter.entries.find((item) => item.id === sourceId)
          : activeEntry && activeEntry.id !== entry.id ? activeEntry : null;
        const targetEntryId = entry.id || encounter.entries.find(
          (item) => item.kind === 'hero' && item.charId === entry.charId,
        )?.id;
        if (targetEntryId) {
          const lastHit = {
            amount: damageResult.damage,
            byId: attackerEntry?.id || null,
            byName: attackerEntry ? nameOf(attackerEntry) : '',
            round: encounter.round,
          };
          setEncounter((prev) => ({
            ...prev,
            entries: prev.entries.map((item) => (
              item.id === targetEntryId ? { ...item, lastHit } : item
            )),
          }));
        }
        if (damageResult.wardAbsorbed) addCombatLog('Protección arcana de ' + hero.name + ' absorbió ' + damageResult.wardAbsorbed);
        if (!damageResult.damage) return;
        addCombatLog(`${hero.name} recibió ${damageResult.damage} de daño (${damageResult.current}/${effectiveMaxHp(hero)} PG)`);
        if (damageResult.dead) {
          clearEncounterConcentration();
          toast(`${hero.name} ha muerto`, 'danger');
        } else if (hasConc && damageResult.current === 0) {
          clearEncounterConcentration();
          toast(`${hero.name} perdió la concentración (0 PG)`, 'danger');
        } else if (hasConc) {
          queueSave(actorEntry,damageResult.damage,hero.concentration || null);
        }
        return;
      }
      if (hero.dead || hero.deathSaves?.dead) {
        toast(`${hero.name} ha muerto; la curación no lo resucita`, 'danger');
        return;
      }
      const next = healCharacter(hero, amount).hp.current;
      if (next <= hero.hp.current) {
        if (shouldRecord) toast(`${hero.name} ya tiene todos los PG.`, 'gold');
        return;
      }
      if (shouldRecord) recordUndo('curación del héroe');
      if (!updateCharacter(hero.id, c => healCharacter(c, amount))) return;
      creditChange(hero.id, hero.hp.current, next, hero.name, false);
      playSound('heal');
      addCombatLog(`${hero.name} recuperó ${next - hero.hp.current} PG (${next}/${effectiveMaxHp(hero)} PG)`);
      return;
    }
    if (amount<0 && damageType) {
      const applied = adjustedDamage(entry,-amount,damageType);
      if (applied!==-amount) toast(entry.name+' · '+damageType+' · '+(-amount)+' → '+applied+' de daño','gold');
      if (!applied) return;
      amount = -applied;
    }
    const nextNpcHp = Math.max(0, Math.min(entry.maxHp, entry.hp + amount));
    if (nextNpcHp === entry.hp) {
      if (shouldRecord) toast(`${entry.name} ya tiene ${entry.hp} PG.`, 'gold');
      return;
    }
    if (shouldRecord) recordUndo(amount < 0 ? 'daño al enemigo' : 'curación del enemigo');
    if (isEncounterEnemy(entry)) creditChange(entry.id, entry.hp, nextNpcHp, credit?.publicName || 'Enemigo', true);
    if (nextNpcHp > entry.hp) playSound('heal');
    const phase = isEncounterEnemy(entry) && phaseTransition(entry,nextNpcHp,SRD_MONSTERS);
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              hp: nextNpcHp,
              ...phase?.changes,
              conditions: nextNpcHp === 0 ? (item.conditions || []).filter((c) => c !== 'Concentración') : item.conditions,
              pendingSaves: nextNpcHp===0?[]:item.pendingSaves,
            }
          : item,
      ).concat(phase?.reinforcements || []),
    }));
    addCombatLog(
      amount < 0
        ? `${entry.name} recibió ${Math.abs(amount)} de daño${nextNpcHp === 0 ? ' (Caído)' : ''}`
        : `${entry.name} recuperó ${nextNpcHp - entry.hp} PG`,
    );
    if (phase) {
      toast(phase.message, 'gold');
      addCombatLog(phase.message);
    }
    if (amount < 0 && nextNpcHp > 0 && (entry.conditions || []).includes('Concentración')) {
      queueSave(entry,Math.abs(amount),null);
    }
  };

  const quickAttackState = quickAttackCost(sharingForActiveCampaign && campaignState.combatSession, liveTableSnapshot,
    encounter.entries.find(e => e.charId === quickActorId), heroById[quickActorId]);
  const rollQuickCheck = async (event, override = null) => {
    event?.preventDefault();
    const form = override ? { ...quickCheckForm, ...override } : quickCheckForm;
    const hero = presentCharacters.find((character) => character.id === form.actorId) || presentCharacters[0];
    if (!hero) {
      toast('Añade un héroe antes de tirar', 'danger');
      return;
    }

    const attack = form.kind === 'attack';
    const selectedAttack = hero.attacks?.[Number(form.attackIndex)];
    const target = encounter.entries.find((entry) => entry.id === form.targetId);
    const attacker = encounter.entries.find(e=>e.charId===hero.id);
    const cost = attack && quickAttackCost(sharingForActiveCampaign && campaignState.combatSession,liveTableSnapshot,attacker,hero);
    if (cost?.error) return toast(cost.error,'gold');
    if (attack && !canChangeHp(target)) {
      toast('Elige un objetivo para el ataque', 'danger');
      return;
    }

    const skill = SKILLS.find((item) => item.key === form.skill) || SKILLS[0];
    const bonus = form.kind === 'skill'
      ? skillTotal(hero, skill)
      : form.kind === 'save'
        ? saveTotal(hero, form.ability)
        : selectedAttack ? getAttackBonus(hero, selectedAttack) : mod(hero.stats[form.ability]);
    const requestedMode = form.mode === 'advantage' ? 'adv' : form.mode === 'disadvantage' ? 'dis' : 'normal';
    const checkKind = attack ? 'attack' : form.kind === 'skill' ? 'ability' : 'save';
    const restoreOption = quickRestoreHero && requestedMode !== 'normal'
      ? modifierOptionsFor(
        presentCharacters.find(character => character.id === quickRestoreHero),
        { kind: checkKind, self: quickRestoreHero === hero.id, mode: requestedMode, beforeRoll: true },
      ).find(item => item.action.title === 'Restaurar el equilibrio')
      : null;
    const restoreHero = restoreOption ? presentCharacters.find(character => character.id === quickRestoreHero) : null;
    const restoreEntry = restoreHero
      ? encounter.entries.find(item => item.kind === 'hero' && item.charId === restoreHero.id)
      : null;
    if (restoreHero && restoreEntry?.reactionUsed) {
      toast('Ese personaje ya gastó su reacción.', 'gold');
      return;
    }
    let restoreOutcome = null;
    if (restoreOption && restoreHero) {
      restoreOutcome = resolveSubclassAction([restoreHero], restoreHero.id, {
        id: crypto.randomUUID(), key: restoreOption.action.key, rolls: [], mode: requestedMode,
      }, []);
      if (restoreOutcome.error) {
        toast(restoreOutcome.error, 'danger');
        return;
      }
    }
    const { mode: actorMode, autoFail, cannotAct } = effectiveRollMode(
      hero,
      checkKind,
      restoreOutcome ? 'normal' : requestedMode,
      form.kind === 'save' ? form.ability : form.kind === 'skill' ? skill.attr : null,
      form.kind === 'skill' ? skill.key : null,
    );
    if (attack && cannotAct) {
      toast(`${hero.name} no puede atacar mientras esté incapacitado`, 'danger');
      return;
    }
    let hasAdvantage = actorMode === 'adv';
    let hasDisadvantage = actorMode === 'dis';
    const targetHero = target?.kind === 'hero' ? heroById[target.charId] : null;
    const nearby = closeAttack(encounter.entries.find(e=>e.charId===hero.id),target,
      (target?.distance || DISTANCES[0])===DISTANCES[0],encounter.terrain);
    const targetConditions = attack && target
      ? [
        ...(target.conditions || []),
        ...(targetHero?.conditions || []),
      ]
      : [];
    if (attack && target) {
      if (hasFeat(hero, 'luchador') && targetConditions.includes('Agarrado')) hasAdvantage = true;
      if (selectedAttack?.ranged && nearby && !hasFeat(hero, 'experto-ballestas')) hasDisadvantage = true;
      if (hero.subclassEffects?.vow?.enemy === target.id) hasAdvantage = true;
      if (['Cegado', 'Paralizado', 'Petrificado', 'Restringido', 'Aturdido', 'Inconsciente']
        .some((condition) => targetConditions.includes(condition))) {
        hasAdvantage = true;
      }
      if (targetConditions.includes('Invisible')) hasDisadvantage = true;
      if (targetConditions.includes('Derribado')) {
        if (nearby) hasAdvantage = true;
        else hasDisadvantage = true;
      }
    }
    if (restoreOutcome) {
      hasAdvantage = false;
      hasDisadvantage = false;
    }
    const mode = hasAdvantage === hasDisadvantage ? 'normal' : hasAdvantage ? 'adv' : 'dis';
    const weapon = {...selectedAttack,dmg:String(form.damage || '').trim() || selectedAttack?.dmg || '1d8'};
    const attackPool = attackDamage(hero,{...attacker,currentTurnId:encounter.turnId,targetTile:target?.tile},
      weapon,form.sneak && mode!=='dis',encounter.terrain);
    const damageFormula = attackPool.formula;
    const attackRoll = await requestDiceRoll({
      attack, mode, damage: attack ? damagePool(damageFormula) : null,
      title: `${hero.name}: ${attack ? selectedAttack?.name || 'Ataque' : form.kind === 'skill' ? skill.name : `Salvación ${form.ability.toUpperCase()}`}`,
      dice: mode === 'normal' ? [20] : [20, 20],
    });
    if (!attackRoll) return;
    const [first, secondRoll] = attackRoll.rolls;
    const second = mode === 'normal' ? null : secondRoll;
    const rolled = second === null
      ? first
      : mode === 'adv'
        ? Math.max(first, second)
        : Math.min(first, second);
    const natural = subclassDie(hero, rolled, checkKind, skill?.attr);
    const targetArmorClass = attack
      ? Number(targetHero?.ac ?? target?.ac ?? 10) + (target?.shieldActive ? 5 : 0)
      : Math.max(1, Number(form.dc) || 10);
    const cover = attack ? featCover(hero, selectedAttack, Number(target?.cover) || 0) : 0;
    const dc = targetArmorClass + cover;
    const attackResult = attack
      ? resolveAttackRoll(natural, effectiveD20Total(hero, bonus), targetArmorClass, cover, attackCriticalMinimum(hero, selectedAttack))
      : null;
    const total = attackResult?.total ?? effectiveD20Total(hero, natural + bonus);
    const success = attack
      ? attackResult.hit
      : !autoFail && total >= dc;
    const critical = attack && success && (attackResult.critical || isCriticalHit(
      natural,
      targetConditions,
      nearby,
    ));
    let damageRoll = null;
    if (attack && success) {
      const pool = damagePool(damageFormula, critical);
      if (pool?.dice.length) {
        damageRoll = await requestDiceRoll({
          title: `Daño: ${selectedAttack?.name || hero.name}`, damage: pool, impact: `Impacto ${total} vs. CA ${dc}`,
        });
        if (!damageRoll) return;
      }
    }
    const damage = attack && success
      ? rollDamageFormula(damageFormula, critical, damageRoll?.rolls || null) ||
        parseAndRollFormula(damageFormula, critical, damageRoll?.rolls || null)
      : null;

    if (attack && success && !damage) {
      toast('La fórmula de daño no es válida; el impacto se registró sin aplicar daño', 'danger');
    }

    if (attack) {
      const latest = latestCombat.current;
      const current = latest.encounter.entries.find(e => e.id === attacker?.id);
      const updatedCost = quickAttackCost(latest.session,latest.table,current,hero);
      if (latest.campaignId !== campaignId || latest.encounter.turnId !== encounter.turnId ||
          latest.encounter.entries.find(e => e.id === target.id) !== target ||
          current !== attacker || updatedCost.error || updatedCost.field !== cost.field) {
        return toast('El combate cambió durante la tirada. Revisa el turno y el objetivo.', 'gold');
      }
    }
    const result = {
      actorName: hero.name,
      label: attack ? selectedAttack?.name || 'Ataque' : form.kind === 'skill' ? skill.name : `Salvación ${form.ability.toUpperCase()}`,
      attack:!!attack, cover, autoFail, rawDamage:damage?.total,
      dice: second === null ? [first] : [first, second],
      natural,
      mode,
      bonus,
      total,
      dc,
      success,
      manual: attackRoll.manual || Boolean(damageRoll?.manual),
      critical,
      targetName: target ? nameOf(target) : '',
      damage: damage ? adjustedDamage(target,damage.total,selectedAttack?.type,hero) : null,
    };
    const operationId = recordUndo(attack ? 'ataque rápido' : 'prueba rápida');
    setQuickCheckResult(result);
    setQuickCheckContext({
      operationId,
      heroId: hero.id, kind: attack ? 'attack' : form.kind === 'skill' ? 'ability' : 'save',
      label: result.label, natural, dice: result.dice, mode, bonus, total, dc, success, critical, autoFail,
      targetId: target?.id || '', targetName: result.targetName, damageFormula,
      damageType: selectedAttack?.type || null, criticalHit: critical,
      damageApplied: attack && success && result.damage ? result.damage : null,
      applied: [],
    });
    if (attack) playSound(attackSound(selectedAttack));
    if (critical && natural !== 20) announceCritical();
    if (attack && attacker && (cost?.field || (success && (attackPool.sneak || attackPool.greatWeaponMaster || attackPool.charger)))) {
      setEncounter(prev => ({ ...prev, entries: prev.entries.map(e =>
        e.id === attacker.id ? applyAttack(e, attackPool, success, encounter.turnId, !!cost?.field) : e) }));
    }
    if (restoreOutcome && restoreHero) {
      const updated = restoreOutcome.characters.find(entry => entry.id === restoreHero.id);
      updateCharacter(restoreHero.id, current => current === restoreHero ? updated : current);
      if (restoreEntry) {
        setEncounter(prev => ({ ...prev, entries: prev.entries.map(item =>
          item.id === restoreEntry.id ? { ...item, reactionUsed: true } : item) }));
      }
      addCombatLog(`${restoreHero.name} · Restaurar el equilibrio: ventaja y desventaja anuladas`);
      toast('Restaurar el equilibrio · ventaja y desventaja anuladas', 'gold');
      setQuickRestoreHero('');
    }
    if (attack && success && attackPool.sneak && attacker) {
      setQuickCheckForm(current=>({...current,sneak:false}));
    }
    if (attack) {
      const record = attackRecord({
        id: operationId, round: encounter.round, actor: hero.name, weapon: result.label,
        target: { ...target, name: result.targetName }, natural, total, hit: success, critical,
        damage: result.damage, detail: damage && [damagePool(damageFormula, critical)?.notation,
          (damage.detail || '[' + damage.rolls.join('+') + ']') + ' = ' + damage.total, selectedAttack?.type].filter(Boolean).join(' · '),
      });
      setEncounter(prev => appendAttack(prev, record));
    }
    if (!result.manual) {
      addCombatLog(`${hero.name}: ${result.label} ${total} vs CD ${dc} (${success ? 'éxito' : 'fallo'})${critical ? ' · ¡crítico!' : ''}${mode !== 'normal' ? ` · ${mode === 'adv' ? 'ventaja' : 'desventaja'}` : ''}${autoFail ? ' · fallo automático' : ''}${attack ? ` contra ${result.targetName}` : ''}`);
    }
    if (attack && success && result.damage) changeHp(target, -result.damage, false, critical, attacker?.id, null, { heroId: hero.id, operationId });
    toast(
      `${hero.name}: ${result.label} ${total} vs ${dc} · ${success ? 'Éxito' : 'Fallo'}${mode !== 'normal' ? ` · ${mode === 'adv' ? 'Ventaja' : 'Desventaja'}` : ''}${attack && damage ? ` · ${result.damage} daño` : ''}`,
      success ? 'heal' : 'danger',
    );
  };

  const applyQuickCheckModifier = async (option, choice = '') => {
    const ctx = quickCheckContext;
    if (!ctx || quickModifierBusy) return;
    const modifierHero = characters.find(character => character.id === option.heroId);
    const entry = encounter.entries.find(item => item.kind === 'hero' && item.charId === option.heroId);
    if (!modifierHero || !entry) return;
    if (option.needsReaction && entry.reactionUsed) return toast('Ese personaje ya gastó su reacción.', 'gold');
    const plan = actionPlan(modifierHero, option.action, { count: 1 });
    if (plan.error) return toast(plan.error, 'danger');
    const chosen = choice || (option.choices.includes('bonus') ? 'bonus' : '');
    setQuickModifierBusy(true);
    try {
      const diceRoll = plan.dice.length
        ? await requestDiceRoll({ title: modifierHero.name + ' · ' + option.action.title, dice: plan.dice })
        : { rolls: [] };
      if (!diceRoll) return;
      const outcome = resolveSubclassAction([modifierHero], modifierHero.id, {
        id: crypto.randomUUID(), key: option.action.key, rolls: diceRoll.rolls,
        choice: chosen, roll: ctx.total, mode: ctx.mode,
      }, []);
      if (outcome.error) return toast(outcome.error, 'danger');
      const modifier = outcome.modifier;
      if (!modifier) return;
      const newTotal = modifier.after;
      const nowSuccess = ctx.kind === 'attack'
        ? attackStillHits(ctx.natural, newTotal, ctx.dc, ctx.criticalHit)
        : !ctx.autoFail && newTotal >= ctx.dc;
      let nowDamage = ctx.damageApplied;
      let hitTarget = null;
      let damageDetail;
      const operationId = crypto.randomUUID();
      if (ctx.kind === 'attack' && nowSuccess && !ctx.success) {
        const pool = damagePool(ctx.damageFormula, ctx.critical);
        let damageRoll = null;
        if (pool?.dice.length) {
          damageRoll = await requestDiceRoll({ title: 'Daño: ' + ctx.label, damage: pool,
            impact: `Impacto ${newTotal} vs CA ${ctx.dc}` });
          if (!damageRoll) return;
        }
        const damage = rollDamageFormula(ctx.damageFormula, ctx.critical, damageRoll?.rolls || null) ||
          parseAndRollFormula(ctx.damageFormula, ctx.critical, damageRoll?.rolls || null);
        hitTarget = encounter.entries.find(item => item.id === ctx.targetId) || null;
        if (!damage || !hitTarget) return toast('Revisa el objetivo y la fórmula de daño.', 'danger');
        nowDamage = adjustedDamage(hitTarget, damage.total, ctx.damageType, heroById[ctx.heroId]);
        damageDetail = [pool?.notation, damage.detail || '[' + damage.rolls.join('+') + ']', ctx.damageType].filter(Boolean).join(' · ');
      }
      if (ctx.kind === 'attack' && !latestCombat.current.encounter.attackRecords?.some(item => item.id === ctx.operationId)) {
        return toast('Este ataque ya no está en el encuentro.', 'gold');
      }
      recordUndo('modificador · ' + option.action.title, operationId);
      const updated = outcome.characters.find(character => character.id === modifierHero.id);
      updateCharacter(modifierHero.id, current => current === modifierHero ? updated : current);
      if (option.needsReaction) {
        setEncounter(prev => ({ ...prev, entries: prev.entries.map(item =>
          item.id === entry.id ? { ...item, reactionUsed: true } : item) }));
      }
      if (ctx.kind === 'attack' && nowSuccess && !ctx.success && hitTarget && nowDamage) {
        const attackerEntry = encounter.entries.find(item => item.charId === ctx.heroId);
        changeHp(hitTarget, -nowDamage, false, ctx.critical, attackerEntry?.id, null,
          { heroId: ctx.heroId, operationId });
      }
      if (ctx.kind === 'attack') {
        const record = attackRecord({ id:ctx.operationId, round:encounter.round, actor:heroById[ctx.heroId]?.name,
          weapon:ctx.label, target:hitTarget || {name:ctx.targetName}, natural:ctx.natural, total:newTotal,
          hit:nowSuccess, critical:ctx.critical, damage:nowDamage, detail:damageDetail });
        setEncounter(prev => ({ ...prev, attackRecords:prev.attackRecords.map(item =>
          item.id === ctx.operationId ? { ...record, title:item.title, round:item.round } : item) }));
      }
      const appliedEntry = { heroId: option.heroId, actionKey: option.actionKey, action: option.action.title };
      setQuickCheckResult(previous => previous ? { ...previous, total: newTotal, success: nowSuccess,
        damage: nowDamage ?? previous.damage } : previous);
      setQuickCheckContext(previous => previous ? { ...previous, total: newTotal, success: nowSuccess,
        damageApplied: nowDamage ?? previous.damageApplied, applied: [...previous.applied, appliedEntry] } : previous);
      const resultLabel = ctx.kind === 'attack' ? (nowSuccess ? 'Impacto' : 'Fallo') : (nowSuccess ? 'Éxito' : 'Fallo');
      addCombatLog(`${modifierHero.name} · ${option.action.title}: tirada ${modifier.before} ${signed(modifier.delta)} = ${newTotal} · ${resultLabel}`);
      toast(`${option.action.title}: ${signed(modifier.delta)} → ${newTotal} · ${resultLabel}`, nowSuccess ? 'heal' : 'gold');
    } finally {
      setQuickModifierBusy(false);
    }
  };

  const startGroupCheck = (event) => {
    event.preventDefault();
    if (!presentCharacters.length) {
      toast('No hay personajes presentes para solicitar la tirada', 'danger');
      return;
    }
    if (partyCheck?.request) {
      toast('Cierra la petición actual antes de iniciar otra', 'danger');
      return;
    }
    const skill = SKILLS.find((item) => item.key === groupCheckForm.skill) || SKILLS[0];
    const request = {
      kind: groupCheckForm.kind,
      skillKey: groupCheckForm.kind === 'skill' ? skill.key : null,
      ability: groupCheckForm.kind === 'save' ? groupCheckForm.ability : null,
      label: groupCheckForm.kind === 'skill' ? skill.name : `Salvación ${groupCheckForm.ability.toUpperCase()}`,
      dc: Math.max(1, Number(groupCheckForm.dc) || 10),
      characterIds: presentCharacters.map((character) => character.id),
      requestedAt: new Date().toISOString(),
    };
    requestPartyCheck(request);
    toast(`Petición enviada: ${request.label} CD ${request.dc}`, 'gold');
  };

  const rollRequestedGroupCheck = async () => {
    const request = partyCheck?.request;
    if (!request) return;
    const hero = presentCharacters.find((character) =>
      character.id === responseCharacterId && (request.characterIds || []).includes(character.id),
    ) || presentCharacters.find((character) => (request.characterIds || []).includes(character.id));
    if (!hero) {
      toast('No tienes un personaje presente para responder', 'danger');
      return;
    }
    if (partyCheck.results.some((result) => result.characterId === hero.id)) {
      toast('Esta ficha ya respondió a la petición', 'danger');
      return;
    }
    const skill = SKILLS.find((item) => item.key === request.skillKey);
    const bonus = request.kind === 'skill'
      ? skillTotal(hero, skill || SKILLS[0])
      : saveTotal(hero, request.ability);
    const checkKind = request.kind === 'skill' ? 'ability' : 'save';
    const { mode, autoFail } = effectiveRollMode(
      hero,
      checkKind,
      'normal',
      request.kind === 'save' ? request.ability : skill?.attr,
      request.kind === 'skill' ? skill?.key : null,
    );
    const roll = await requestDiceRoll({
      title: `${hero.name}: ${request.label}`,
      mode,
      dice: mode === 'normal' ? [20] : [20, 20],
    });
    if (!roll) return;
    const [first, secondRoll] = roll.rolls;
    const second = mode === 'normal' ? null : secondRoll;
    const natural = second === null
      ? first
      : mode === 'adv' ? Math.max(first, second) : Math.min(first, second);
    const total = effectiveD20Total(hero, natural + bonus);
    submitPartyCheckResult(request.id, {
      characterId: hero.id,
      characterName: hero.name,
      natural,
      total,
      success: !autoFail && total >= request.dc,
    });
    toast(`${hero.name}: ${total} vs CD ${request.dc}${autoFail ? ' · fallo automático' : ''}`, !autoFail && total >= request.dc ? 'heal' : 'danger');
  };

  const addNpc = async (event) => {
    event.preventDefault();
    const name = npcForm.name.trim();
    if (!name) {
      toast('Escribe un nombre para el monstruo o PNJ', 'danger');
      return;
    }
    if (npcForm.hp === '' || npcForm.ac === '') {
      toast('Completa los PG y la CA de la criatura.', 'danger');
      return;
    }
    const hp = Math.max(1, Number(npcForm.hp) || 1);
    const bonus = Number(npcForm.bonus) || 0;
    const initiativeRoll = await requestDiceRoll({
      title: `Iniciativa: ${name}`,
      dice: [20],
    });
    if (!initiativeRoll) return;
    const entry = {
      id: crypto.randomUUID(),
      kind: 'npc',
      name,
      initBonus: bonus,
      init: initiativeRoll.rolls[0] + bonus,
      hp,
      maxHp: hp,
      ac: Math.max(0, Number(npcForm.ac ?? 10)),
      side: npcForm.side || 'enemy',
      xp: Math.max(0, Number(npcForm.xp) || 0),
      atkName: npcForm.atkName?.trim() || 'Ataque',
      atkBonus: Number(npcForm.atkBonus) || 0,
      atkDmg: npcForm.atkDmg?.trim() || '1d6',
      profile: npcForm.profile && typeof npcForm.profile === 'object' ? npcForm.profile : {},
    };
    recordUndo(`añadir ${name}`);
    setEncounter((prev) => ({
      ...prev,
      entries: [...prev.entries, entry],
    }));
    setNpcForm({
      name: '',
      bonus: 0,
      hp: 10,
      ac: 12,
      xp: 50,
      atkName: 'Ataque',
      atkBonus: 4,
      atkDmg: '1d6+2',
      profile: {},
    });
    setEditingMonsterId('');
    toast(`${name} se unió al combate`, 'gold');
  };

  const saveMonsterToLibrary = () => {
    if (!canManageMonsterLibrary) return toast('Solo el DM puede guardar criaturas en el bestiario de esta campaña.', 'gold');
    const name = npcForm.name.trim();
    if (!name) return toast('Pon un nombre antes de guardar la criatura.', 'danger');
    if (npcForm.hp === '' || npcForm.ac === '') return toast('Completa los PG y la CA antes de guardar.', 'danger');
    const id = editingMonsterId || crypto.randomUUID();
    const template = {
      id, name, side: npcForm.side || 'enemy', bonus: Number(npcForm.bonus) || 0,
      hp: Math.max(1, Number(npcForm.hp) || 1), ac: Math.max(0, Number(npcForm.ac) || 0),
      xp: Math.max(0, Number(npcForm.xp) || 0), atkName: npcForm.atkName?.trim() || 'Ataque',
      atkBonus: Number(npcForm.atkBonus) || 0, atkDmg: npcForm.atkDmg?.trim() || '1d6',
      profile: npcForm.profile && typeof npcForm.profile === 'object' ? npcForm.profile : {},
      savedAt: new Date().toISOString(),
    };
    updatePrivateCampaignState((current) => ({
      monsterLibrary: saveMonsterTemplate(current.monsterLibrary, template),
    }));
    setEditingMonsterId(id);
    toast(editingMonsterId ? 'Ficha actualizada en tu bestiario.' : 'Criatura guardada en tu bestiario.', 'heal');
  };

  const deleteMonsterFromLibrary = (id) => {
    if (!canManageMonsterLibrary) return;
    updatePrivateCampaignState((current) => ({
      monsterLibrary: removeMonsterTemplate(current.monsterLibrary, id),
    }));
    if (editingMonsterId === id) setEditingMonsterId('');
    toast('Criatura quitada de tu bestiario.', 'gold');
  };

  const loadMonsterFromLibrary = (template) => {
    setNpcForm({ ...template, profile: template.profile || {} });
    setEditingMonsterId(template.id);
  };

  const removeEntry = (entry) => {
    if (entry.kind !== 'npc') return;
    recordUndo(`quitar ${entry.name}`);
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.filter((item) => item.id !== entry.id && item.lairOwner !== entry.id),
      activeId: prev.activeId === entry.id || prev.entries.some(e=>e.id===prev.activeId && e.lairOwner===entry.id)
        ? null : prev.activeId,
    }));
  };

  const resetEncounter = () => {
    if (encounter.granted?.length && !window.confirm('Ya repartiste premios en este encuentro. Reiniciar conserva esos premios en las fichas y empieza otro encuentro sin registrar el anterior en Crónica. ¿Reiniciar de todos modos?')) return;
    recordUndo('reiniciar combate');
    if (sharingForActiveCampaign) updateCampaignState({ combatTargets: {}, combatSession: newSession(campaignState.combatSession?.mode) });
    setEncounter((prev) => ({
      entries: resetEncounterEntries(prev.entries),
      activeId: null,
      round: 1,
      log: [],
    }));
    toast('Encuentro reiniciado: PNJ restaurados; PG y estados de héroes conservados', 'gold');
  };

  const toggleLiveTableSharing = () => {
    const next = !sharingForActiveCampaign;
    setSharingLiveTable(next);
    setSharingLiveTableCampaignId(campaignId);
    try {
      localStorage.setItem(`dd5e-share-live-table-${campaignId}`, String(next));
    } catch {
      toast('No se pudo guardar la preferencia de mesa compartida', 'danger');
    }
    if (!next) updateCampaignState({ liveTable: null, combatTargets: {}, combatSession: null });
    else updateCampaignState({ combatSession: newSession(campaignState.combatSession?.mode) });
  };

  const toggleTarget = (id) =>
    setSelectedTargets((ids) =>
      ids.includes(id) ? ids.filter((targetId) => targetId !== id) : [...ids, id],
    );

  const applyMassHp = (amount) => {
    if (selectedTargets.length === 0) {
      toast('Selecciona al menos un objetivo', 'danger');
      return;
    }
    if (!Number.isSafeInteger(amount) || !amount) return toast('Escribe una cantidad entera de PG mayor que cero.', 'danger');
    const operationId = recordUndo(amount < 0 ? 'daño masivo' : 'curación masiva');
    const credit = activeHero && creditTurn === creditKey ? { heroId: activeHero.id, operationId } : null;
    setCreditTurn(null);
    selectedTargets.forEach((id) => {
      const entry = encounter.entries.find((item) => item.id === id);
      if (entry) changeHp(entry, amount, false, false, null, massType, credit);
    });
  };

  const applyMassCondition = () => {
    if (selectedTargets.length === 0) {
      toast('Selecciona al menos un objetivo', 'danger');
      return;
    }
    const targets = targetsMissingCondition(sorted, selectedTargets, massCondition);
    if (!targets.length) return toast(`Todos los seleccionados ya tienen el estado «${massCondition}».`, 'gold');
    recordUndo(`estado masivo ${massCondition}`);
    targets.forEach(entry => toggleCondition(entry.id, massCondition, false));
    addCombatLog(`${massCondition} · ${targets.map(nameOf).join(', ')}`);
    toast(`Estado «${massCondition}» aplicado a ${targets.length} de ${selectedTargets.length}.`, 'gold');
  };

  const saveEncounterTemplate = () => {
    const name = encounterName;
    if (!name?.trim()) return;
    setSaveEncounterOpen(false);
    const template = {
      id: crypto.randomUUID(),
      name: name.trim(),
      environment: encounterEnv,
      savedAt: new Date().toISOString(),
      entries: encounter.entries
        .filter((entry) => entry.kind === 'npc' && !entry.reinforcementOf)
        .map(initialForm)
        .map((entry) => ({
          templateId:entry.id, lairOwner:entry.lairOwner,
          name: entry.name,
          hp: entry.maxHp,
          maxHp: entry.maxHp,
          ac: entry.ac,
          xp: entry.xp,
          companionOf: entry.companionOf,
          profile:entry.profile,
          speed:entry.speed,
          selectedAttackId:entry.selectedAttackId,
          attackInfo:entry.attackInfo,
          side: entry.side,
          lair: entry.lair,
          initBonus: entry.initBonus,
          atkName: entry.atkName,
          atkBonus: entry.atkBonus,
          atkDmg: entry.atkDmg,
        })),
    };
    setEncounterLibrary((items) => [template, ...items].slice(0, 30));
    toast(`Encuentro guardado: ${template.name}`, 'heal');
  };

  const loadEncounterTemplate = async (template) => {
    if (template.sceneRef?.encounterId && encounter.sceneRef?.encounterId === template.sceneRef.encounterId &&
      encounter.sceneRef?.bookId === template.sceneRef.bookId && encounter.sceneRef?.sceneId === template.sceneRef.sceneId) {
      toast('Este encuentro de escena ya se cargó en la mesa.', 'gold');
      return false;
    }
    const creatures=template.entries.map(entry=>({...entry,kind:'npc'}));
    const dice=creatures.filter(e=>!isLairAction(e)).map(()=>20);
    const roll = dice.length
      ? await requestDiceRoll({
          title: `Iniciativa: ${template.name}`,
          dice,
        })
      : { rolls: [] };
    if (!roll) return;
    const templateIds = template.entries.map(()=>crypto.randomUUID());
    let dieIndex=0;
    const entries = creatures.map((entry, index) => ({
      ...entry,
      id: templateIds[index],
      lairOwner: entry.lairOwner ? templateIds[template.entries.findIndex(e=>e.templateId===entry.lairOwner)] : undefined,
      ...(isLairAction(entry) ? {lair:true,ac:0,hp:1,maxHp:1,init:20,xp:0}
        : {init:roll.rolls[dieIndex++] + (Number(entry.initBonus) || 0)}),
      conditions: [],
      reactionUsed: false,
      effects: [],
    }));
    recordUndo(`cargar encuentro ${template.name}`);
    setEncounter((prev) => ({
      ...prev,
      entries: [...prev.entries, ...entries],
      sceneRef: template.sceneRef || null,
      log: [`R${prev.round} · Encuentro cargado: ${template.name}`, ...(prev.log || [])].slice(0, 35),
    }));
    if (template.environment) setEncounterEnv(template.environment);
    toast(`Encuentro cargado: ${template.name}`, 'gold');
    return true;
  };

  const adjustButtons = [-5, -1, 1, 5];

  const npcsInEncounter = useMemo(
    () => encounter.entries.filter(isEncounterEnemy),
    [encounter.entries],
  );
  const activeNpcs = useMemo(
    () => npcsInEncounter.filter((entry) => entry.hp > 0),
    [npcsInEncounter],
  );
  const activeNpcCount = activeNpcs.length;

  const defeatedXp = pendingXp(encounter.entries);
  const rememberRewards = rows => {
    const id = crypto.randomUUID();
    setEncounter(prev => ({
      ...prev, ...trackParticipation(prev, rows.map(row => row.id), id),
      granted: combineRewards(prev.granted, rows.map(row => ({ ...row, name: heroById[row.id]?.name }))),
    }));
  };
  const grantRewards = rows => {
    const awarded = [];
    for (const row of rows) {
      if (updateCharacter(row.id, hero => applyReward(hero, row))) awarded.push(row);
    }
    if (hasCoinReward(awarded)) playSound('coins');
  };
  const awardDefeatedXp = () => {
    if (!canFinish || !defeatedXp || !presentCharacters.length) return;
    recordUndo('repartir experiencia');
    const rows = splitRewards(presentCharacters, { xp: defeatedXp });
    grantRewards(rows);
    rememberRewards(rows);
    setEncounter(prev => ({
      ...prev, entries: prev.entries.map(e =>
        isEncounterEnemy(e) && e.hp === 0 && e.xp > 0 ? { ...e, xpClaimed: true } : e),
    }));
    toast(defeatedXp + ' PX repartidos entre ' + presentCharacters.length + ' personajes.', 'heal');
  };

  const finishEncounter = result => {
    if (!reviewing) return;
    const prior = campaignState.encounterResults || [];
    if (prior.some(item => item.id === result.id)) {
      setFinishing(null);
      toast('Este encuentro ya figura en Crónica.', 'danger');
      return;
    }
    const shared = sharingForActiveCampaign ? {
      combatSession: campaignState.combatSession, liveTable: campaignState.liveTable,
      combatTargets: campaignState.combatTargets || {},
    } : null;
    recordUndo('finalizar encuentro', result.id, { loot: lootForm, shared });
    grantRewards(result.rows);
    const summary = { ...result, ...(encounter.sceneRef ? { sceneRef: encounter.sceneRef } : {}), rows: combineRewards(encounter.granted,
      result.rows.map(row => ({ ...row, name: heroById[row.id]?.name }))) };
    const offers = result.items.map((name, index) => ({
      id: result.id + '-' + index, encounterId: result.id, name, status: 'open',
      interestedCharacterIds: [], createdAt: result.createdAt,
    }));
    if (sharingForActiveCampaign) toggleLiveTableSharing();
    updateCampaignState(current => ({
      encounterResults: [summary, ...(current.encounterResults || []).filter(item => item.id !== result.id)],
      ...(offers.length ? { lootOffers: [...offers, ...(current.lootOffers || [])] } : {}),
    }));
    setEncounter(closeEncounter(encounter));
    if (activeCampaign?.isRemote) toast('Sincronizando el cierre con la campaña…', 'gold');
    setTurnClock(null,'');
    setLootForm(emptyLoot);
    setSelectedTargets([]);
    setNpcTargetId('');
    setFinishing(null);
    setFocusMode(false);
    if (result.outcome === 'Victoria') {
      setVictoryId(summary.id);
      window.dispatchEvent(new CustomEvent('table-event', { detail: 'Victoria' }));
    }
    toast(result.outcome + ' · Resultado guardado en Mesa', 'heal');
  };

  const phase = combatPhase(encounter);
  const bestiary = useRef(null);
  useEffect(() => {
    if (!fromGuide || !bestiary.current) return;
    const frame = requestAnimationFrame(() => {
      if (!bestiary.current) return;
      bestiary.current.open = true;
      bestiary.current.querySelector('form')?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [fromGuide]);
  const toolMenu = useRef(null);
  useEffect(() => {
    const closeOutside = event => {
      const menu = toolMenu.current;
      if (menu?.open && !menu.contains(event.target)) menu.open = false;
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);
  const showHealthControls = Boolean(canChangeHp(activeEntry) || selectedTargets.length);
  const openBestiary = () => {
    setFocusMode(false);
    requestAnimationFrame(() => {
      if (!bestiary.current) return;
      bestiary.current.open = true;
      bestiary.current.querySelector('summary').focus({ preventScroll: true });
      bestiary.current.scrollIntoView({ block: 'start' });
    });
  };
  const actions = [
    { id: 'prepare', label: 'Preparar encuentro', icon: 'add_circle', run: openBestiary },
    { id: 'initiative', label: 'Tirar iniciativa', icon: 'casino', run: () => rollInitiative(), disabled: !turnOrder.length },
    { id: 'turn', label: 'Siguiente turno', icon: 'skip_next', run: () => stepTurn(1), disabled: !turnOrder.length },
    { id: 'finish', label: 'Finalizar encuentro', icon: 'flag', run: () => {
      if (timerRunning) setTurnClock({...pauseClock(turnTimer), reviewing:true});
      setFinishing(campaignId);
    }, disabled: !canFinish },
  ];
  const primary = actions.find(action => action.id === phase);
  const runPrimary = () => {
    if (phase === 'turn' && extraAttacks && !window.confirm('Todavía puedes atacar. ¿Pasar el turno?')) return;
    if (phase === 'turn' && activeHero && !activeEntry.actionUsed && !effectiveRollMode(activeHero, 'attack').cannotAct
        && !window.confirm('El personaje aún tiene su acción principal. ¿Pasar el turno?')) return;
    primary.run();
  };
  const primaryButton = (
    <button type="button" onClick={runPrimary} disabled={primary.disabled}
      className="action-button action-button--primary">
      <span className="hidden lg:inline-flex"><Icon name={primary.icon} size={18}/></span>{primary.label}
    </button>
  );

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-md py-sm sm:px-lg sm:py-md flex flex-wrap items-center justify-between gap-sm">
          <button onClick={goBack} disabled={playerView} title="Volver" className="flex min-h-11 items-center gap-sm text-left min-w-0 disabled:cursor-default">
            {!playerView && <Icon name="arrow_back" className="text-accent-gold" />}
            <div className="h-11 w-11 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0">
              <Icon name="swords" size={22} />
            </div>
            <div className="min-w-0">
              <h1 className="fantasy-title epic-heading font-display text-title-lg text-text-primary truncate sm:text-headline-lg">
                Mesa de Combate
              </h1>
              <p className="text-body-sm text-text-secondary truncate">
                {!playerView && phase === 'finish' ? (campaignState.progression === 'milestones' ? 'Revisar recompensas' : `Ronda ${encounter.round} · ${defeatedXp} PX pendientes`) :
                  sorted.length
                    ? `Ronda ${encounter.round} · ${sorted.length} ${sorted.length === 1 ? 'combatiente' : 'combatientes'}`
                    : 'Sin combatientes'}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-xs">
            <details ref={toolMenu} className="group relative" onBlur={event => {
              if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
            }} onKeyDown={event => {
              if (event.key === 'Escape') {
                event.currentTarget.open = false;
                event.currentTarget.querySelector('summary').focus();
              }
            }}>
              <summary className="action-button action-button--quiet cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                <Icon name="tune" size={16} />
                <span>Herramientas de mesa</span>
                <Icon name="expand_more" size={16} />
              </summary>
              <div className="absolute left-0 sm:left-auto sm:right-0 top-full z-40 mt-xs grid max-h-[60dvh] w-64 max-w-[85vw] overflow-y-auto gap-xxs rounded-lg border border-outline/50 bg-surface-1 p-xs shadow-xl"
                onClick={event => { if (event.target.closest('button')) event.currentTarget.closest('details').open = false; }}>
                {!playerView && <>
                  <span className="px-sm pt-xs text-label-sm text-text-muted">Encuentro</span>
                  {turnOrder.length > 0 && <button type="button" onClick={() => stepTurn(-1)}
                    className="action-button action-button--quiet w-full justify-start text-left">
                    <Icon name="skip_previous" size={16}/>Turno anterior
                  </button>}
                  {actions.filter(action => action !== primary && !action.disabled).map(action =>
                    <button key={action.id} type="button" onClick={action.run} className="action-button action-button--quiet w-full justify-start text-left">
                      <Icon name={action.icon} size={16}/>{action.id === 'prepare' ? 'Bestiario y PNJ' : action.label}
                    </button>
                  )}
                  {canFinish && campaignState.progression !== 'milestones' && defeatedXp > 0 && presentCharacters.length > 0 &&
                    <button type="button" onClick={awardDefeatedXp} className="action-button action-button--positive w-full justify-start text-left">
                      <Icon name="trending_up" size={16}/>Repartir {defeatedXp} PX sin finalizar
                    </button>}
                  <button type="button" onClick={resetEncounter} className="action-button action-button--danger w-full justify-start text-left">
                    <Icon name="restart_alt" size={16}/>Reiniciar encuentro
                  </button>
                  <span className="mx-sm border-t border-outline/30 pt-sm text-label-sm text-text-muted">Vista y herramientas</span>
                  <button type="button" aria-pressed={focusMode} onClick={() => setFocusMode((v) => !v)} className="action-button action-button--toggle w-full justify-start text-left">
                    <Icon name="fullscreen" size={16} />
                    <span>{focusMode ? 'Salir del modo enfoque' : 'Activar modo enfoque'}</span>
                  </button>
                  <button type="button" onClick={togglePlayerView} className="action-button action-button--quiet w-full justify-start text-left">
                    <Icon name="visibility" size={16} />
                    <span>Vista para jugadores</span>
                  </button>
                  {activeCampaign?.role !== 'member' && <button type="button" onClick={event => {
                    event.currentTarget.closest('details')?.removeAttribute('open');
                    toggleLiveTableSharing();
                  }} aria-pressed={sharingForActiveCampaign} className="action-button action-button--toggle w-full justify-start text-left">
                    <Icon name="cast" size={16} />
                    <span>{sharingForActiveCampaign ? 'Dejar de compartir combate' : 'Compartir combate'}</span>
                  </button>}
                  <div className="mx-sm border-t border-outline/30" />
                </>}
                <button type="button" onClick={() => { setRulesQuery(''); setRulesOpen(true); }} className="action-button action-button--quiet w-full justify-start text-left">
                  <Icon name="menu_book" size={16} />
                  <span>Compendio de reglas 5e</span>
                </button>
              </div>
            </details>
            {!playerView && <button
              type="button"
              onClick={undoLastAction}
              disabled={!undoCount}
              aria-label={`Deshacer última acción${undoCount ? ` (${undoCount} disponibles)` : ''}`}
              title="Deshacer última acción"
              className="action-button action-button--quiet action-button--icon hidden lg:inline-flex"
            >
              <Icon name="undo" size={16} />
            </button>}
            {!playerView && <div className="hidden lg:flex">{primaryButton}</div>}
          </div>
        </div>
      </header>

      <main
        className="combat-page max-w-[1440px] mx-auto px-md py-md pb-24 page-enter sm:px-lg sm:py-lg"
        data-turn-kind={activeEntry?.kind || 'idle'}
      >
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'loading' && (
          <p className="mb-md rounded-lg border border-outline/30 bg-surface-1 p-sm text-body-sm text-text-secondary" role="status">
            <Icon name="progress_activity" size={17} className="mr-xs inline motion-safe:animate-spin text-accent-gold" />
            Revisando tus fichas asignadas…
          </p>
        )}
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'error' && (
          <div className="mb-md flex flex-col gap-xs rounded-lg border border-semantic-warning/35 bg-semantic-warning/10 p-sm sm:flex-row sm:items-center sm:justify-between" role="alert">
            <p className="text-body-sm text-text-secondary">{characterAssignmentView.error}</p>
            <button type="button" onClick={() => {
              setCharacterAssignmentView((current) => ({ ...current, status: 'loading' }));
              setCharacterAssignmentRetry((current) => current + 1);
            }} className="min-h-11 shrink-0 rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold">Reintentar</button>
          </div>
        )}
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'ready' && presentCharacters.length === 0 && (
          <p className="mb-md rounded-lg border border-accent-gold/30 bg-surface-1 p-md text-body-sm text-text-secondary" role="status">
            El DM todavía no te asigna una ficha para este encuentro. Puedes pedírselo desde Grupo en la mesa.
          </p>
        )}
        {activeCampaign?.isRemote && activeCampaign.role === 'member' && assignmentStatus === 'unavailable' && (
          <p className="mb-md rounded-lg border border-semantic-warning/30 bg-semantic-warning/10 p-sm text-label-sm text-text-secondary" role="status">
            Las asignaciones no están disponibles en esta campaña; se conserva el acceso anterior a sus fichas.
          </p>
        )}
        {!playerView && <PlayGuide topic="combat"/>}
        {canFinish && sceneEncounter && (
          <section className="mb-md grid gap-sm rounded-lg border-ornate bg-surface-1 p-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Desde el director · {sceneEncounter.name}</h2>
            <p className="text-body-sm">Se añadirán a la mesa actual al tirar iniciativa. Revisa los valores antes de continuar.</p>
            <ul className="text-label-sm text-text-secondary">
              {sceneEncounter.entries.map((enemy, i) => <li key={i}>{enemy.name} · CA {enemy.ac} · {enemy.hp} PG · {enemy.xp} PX · Ataque {signed(enemy.atkBonus)} · Daño {enemy.atkDmg}</li>)}
            </ul>
            <EncounterBalance heroes={presentCharacters} enemies={[...activeNpcs, ...sceneEncounter.entries]} />
            <div className="flex flex-wrap gap-sm">
              <button type="button" disabled={sceneEncounterLoading}
                className="action-button action-button--primary disabled:cursor-wait"
                onClick={async () => {
                  if (sceneEncounterLock.current) return;
                  sceneEncounterLock.current = true;
                  setSceneEncounterLoading(true);
                  try {
                    if (await loadEncounterTemplate(sceneEncounter)) dismissSceneEncounter();
                  } catch {
                    toast('No se pudo añadir el encuentro. La mesa no se modificó; puedes volver a intentarlo.', 'danger');
                  } finally {
                    sceneEncounterLock.current = false;
                    setSceneEncounterLoading(false);
                  }
                }}>
                {sceneEncounterLoading ? 'Preparando iniciativa…' : 'Revisar y añadir a la mesa'}
              </button>
              <button type="button" className="action-button action-button--quiet" onClick={dismissSceneEncounter}>Descartar propuesta</button>
            </div>
          </section>
        )}
        {!playerView && campaignState.camp && <Camp dm heroes={presentCharacters}/>}
        {playerView ? <SharedMap table={liveTableSnapshot}/> : <DmTools key={campaignId} entries={sorted} active={activeEntry}
          heroes={presentCharacters} selectArea={setSelectedTargets} setQuick={setQuickCheckForm} quick={quickCheckForm}
          heroId={npcTargetId} setHero={setNpcTargetId} addLog={addCombatLog} save={rollConcentration}
          offerReaction={offerReaction} session={sharingForActiveCampaign ? campaignState.combatSession : null}
          {...{encounter,heroById,nameOf,setEncounter,recordUndo,setCover,strike,changeHp,toggleCondition,mapSignal,onSignal}}/>}
        {canFinish && victory && <Victory result={victory} onDismiss={() => setVictoryId(null)} />}
        {reviewing && <EncounterResults encounter={encounter} heroes={characters} present={presentCharacters}
          milestones={campaignState.progression === 'milestones'} loot={lootForm} onCancel={() => {
            if (turnTimer?.reviewing && turnSeconds) setTurnClock(startClock(60,turnSeconds));
            setFinishing(null);
          }} onConfirm={finishEncounter}
          busy={sharingForActiveCampaign && Object.keys(campaignState.combatSession?.reservations || {}).length > 0} />}
        {!playerView && <LastAttack record={encounter.attackRecords?.[0]}/>}
        {!playerView && sharingForActiveCampaign && campaignState.combatSession && campaignState.liveTable &&
          campaignState.liveTable.turnId === (encounter.turnId || '') && (
          <CombatDirector key={campaignState.combatSession.id} heroes={heroById} entries={sorted} terrain={encounter.terrain}
            setEncounter={setEncounter} recordUndo={recordUndo} changeHp={changeHp}
            stepTurn={stepTurn} initiative={rollInitiative} near={DISTANCES[0]}
            receiptIds={encounter.receipts || []} dcById={encounter.privateDC || {}} attackRecords={encounter.attackRecords} />
        )}
        {playerView && (
          <div className="mb-md flex flex-col gap-xs rounded-lg border border-semantic-magic/40 bg-semantic-magic/10 px-sm py-sm sm:flex-row sm:items-center sm:justify-between sm:gap-sm sm:px-md">
            <div className="flex min-w-0 items-start gap-sm">
              <Icon name="visibility_off" size={16} className="text-semantic-magic" />
              <span className="min-w-0 text-label-sm text-text-primary font-semibold">
                Vista para jugadores: se ocultan acciones privadas del DM y notas ocultas.
              </span>
            </div>
            <button type="button" onClick={() => setPlayerView(false)} className="action-button action-button--quiet self-start text-semantic-magic hover:bg-semantic-magic/10 sm:self-auto">
              Volver al DM
            </button>
          </div>
        )}
        {playerView && beginnerMode && (
          <div className="mb-md">
            <BeginnerTip
              title={activeHero ? `Tu turno: ${nameOf(activeEntry)}` : 'Cómo participar en este turno'}
              action={activeHero
                ? { label: 'Abrir hoja de personaje', onClick: () => navigate(`/hoja/${activeHero.id}`) }
                : undefined}
            >
              {needsDeathSave(activeHero) ? 'Tira una salvación contra muerte al empezar tu turno. Acuerda con el DM quién la registra para no contarla dos veces.'
                : activeHero?.hp.current === 0 ? 'Estás estable a 0 PG. Espera a recuperar PG para actuar.'
                : 'Cuenta qué quieres intentar. Si el DM pide una tirada, pulsa el bonificador correspondiente en tu ficha.'}
            </BeginnerTip>
            <div className="mt-xs flex justify-end">
              <BeginnerModeToggle />
            </div>
          </div>
        )}
        {playerView && (
          <section
            aria-labelledby="mobile-turn-mode-title"
            className="mb-md rounded-xl border border-accent-gold/45 bg-surface-1 p-md lg:hidden"
          >
            <div className="flex items-start justify-between gap-sm">
              <div className="flex min-w-0 items-start gap-sm">
                <Icon
                  name={activeHero ? 'bolt' : activeEntry ? 'visibility' : 'hourglass_top'}
                  size={20}
                  className="mt-0.5 shrink-0 text-accent-gold"
                />
                <div className="min-w-0">
                  <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">
                    Modo de turno · Ronda {encounter.round}
                  </p>
                  <h2 id="mobile-turn-mode-title" className="mt-0.5 text-title-md font-semibold text-text-primary">
                    {activeHero
                      ? `Turno de ${activeHero.name}`
                      : isLairAction(activeEntry) ? 'Turno de la guarida' : activeEntry
                        ? 'Turno del enemigo'
                        : 'Esperando el primer turno'}
                  </h2>
                </div>
              </div>
              {activeEntry && playerDisplaySettings.showInitiative && (
                <span className="shrink-0 rounded bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                  Inic. {activeEntry.init}
                </span>
              )}
            </div>
            {activeHero ? (
              <>
                <p className="mt-sm text-body-sm text-text-secondary">
                  Elige una acción en tu ficha. El DM lleva el orden y confirma cuándo termina tu turno.
                </p>
                <TurnBudget hero={activeHero} entry={activeEntry} className="mt-sm" />
                <button
                  type="button"
                  onClick={() => navigate(`/hoja/${activeHero.id}?turno=1`)}
                  className="mt-md inline-flex min-h-12 w-full items-center justify-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
                  aria-label={`Abrir turno rápido de ${activeHero.name}`}
                >
                  <Icon name="play_arrow" size={18} />
                  Resolver una acción
                </button>
              </>
            ) : (
              <p className="mt-sm text-body-sm text-text-secondary">
                {isLairAction(activeEntry) ? 'El DM resolverá la acción de guarida.' : activeEntry
                  ? 'El DM resolverá la acción del enemigo.'
                  : 'Cuando el DM tire iniciativa, aparecerán aquí el personaje activo y sus opciones.'}
              </p>
            )}
          </section>
        )}
        {playerView && (
          <section className="mb-md rounded-lg border border-accent-gold/40 bg-surface-1 p-md">
            {partyCheck?.request ? (
              <>
                <h2 className="epic-heading text-title-md text-accent-gold">Tirada solicitada: {partyCheck.request.label}</h2>
                <p className="mt-xs text-body-sm text-text-secondary">CD {partyCheck.request.dc} · Elige tu ficha y tira una vez.</p>
                <div className="mt-sm grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-xs">
                  <select
                    value={responseCharacterId}
                    onChange={(event) => setGroupRollCharacterId(event.target.value)}
                    aria-label="Personaje que responde a la tirada grupal"
                    className="min-h-11 px-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  >
                    {requestedCharacters.map((character) => <option key={character.id} value={character.id}>{character.name}</option>)}
                  </select>
                  <button
                    type="button"
                    onClick={rollRequestedGroupCheck}
                    disabled={!responseCharacterId || partyCheck.results.some((result) => result.characterId === responseCharacterId)}
                    className="min-h-11 px-md rounded bg-accent-gold text-on-accent-gold font-semibold disabled:opacity-50"
                  >
                    {partyCheck.results.some((result) => result.characterId === responseCharacterId)
                      ? 'Tirada enviada'
                      : 'Tirar ahora'}
                  </button>
                </div>
                <p className="mt-sm text-label-sm text-text-secondary">
                  Respuestas: {partyCheck.results.length}/{partyCheck.request.characterIds.length}
                </p>
              </>
            ) : (
              <p className="text-body-sm text-text-secondary">No hay tiradas grupales pendientes.</p>
            )}
          </section>
        )}
        {sorted.length > 0 && (
          <section className="mb-md rounded-lg border border-outline/30 bg-surface-1 p-sm sm:p-md" aria-label="Próximos turnos" aria-live="polite">
            <div className="mb-xs flex items-center justify-between gap-sm">
              <h2 className="text-label-lg font-semibold text-accent-gold">Orden de turnos</h2>
              <div className="flex items-center gap-xs">
                {!playerView && beginnerMode && (
                  <BeginnerTip compact title="Cómo dirigir los turnos">
                    Añade enemigos con «Preparar encuentro». Usa «Tirar iniciativa» para ordenar los turnos y «Siguiente turno» para avanzar. Puedes finalizar antes desde «Herramientas de mesa».
                  </BeginnerTip>
                )}
                <span className="text-label-sm text-text-muted">{turnOrder.length} {turnOrder.length === 1 ? 'combatiente' : 'combatientes'} con turno</span>
              </div>
            </div>
            <div className="turn-carousel" role="group" aria-label="Carrusel de turnos">
              {turnOrder.map((entry, index) => {
                const isActive = entry.id === encounter.activeId;
                const isNext = entry.id === nextEntry?.id;
                const offset = activeIndex >= 0 ? index - activeIndex : index;
                const depth = Math.abs(offset);
                const isHidden = depth > 2;
                const label = isActive ? 'Actuando' : isNext ? 'Siguiente' : `Turno ${index + 1}`;
                const visibleName = playerView && entry.kind === 'npc' ? (isLairAction(entry) ? 'Guarida' : 'Enemigo') : nameOf(entry);
                const hero = entry.kind === 'hero' ? heroById[entry.charId] : null;
                const showInitiative = !playerView || playerDisplaySettings.showInitiative;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    disabled={playerView || isActive}
                    aria-current={isActive ? 'true' : undefined}
                    aria-label={`${label}: ${visibleName}`}
                    tabIndex={isHidden ? -1 : undefined}
                    aria-hidden={isHidden ? 'true' : undefined}
                    onClick={() => setActive(entry.id)}
                    style={{
                      '--offset': offset,
                      '--depth': Math.min(depth, 3),
                      zIndex: 20 - depth,
                      ...(isHidden ? { opacity: 0, pointerEvents: 'none' } : null),
                    }}
                    className={`turn-carousel-card min-h-16 w-40 rounded px-sm py-xs text-left ${
                      isActive
                        ? 'is-active bg-accent-gold/15 border border-accent-gold/40'
                        : 'bg-surface-2 border-subtle'
                    }`}
                  >
                    <span className="flex items-center gap-xs">
                      <CombatantPortrait
                        entry={entry}
                        hero={hero}
                        name={visibleName}
                        size="sm"
                        concealed={playerView}
                      />
                      <span className="min-w-0">
                        <span className="block text-label-sm text-text-muted">{label}</span>
                        <span className="block truncate text-body-sm font-semibold text-text-primary">
                          {visibleName}
                        </span>
                        {showInitiative && (
                          <span className="block text-label-sm text-text-secondary tabular-data">
                            Inic. {entry.init}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {!playerView && fallenEntries.length > 0 && (
              <div className="fallen-strip" role="group" aria-label="Caídos en el combate">
                <span className="fallen-strip-title">Caídos</span>
                <ul className="fallen-strip-list">
                  {fallenEntries.map((entry) => (
                    <li key={entry.id}>
                      <span className="fallen-mark" aria-hidden="true">†</span>
                      <span className="fallen-name">{nameOf(entry)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!playerView && favoriteChecks.length > 0 && (
              <details className="mt-xs rounded bg-surface-2 border-subtle p-sm lg:hidden">
                <summary className="min-h-11 flex items-center justify-between gap-xs text-label-sm text-accent-gold font-semibold">
                  <span>Acciones favoritas</span>
                  <span>{favoriteChecks.length}</span>
                </summary>
                <div className="mt-xs flex flex-col gap-xs">
                  <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                    Personaje
                    <select
                      value={quickActorId}
                      onChange={(event) => setQuickCheckForm((form) => ({ ...form, actorId: event.target.value }))}
                      className="min-h-11 px-sm rounded bg-surface-1 border-subtle text-body-sm text-text-primary"
                    >
                      {presentCharacters.map((hero) => <option key={hero.id} value={hero.id}>{hero.name}</option>)}
                    </select>
                  </label>
                  {favoriteChecks.some((favorite) => favorite.kind === 'attack') && (
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Objetivo de ataque
                      <select
                        value={quickCheckForm.targetId}
                        onChange={(event) => setQuickCheckForm((form) => ({ ...form, targetId: event.target.value }))}
                        className="min-h-11 px-sm rounded bg-surface-1 border-subtle text-body-sm text-text-primary"
                      >
                        <option value="">Elige objetivo</option>
                        {sorted
                          .filter((entry) => canChangeHp(entry) && (entry.kind === 'npc' || entry.charId !== quickActorId))
                          .map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)}</option>)}
                      </select>
                    </label>
                  )}
                  <div className="flex flex-wrap gap-xs">
                    {favoriteChecks.map((favorite) => (
                      <button
                        key={favorite.id}
                        type="button"
                        onClick={() => runFavoriteCheck(favorite)}
                        disabled={favorite.kind === 'attack' && !quickCheckForm.targetId}
                        className="min-h-11 px-sm rounded bg-surface-1 border-subtle text-label-sm text-text-primary disabled:opacity-40"
                      >
                        {favorite.name}
                      </button>
                    ))}
                  </div>
                </div>
              </details>
            )}
            {!playerView && activeEntry && (
              <>
                {beginnerMode && (
                  <p className="mt-xs text-label-sm text-text-secondary" aria-live="polite">
                    {remainingTurnActions.length
                      ? `Te queda${remainingTurnActions.length === 1 ? '' : 'n'}: ${remainingTurnActions.join(', ')}.`
                      : 'Ya usaste las opciones de este turno.'}
                  </p>
                )}
                <div className="mt-xs grid grid-cols-4 gap-xs lg:hidden">
                  {[
                    ['actionUsed', 'Acción'],
                    ['bonusActionUsed', 'Extra'],
                    ['movementUsed', 'Mover'],
                  ].map(([field, label]) => (
                    <button
                      key={field}
                      type="button"
                      aria-pressed={Boolean(activeEntry[field])}
                      onClick={() => toggleTurnAction(activeEntry.id, field)}
                      className={`min-h-11 rounded border px-1 text-label-sm font-semibold ${
                        activeEntry[field]
                          ? 'bg-accent-gold/20 border-accent-gold/50 text-accent-gold'
                          : 'bg-surface-2 border-subtle text-text-secondary'
                      }`}
                    >
                      {activeEntry[field] ? `✓ ${label}` : label}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={Boolean(activeEntry.reactionUsed)}
                    onClick={() => toggleReaction(activeEntry.id)}
                    className={`min-h-11 rounded border px-1 text-label-sm font-semibold ${
                      activeEntry.reactionUsed
                        ? 'bg-accent-gold/20 border-accent-gold/50 text-accent-gold'
                        : 'bg-surface-2 border-subtle text-text-secondary'
                    }`}
                  >
                    {activeEntry.reactionUsed ? '✓ Reacción' : 'Reacción'}
                  </button>
                </div>
                <details className="mt-xs rounded bg-surface-2 border-subtle p-sm lg:hidden">
                  <summary className="min-h-11 flex items-center justify-between gap-xs text-label-sm text-accent-gold font-semibold">
                    <span>Cierre de turno</span>
                    <span>{activeChecklistDone}/{turnChecklistItems.length}</span>
                  </summary>
                  <div className="flex flex-col">
                    {turnChecklistItems.map((item) => (
                      <label key={item.id} className="flex min-h-11 items-center gap-sm text-label-sm text-text-secondary">
                        <input
                          type="checkbox"
                          checked={checkedTurnSteps.includes(item.id)}
                          onChange={() => toggleChecklistItem(item.id)}
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                </details>
              </>
            )}
            {activeNpcCount > 0 && !playerView && (
              <div className="mt-xs lg:hidden">
                <EncounterBalance heroes={presentCharacters} enemies={activeNpcs} />
              </div>
            )}
            {playerView && activeEntry?.kind === 'hero' && activeHero && (
              <TurnBudget hero={activeHero} entry={activeEntry} className="hidden lg:block mt-sm" />
            )}
          </section>
        )}
        {!playerView && (
          <details className="mb-md rounded-lg border border-outline/30 bg-surface-1 p-sm sm:p-md">
            <summary className="min-h-11 flex cursor-pointer items-center justify-between gap-sm text-label-lg font-semibold text-accent-gold">
              <span>Recursos y formación</span>
              <span className="text-label-sm text-text-muted">{presentCharacters.length} presentes</span>
            </summary>
            <div className="mt-sm flex flex-col gap-md">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-sm">
                {presentCharacters.map((hero) => {
                  const slots = Object.entries(hero.slots || {}).filter(([, values]) => Array.isArray(values) && values.length);
                  const resources = hero.resources || [];
                  return (
                    <article key={hero.id} className="rounded bg-surface-2 border-subtle p-sm">
                      <div className="mb-xs flex items-center justify-between gap-xs">
                        <strong className="truncate text-body-sm text-text-primary">{hero.name}</strong>
                        <button
                          type="button"
                          onClick={() => navigate(`/hoja/${hero.id}`)}
                          className="min-h-11 px-sm text-label-sm text-accent-gold"
                        >
                          Hoja
                        </button>
                      </div>
                      {slots.length > 0 && (
                        <div className="flex flex-col gap-xs">
                          {slots.map(([level, values]) => {
                            const available = values.filter(Boolean).length;
                            return (
                              <div key={level} className="flex min-h-11 items-center justify-between gap-xs border-t border-outline/20">
                                <span className="text-label-sm text-semantic-magic">
                                  Ranuras Nv. {level}: <AnimatedValue value={available}>{available}</AnimatedValue>/{values.length}
                                </span>
                                <div className="flex gap-xs">
                                  <button
                                    type="button"
                                    disabled={available === 0}
                                    onClick={() => adjustSpellSlot(hero, level, -1)}
                                    aria-label={`Gastar ranura de nivel ${level} de ${hero.name}`}
                                    className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary disabled:opacity-40"
                                  >−</button>
                                  <button
                                    type="button"
                                    disabled={available === values.length}
                                    onClick={() => adjustSpellSlot(hero, level, 1)}
                                    aria-label={`Recuperar ranura de nivel ${level} de ${hero.name}`}
                                    className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary disabled:opacity-40"
                                  >+</button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      {resources.length > 0 && (
                        <div className="mt-xs flex flex-col gap-xs">
                          {resources.map((resource, index) => (
                            <div key={`${resource.name}-${index}`} className="flex min-h-11 items-center justify-between gap-xs border-t border-outline/20">
                              <span className="min-w-0 text-label-sm text-text-secondary truncate">
                                {resource.name} · {resource.current}/{resource.max}
                              </span>
                              <div className="flex gap-xs">
                                <button
                                  type="button"
                                  disabled={resource.current <= 0}
                                  onClick={() => adjustCharacterResource(hero, index, -1)}
                                  aria-label={`Gastar ${resource.name} de ${hero.name}`}
                                  className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary disabled:opacity-40"
                                >−</button>
                                <button
                                  type="button"
                                  disabled={resource.current >= resource.max}
                                  onClick={() => adjustCharacterResource(hero, index, 1)}
                                  aria-label={`Recuperar ${resource.name} de ${hero.name}`}
                                  className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary disabled:opacity-40"
                                >+</button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {slots.length === 0 && resources.length === 0 && (
                        <p className="text-label-sm text-text-muted">Sin recursos limitados registrados.</p>
                      )}
                    </article>
                  );
                })}
              </div>
              <div className="rounded bg-surface-2 border-subtle p-sm">
                <h3 className="mb-xs text-label-lg font-semibold text-accent-gold">Formación para efectos de área</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                  {['Vanguardia', 'Centro', 'Retaguardia'].map((order) => {
                    const members = presentCharacters.filter((hero) => (hero.marchOrder || 'Centro') === order);
                    return (
                      <div key={order} className="rounded bg-surface-1 p-sm">
                        <strong className="block text-label-sm text-text-primary">{order} · {members.length}</strong>
                        <span className="block truncate text-label-sm text-text-secondary">
                          {members.length ? members.map((hero) => hero.name).join(', ') : 'Sin personajes'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </details>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <section
            aria-label="Orden de iniciativa"
            className={`${focusMode ? 'lg:col-span-12' : 'lg:col-span-8'} combat-table flex flex-col gap-md`}
          >
            {sorted.length === 0 ? (
              <div className="bg-surface-1 border-2 border-dashed border-outline/60 rounded-lg p-xl text-center flex flex-col items-center gap-sm">
                <Icon name="groups" size={36} className="text-text-secondary" />
                <p className="text-body-md text-text-secondary">
                  El encuentro todavía no tiene combatientes. Usa «Preparar encuentro» para añadir héroes o criaturas.
                </p>
              </div>
            ) : (
              sorted.map((entry, index) => {
                if (isLairAction(entry)) {
                  const active = entry.id===activeEntry?.id;
                  const available = turnOrder.includes(entry);
                  return <article key={entry.id} className="flex flex-wrap items-center gap-sm rounded-lg border border-accent-gold/30 bg-surface-1 p-md">
                    <Icon name="castle" size={26} className="text-accent-gold"/>
                    <div className="min-w-0 flex-1">
                      <h3 className="epic-heading text-accent-gold">{playerView ? 'Acción de guarida' : entry.name}</h3>
                      <p className="text-label-sm text-text-secondary">
                        {(!playerView || playerDisplaySettings.showInitiative) && 'Iniciativa '+entry.init+' · '}
                        {!available ? 'Inactiva' : active ? (entry.actionUsed ? 'Resuelta' : 'Turno actual') : 'Escenario'}
                      </p>
                    </div>
                    {!playerView && <>
                      {available && !active && <button className="min-h-11 px-sm text-body-sm text-accent-gold" onClick={()=>setActive(entry.id)}>Activar turno</button>}
                      <button className="min-h-11 px-sm text-body-sm text-text-secondary" onClick={()=>removeEntry(entry)}>Retirar guarida</button>
                    </>}
                  </article>;
                }
                const hero = entry.kind === 'hero' ? heroById[entry.charId] : null;
                if (entry.kind === 'hero' && !hero) return null;
                const playerTargetNames = entry.kind === 'npc' && visibleOnMap(liveTableSnapshot?.map, entry.id)
                  ? Object.entries(playerCombatTargets)
                    .filter(([characterId, targetId]) => targetId === entry.id && heroById[characterId])
                    .map(([characterId]) => heroById[characterId].name)
                  : [];
                const squadKey = entry.kind === 'npc'
                  ? entry.squadKey || entry.name.replace(/\s+\(\d+\)$/, '')
                  : null;
                const squadCount = squadKey
                  ? encounter.entries.filter((candidate) =>
                    candidate.kind === 'npc' &&
                    (candidate.squadKey || candidate.name.replace(/\s+\(\d+\)$/, '')) === squadKey,
                  ).length
                  : 0;
                const active = entry.id === activeEntry?.id;
                const activeConditions = entry.conditions || [];
                const isCardFlipped = flippedCombatantId === entry.id;
                const flipLabel = isCardFlipped
                  ? 'Volver a la tarjeta'
                  : playerView
                    ? 'Ver estados'
                    : 'Ver detalles';
                const cardName = playerView && entry.kind === 'npc' ? 'Enemigo' : nameOf(entry);
                const visibleEffectCount =
                  activeConditions.length +
                  (!playerView ? (entry.effects || []).length : 0) +
                  (hero?.concentration &&
                  !activeConditions.includes('Concentración') &&
                  (!playerView || playerDisplaySettings.showConditions) ? 1 : 0);
                const current = hero ? effectiveCurrentHp(hero) : entry.hp;
                const max = hero ? effectiveMaxHp(hero) : entry.maxHp;
                const pct = max ? Math.max(0, Math.min(100, Math.round((current / max) * 100))) : 0;
                const isFallen = current === 0 && (!playerView || hero || playerDisplaySettings.showHealth);
                const boss = !playerView && bossTitle(entry, encounter.entries);

                return (
                  <article
                    key={entry.id}
                    className={`combatant-card-perspective combat-card relative overflow-hidden bg-surface-1 rounded-lg p-sm sm:p-md border transition-colors ${
                      active ? 'border-accent-gold turn-pulse' : 'border-subtle'
                    }${isFallen ? ' is-fallen' : ''}${boss ? ' boss-card' : ''}`}
                  >
                    {isFallen && <span className="fallen-stamp" aria-hidden="true">Cayó</span>}
                    {(!playerView || playerDisplaySettings.showConditions) && (
                      <div className="mb-sm flex items-center justify-end gap-xs">
                        {boss && <div className="boss-title epic-heading">
                          <Icon name="military_tech" size={22} fill />{boss}
                        </div>}
                        <button
                          type="button"
                          onClick={() => {
                            setCombatantCardAnimationId(entry.id);
                            setFlippedCombatantId(isCardFlipped ? null : entry.id);
                          }}
                          aria-pressed={isCardFlipped}
                          aria-label={flipLabel}
                          className="inline-flex min-h-11 items-center gap-xs rounded border border-accent-gold/40 bg-accent-gold/10 px-sm text-label-sm font-semibold text-accent-gold hover:bg-accent-gold/20"
                        >
                          <Icon
                            name="flip"
                            size={16}
                            className={`transition-transform duration-300 ${isCardFlipped ? 'rotate-180' : ''}`}
                          />
                          <span>{flipLabel}</span>
                        </button>
                      </div>
                    )}
                    {isCardFlipped ? (
                    <div
                      data-side="back"
                      className={`combatant-card-face ${
                        combatantCardAnimationId === entry.id ? 'combatant-card-face--animated' : ''
                      }`}
                    >
                      <CardPanel title="Iniciativa y PG" label={`Iniciativa y puntos de golpe de ${cardName}`}>
                    <div className="flex items-center gap-md">
                      {!playerView && <button
                        type="button"
                        onClick={() => toggleTarget(entry.id)}
                        aria-pressed={selectedTargets.includes(entry.id)}
                        aria-label={`${selectedTargets.includes(entry.id) ? 'Quitar' : 'Seleccionar'} a ${nameOf(entry)} para acciones masivas`}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                          selectedTargets.includes(entry.id)
                            ? 'bg-accent-gold border-accent-gold text-on-accent-gold'
                            : 'bg-surface-2 border-outline/50 text-text-muted hover:border-accent-gold/60'
                        }`}
                        title="Seleccionar objetivo"
                      >
                        <Icon name={selectedTargets.includes(entry.id) ? 'check' : 'group'} size={14} />
                      </button>}
                      {playerView && !playerDisplaySettings.showInitiative ? (
                        <span className="w-8 h-8 rounded-lg flex items-center justify-center bg-surface-2 border-subtle text-text-muted shrink-0">·</span>
                      ) : <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-stat text-stat-lg tabular-data shrink-0 ${
                          active
                            ? 'bg-accent-gold text-on-accent-gold'
                            : 'bg-surface-2 border-subtle text-text-secondary'
                        }`}
                      >
                        {index + 1}
                      </span>}

                      <CombatantPortrait
                        entry={entry}
                        hero={hero}
                        name={nameOf(entry)}
                        size="md"
                        concealed={playerView}
                      />

                      <button
                        onClick={() => { if (!playerView) setActive(entry.id); }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="flex items-center gap-sm flex-wrap">
                          <span className="combatant-name epic-heading text-title-md text-text-primary truncate">
                            {playerView && entry.kind === 'npc' ? 'Enemigo' : nameOf(entry)}
                          </span>
                          <CombatantStatusPill
                            active={active}
                            isNext={entry.id === nextEntry?.id}
                            fallen={current === 0}
                          />
                          {hero?.concentration && (!playerView || playerDisplaySettings.showConditions) && (
                            <span className="px-sm py-0.5 rounded-full bg-semantic-magic/20 border border-semantic-magic/50 text-semantic-magic text-label-sm font-semibold">
                              Conc: {hero.concentration}
                            </span>
                          )}
                          {!playerView && playerTargetNames.length > 0 && (
                            <span className="px-sm py-0.5 rounded-full bg-accent-gold/15 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold">
                              Objetivo de {playerTargetNames.join(', ')}
                            </span>
                          )}
                        </span>
                        <span className="text-label-sm text-text-secondary truncate block">
                          {playerView && entry.kind === 'npc'
                            ? 'Enemigo'
                            : entry.kind === 'hero' ? hero.classLine : entry.lair ? 'Escenario' : entry.companionOf ? 'Compañero' : SIDES[entry.side] || 'Enemigo'}
                          {!playerView && (entry.cover || 0) > 0 && (
                            <span className="text-accent-gold font-semibold"> (+{entry.cover} cob.)</span>
                          )}
                        </span>
                      </button>

                      {playerView ? (
                        playerDisplaySettings.showInitiative && (
                          <div className="flex flex-col items-center shrink-0">
                            <span className="text-label-sm text-text-secondary uppercase">Inic.</span>
                            <span className="font-stat text-stat-lg text-accent-gold tabular-data">{entry.init}</span>
                          </div>
                        )
                      ) : (
                        <div className="flex flex-col items-center gap-xs shrink-0">
                          <span className="text-label-sm text-text-secondary uppercase">Inic</span>
                          <input
                            type="number"
                            value={entry.init}
                            onChange={(e) => setInit(entry.id, e.target.value)}
                            aria-label={`Iniciativa de ${nameOf(entry)}`}
                            className="inline-editable w-14 text-center text-stat-lg text-accent-gold tabular-data p-0"
                          />
                          <button
                            onClick={() => rollOneInitiative(entry.id)}
                            aria-label={`Tirar iniciativa de ${nameOf(entry)}`}
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
                          >
                            <Icon name="casino" size={14} />
                          </button>
                        </div>
                      )}
                    </div>

                    {playerView && entry.kind === 'npc' && !playerDisplaySettings.showHealth ? (
                      <p className="mt-sm text-label-sm text-text-secondary">Vitalidad oculta</p>
                    ) : (
                    <div className="mt-sm flex flex-wrap items-center gap-sm">
                      <div className="flex-1 min-w-[160px]">
                        <div className="flex items-center justify-between text-label-sm mb-xs">
                          <span className="text-text-secondary">PG</span>
                          {entry.kind === 'npc' && playerView ? (
                            <span className="text-text-primary font-semibold">
                              {pct === 0 ? 'Caído' : pct < 25 ? 'Crítico' : pct < 50 ? 'Malherido' : pct < 100 ? 'Herido' : 'Ileso'}
                            </span>
                          ) : (
                            <span className="tabular-data text-text-primary font-semibold">
                              {current} / {max}
                              {hero && (hero.hp.temp || 0) > 0 && (
                                <span className="ml-1 text-semantic-hp">+{hero.hp.temp} temp</span>
                              )}
                            </span>
                          )}
                        </div>
                        <div
                          className="w-full h-2 bg-surface-2 rounded-full overflow-hidden"
                          role="progressbar"
                          aria-valuemin="0"
                          aria-valuemax={entry.kind === 'npc' && playerView ? undefined : max}
                          aria-valuenow={entry.kind === 'npc' && playerView ? undefined : current}
                        >
                          <LifeFill value={entry.kind === 'npc' && playerView ? null : current}
                            pct={entry.kind === 'npc' && playerView ? (pct === 0 ? 0 : 100) : hero ? hpPct(hero) : pct}
                            tone={hero ? hpBarClass(hero) : hpToneClass(pct)} />
                        </div>
                      </div>

                      {!playerView && <div className="flex items-center gap-xs">
                        {adjustButtons.map((amount) => (
                          <button
                            key={amount}
                            onClick={() => changeHp(entry, amount)}
                            aria-label={`${amount > 0 ? 'Curar' : 'Dañar'} ${Math.abs(amount)} PG a ${nameOf(entry)}`}
                            className={`px-sm py-xs rounded text-label-sm font-semibold tabular-data ${
                              amount > 0
                                ? 'bg-semantic-hp/15 text-semantic-hp border border-semantic-hp/40'
                                : 'bg-semantic-danger/15 text-semantic-danger border border-semantic-danger/40'
                            }`}
                          >
                            {amount > 0 ? `+${amount}` : amount}
                          </button>
                        ))}
                      </div>}

                      {!playerView && entry.kind === 'hero' ? (
                        <button
                          onClick={() => navigate(`/hoja/${hero.id}`)}
                          className="px-sm py-xs rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                        >
                          Hoja
                        </button>
                      ) : !playerView ? (
                        <div className="flex items-center gap-xs">
                          {squadCount > 1 && <button
                            type="button"
                            onClick={() => selectNpcSquad(entry)}
                            aria-label={`Seleccionar escuadrón ${entry.name} (${squadCount})`}
                            title={`Seleccionar los ${squadCount} enemigos del escuadrón`}
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
                          >
                            <Icon name="groups" size={14} />
                          </button>}
                          <button
                            onClick={() => duplicateNpc(entry)}
                            aria-label={`Duplicar ${entry.name}`}
                            title="Duplicar PNJ"
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
                          >
                            <Icon name="content_copy" size={14} />
                          </button>
                          <button
                            onClick={() => removeEntry(entry)}
                            aria-label={`Quitar a ${entry.name} del combate`}
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-semantic-danger flex items-center justify-center"
                          >
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                    )}

                      </CardPanel>

                      <div className="mt-sm flex flex-col gap-sm">
                      <div className="w-full min-w-0">
                        {(!playerView || playerDisplaySettings.showConditions) && (
                          <CardPanel
                            title={
                              <>
                                <Icon name="warning" size={15} className="text-semantic-warning" />
                                Estados
                              </>
                            }
                            aside={
                              <span className="rounded-full bg-surface-2 px-sm py-0.5 text-label-sm text-text-secondary">
                                {activeConditions.length} activos
                              </span>
                            }
                            label={`Estados de ${playerView && entry.kind === 'npc' ? 'enemigo' : nameOf(entry)}`}
                          >
                            {playerView ? (
                              <ConditionChange changeKey={activeConditions.join('|')} className="flex flex-wrap gap-xs">
                                {activeConditions.length ? activeConditions.map((condition) => (
                                  <button
                                    key={condition}
                                    type="button"
                                    onClick={() => { setRulesQuery(condition); setRulesOpen(true); }}
                                    className="inline-flex min-h-11 items-center gap-xs rounded-full border border-semantic-warning/50 bg-semantic-warning/10 px-sm text-label-sm font-semibold text-semantic-warning"
                                  >
                                    <Icon name={CONDITION_ICONS[condition] || 'warning'} size={14} />
                                    {condition}
                                    <Icon name="info_outline" size={14} />
                                  </button>
                                )) : (
                                  <span className="text-label-sm text-text-muted">Sin estados activos</span>
                                )}
                              </ConditionChange>
                            ) : (
                              <ConditionChange changeKey={activeConditions.join('|')} className="grid gap-sm sm:grid-cols-2">
                                {CONDITION_GROUPS.map((group) => (
                                  <div key={group.label} className="rounded-md border border-outline/20 bg-surface-1/60 p-sm">
                                    <h4 className="mb-xs text-label-sm font-semibold text-text-secondary">{group.label}</h4>
                                    <div className="flex flex-wrap gap-xs">
                                      {group.conditions.map((condition) => {
                                        const has = activeConditions.includes(condition);
                                        return (
                                          <span key={condition} className="inline-flex items-center gap-0.5">
                                            <button
                                              type="button"
                                              onClick={() => toggleCondition(entry.id, condition)}
                                              aria-pressed={has}
                                              aria-label={`${has ? 'Quitar' : 'Aplicar'} estado ${condition}`}
                                              className={`inline-flex min-h-11 items-center gap-xs rounded-full border px-sm text-label-sm transition-colors ${
                                                has
                                                  ? 'border-semantic-warning/60 bg-semantic-warning/15 font-semibold text-semantic-warning'
                                                  : 'border-outline/30 bg-surface-2/60 text-text-muted hover:border-accent-gold/50 hover:text-text-primary'
                                              }`}
                                            >
                                              <Icon name={CONDITION_ICONS[condition] || 'warning'} size={14} />
                                              {condition}
                                            </button>
                                            {has && (
                                              <button
                                                type="button"
                                                onClick={() => { setRulesQuery(condition); setRulesOpen(true); }}
                                                aria-label={`Ver regla de ${condition}`}
                                                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full text-text-muted hover:text-accent-gold"
                                              >
                                                <Icon name="info_outline" size={14} />
                                              </button>
                                            )}
                                          </span>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ))}
                              </ConditionChange>
                            )}
                          </CardPanel>
                        )}
                      </div>

                      <div className="grid items-start gap-sm sm:grid-cols-2">
                      <CardPanel title="Cobertura y reacción" label={`Cobertura y reacción de ${cardName}`}>
                        {!playerView && (
                        <div className="flex flex-wrap items-center gap-1">
                          {[0, 2, 5].map((cov) => (
                          <button
                            key={cov}
                            type="button"
                            onClick={() => setCover(entry.id, cov)}
                            title={cov === 0 ? 'Sin cobertura' : cov === 2 ? 'Cobertura media (+2 CA)' : 'Cobertura tres cuartos (+5 CA)'}
                            className={`px-1.5 py-0.5 rounded text-label-sm tabular-data ${
                              (entry.cover || 0) === cov
                                ? 'bg-accent-gold/20 border border-accent-gold text-accent-gold font-semibold'
                                : 'bg-surface-2/60 border border-outline/30 text-text-muted hover:text-text-primary'
                            }`}
                          >
                            {cov === 0 ? 'Cob:0' : `+${cov}`}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => toggleInitAdv(entry.id)}
                          title="Ventaja en Iniciativa"
                          className={`px-1.5 py-0.5 rounded text-label-sm ${
                            initiativeAdvantage(entry)
                              ? 'bg-semantic-hp/20 border border-semantic-hp text-semantic-hp font-semibold'
                              : 'bg-surface-2/60 border border-outline/30 text-text-muted hover:text-text-primary'
                          }`}
                        >
                          V.Inic
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleReaction(entry.id)}
                          title="Reacción (1/ronda, se recupera al inicio de tu turno)"
                          className={`px-1.5 py-0.5 rounded text-label-sm ${
                            entry.reactionUsed
                              ? 'bg-semantic-danger/15 border border-semantic-danger/50 text-semantic-danger line-through'
                              : 'bg-surface-2/60 border border-outline/30 text-text-secondary hover:text-accent-gold'
                          }`}
                        >
                          Reacc.
                        </button>
                        <button
                          type="button"
                          onClick={() => cycleDistance(entry.id)}
                          title="Distancia aproximada (clic para cambiar)"
                          className="px-1.5 py-0.5 rounded bg-surface-2/60 border border-outline/30 text-label-sm text-accent-gold"
                        >
                          {entry.distance || DISTANCES[0]}
                        </button>
                        </div>
                      )}

                      {(!playerView || playerDisplaySettings.showConditions) &&
                        (activeConditions.includes('Paralizado') ||
                          activeConditions.includes('Inconsciente')) && (
                        <span className="px-2 py-0.5 rounded bg-semantic-danger/20 border border-semantic-danger/50 text-semantic-danger text-label-sm font-semibold">
                          Crítico ≤1,5 m · Falla FUE/DES
                        </span>
                      )}
                      {(!playerView || playerDisplaySettings.showConditions) &&
                        activeConditions.includes('Derribado') && (
                        <span className="px-2 py-0.5 rounded bg-semantic-warning/15 border border-semantic-warning/40 text-semantic-warning text-label-sm">
                          Vent. CaC / Desv. Dist.
                        </span>
                      )}
                      {!playerView && (entry.effects || []).map((effect) => (
                        <span key={effect.id} className="px-2 py-0.5 rounded bg-semantic-magic/15 border border-semantic-magic/40 text-semantic-magic text-label-sm">
                          {effect.name} · {effect.remainingTurns} t.
                        </span>
                      ))}

                      </CardPanel>

                      <CardPanel title="Ataque" label={`Ataque de ${cardName}`}>
                      {!playerView && hero && (hero.attacks || []).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {hero.attacks.slice(0, 2).map((atk, idx) => (
                            <button
                              key={`${atk.name}-${idx}`}
                              type="button"
                              onClick={() => rollCombatAttack(hero.name, atk.name, getAttackBonus(hero, atk), attackDamage(hero, entry, atk).formula, null, null, false, attackCriticalMinimum(hero, atk))}
                              className="px-2 py-0.5 rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                            >
                              {atk.name} ({signed(getAttackBonus(hero, atk))})
                            </button>
                          ))}
                        </div>
                      )}

                      {!playerView && entry.kind === 'npc' && selectedWeapon(entry).damage && (
                        <div className="flex flex-wrap items-end gap-sm">
                          {active && (
                            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                              <span>Objetivo del turno</span>
                              <select
                                value={npcTarget?.id || ''}
                                onChange={(event) => setNpcTargetId(event.target.value)}
                                aria-label={`Objetivo del ataque de ${entry.name}`}
                                className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                              >
                                <option value="">Selecciona un personaje</option>
                                {presentCharacters.map((character) => (
                                  <option key={character.id} value={character.id}>
                                    {character.name} · 🛡 CA {character.ac}
                                  </option>
                                ))}
                              </select>
                            </label>
                          )}
                          <button
                            type="button"
                            disabled={entry.hp <= 0 || (active && (!npcTarget || entry.actionUsed))}
                            onClick={() => strike(entry,active ? npcTarget : null)}
                            className="px-2 py-0.5 rounded bg-surface-2 border border-semantic-danger/40 text-semantic-danger text-label-sm font-semibold hover:bg-semantic-danger/15 disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {weaponLabel(entry)}
                            {active && ` → ${npcTarget?.name || 'elige objetivo'}`}
                          </button>
                        </div>
                      )}

                      {hero && hero.companion?.name && (
                        <button
                          type="button"
                          onClick={async () => {
                            const initiativeRoll = await requestDiceRoll({
                              title: `Iniciativa: ${hero.companion.name}`,
                              dice: [20],
                            });
                            if (!initiativeRoll) return;
                            setEncounter((prev) => ({
                              ...prev,
                              entries: [
                                ...prev.entries,
                                {
                                  id: crypto.randomUUID(),
                                  kind: 'npc',
                                  name: hero.companion.name,
                                  companionOf: hero.id,
                                  init: effectiveD20Total(hero.companion, initiativeRoll.rolls[0] + mod(hero.stats.des)),
                                  initBonus: mod(hero.stats.des),
                                  hp: hero.companion.hp ?? 1,
                                  maxHp: hero.companion.maxHp ?? 1,
                                  ac: hero.companion.ac ?? 11,
                                  xp: 0,
                                },
                              ],
                            }));
                            toast(`${hero.companion.name} se unió al combate`, 'gold');
                          }}
                          className="px-2 py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                        >
                          + {hero.companion.name}
                        </button>
                      )}

                      {hero && hero.hp.current === 0 && (
                        <div className="flex items-center gap-sm text-label-sm">
                          <span className="text-semantic-hp font-semibold">Éxitos</span>
                          <div className="flex items-center gap-1">
                            {[0, 1, 2].map((idx) => (
                              <button
                                key={`ok-${idx}`}
                                type="button"
                                onClick={() => toggleDeathSave(hero, 'ok', idx)}
                                aria-label={`Salvación contra muerte éxito ${idx + 1}`}
                                disabled={!needsDeathSave(hero)}
                                className={`w-3.5 h-3.5 rounded-full border ${
                                  (hero.deathSaves?.ok || 0) > idx
                                    ? 'bg-semantic-hp border-semantic-hp'
                                    : 'border-outline/60 bg-surface-2'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-semantic-danger font-semibold">Fallos</span>
                          <div className="flex items-center gap-1">
                            {[0, 1, 2].map((idx) => (
                              <button
                                key={`fail-${idx}`}
                                type="button"
                                onClick={() => toggleDeathSave(hero, 'fail', idx)}
                                aria-label={`Salvación contra muerte fallo ${idx + 1}`}
                                disabled={!needsDeathSave(hero)}
                                className={`w-3.5 h-3.5 rounded-full border ${
                                  (hero.deathSaves?.fail || 0) > idx
                                    ? 'bg-semantic-danger border-semantic-danger'
                                    : 'border-outline/60 bg-surface-2'
                                }`}
                              />
                            ))}
                          </div>
                          {hero.dead || hero.deathSaves?.dead ? (
                            <span className="font-semibold text-semantic-danger">Muerto</span>
                          ) : hero.deathSaves?.stable ? (
                            <span className="font-semibold text-semantic-hp">Estable</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => rollDeathSave(hero)}
                              className="min-h-8 rounded bg-surface-2 px-sm text-text-primary hover:bg-surface-hover"
                            >
                              Tirar d20
                            </button>
                          )}
                        </div>
                      )}
                      </CardPanel>
                      </div>
                    </div>
                    </div>
                    ) : (
                    <div
                      data-side="front"
                      className={`combatant-card-face ${
                        combatantCardAnimationId === entry.id ? 'combatant-card-face--animated' : ''
                      }`}
                    >
                      <div className="grid gap-md sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-stretch">
                        <div data-wounds={!playerView && pct < 50 ? (pct ? 'low' : 'down') : undefined} className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-lg border border-accent-gold/35 bg-surface-2/50 shadow-[inset_0_0_36px_var(--panel-shadow)] sm:aspect-square sm:w-60 sm:shrink-0">
                          <CombatantPortrait
                            entry={entry}
                            hero={hero}
                            name={nameOf(entry)}
                            size="fill"
                            concealed={playerView}
                          />
                          <span className="absolute left-sm top-sm rounded-md border border-accent-gold/35 bg-surface-1/95 px-sm py-0.5 font-stat text-label-sm text-accent-gold">
                            {playerView && !playerDisplaySettings.showInitiative ? '·' : `#${index + 1}`}
                          </span>
                          {!playerView && (
                            <button
                              type="button"
                              onClick={() => toggleTarget(entry.id)}
                              aria-pressed={selectedTargets.includes(entry.id)}
                              aria-label={`${selectedTargets.includes(entry.id) ? 'Quitar' : 'Seleccionar'} a ${nameOf(entry)} para acciones masivas`}
                              title="Seleccionar objetivo"
                              className={`absolute right-sm top-sm inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border transition-colors ${
                                selectedTargets.includes(entry.id)
                                  ? 'border-accent-gold bg-accent-gold text-on-accent-gold'
                                  : 'border-outline/50 bg-surface-1/90 text-text-muted hover:border-accent-gold/60'
                              }`}
                            >
                              <Icon name={selectedTargets.includes(entry.id) ? 'check' : 'group'} size={16} />
                            </button>
                          )}
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-center gap-sm">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-xs">
                              <button
                                type="button"
                                onClick={() => { if (!playerView) setActive(entry.id); }}
                                className="combatant-name epic-heading min-w-0 text-left text-title-md text-text-primary sm:text-title-lg"
                              >
                                {cardName}
                              </button>
                              <CombatantStatusPill
                                active={active}
                                isNext={entry.id === nextEntry?.id}
                                fallen={current === 0}
                              />
                              {!playerView && (
                                <span className="rounded-full border border-outline/40 bg-surface-2 px-sm py-0.5 text-label-sm text-text-secondary">
                                  <span className="text-text-muted">Inic.</span> <strong className="font-stat text-accent-gold">{entry.init}</strong>
                                </span>
                              )}
                            </div>
                            <p className="flex flex-wrap items-center gap-1 text-label-sm text-text-secondary">
                              <span>
                                {playerView && entry.kind === 'npc'
                                  ? 'Enemigo'
                                  : entry.kind === 'hero' ? hero.classLine : entry.lair ? 'Escenario' : entry.companionOf ? 'Compañero' : SIDES[entry.side] || 'Enemigo'}
                              </span>
                              {!(playerView && entry.kind === 'npc') && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <ArmorShield
                                    value={(entry.kind === 'hero' ? hero.ac : entry.ac) + (entry.cover || 0)}
                                    showLabel={false}
                                    className="h-7 w-[1.4rem]"
                                  />
                                </>
                              )}
                            </p>
                          </div>

                          <div className="rounded-md border border-outline/30 bg-surface-2/55 p-sm">
                            <div className="min-w-0">
                              {playerView && entry.kind === 'npc' && !playerDisplaySettings.showHealth ? (
                                <p className="text-label-sm text-text-secondary">Vitalidad oculta</p>
                              ) : (
                                <>
                                  <div className="mb-xs flex items-center justify-between gap-xs text-label-sm">
                                    <span className="inline-flex items-center gap-xs text-text-secondary"><Icon name="favorite" size={14} className="text-semantic-hp" />PG</span>
                                    {entry.kind === 'npc' && playerView ? (
                                      <span className="font-semibold text-text-primary">
                                        {pct === 0 ? 'Caído' : pct < 25 ? 'Crítico' : pct < 50 ? 'Malherido' : pct < 100 ? 'Herido' : 'Ileso'}
                                      </span>
                                    ) : (
                                      <span className="tabular-data font-semibold text-text-primary">
                                        {current} / {max}
                                        {hero && (hero.hp.temp || 0) > 0 && (
                                          <span className="ml-1 text-semantic-hp">+{hero.hp.temp} temp</span>
                                        )}
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
                                    role="progressbar"
                                    aria-label={`Vitalidad de ${cardName}`}
                                    aria-valuemin={0}
                                    aria-valuemax={entry.kind === 'npc' && playerView ? undefined : max}
                                    aria-valuenow={entry.kind === 'npc' && playerView ? undefined : current}
                                  >
                                    <LifeFill value={entry.kind === 'npc' && playerView ? null : current}
                                      pct={entry.kind === 'npc' && playerView ? (pct === 0 ? 0 : 100) : hero ? hpPct(hero) : pct}
                                      tone={hero ? hpBarClass(hero) : hpToneClass(pct)} />
                                  </div>
                                  {!playerView && canChangeHp(entry) &&
                                    <HealthAdjustment key={`${campaignId}-${entry.id}-${encounter.turnId}`}
                                      name={cardName} onChange={amount => changeHp(entry, amount)} />}
                                </>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-xs border-t border-outline/20 pt-sm">
                            {hero?.concentration && (!playerView || playerDisplaySettings.showConditions) && (
                              <span className="inline-flex items-center gap-xs rounded-full border border-semantic-magic/50 bg-semantic-magic/15 px-sm py-0.5 text-label-sm font-semibold text-semantic-magic">
                                <Icon name="psychology" size={14} />
                                Concentración
                              </span>
                            )}
                            {(!playerView || playerDisplaySettings.showConditions) && visibleEffectCount > 0 && (
                              <span className="inline-flex items-center gap-xs rounded-full border border-semantic-warning/40 bg-semantic-warning/10 px-sm py-0.5 text-label-sm font-semibold text-semantic-warning">
                                <Icon name="warning" size={14} />
                                {visibleEffectCount} {visibleEffectCount === 1 ? 'estado' : 'estados'}
                              </span>
                            )}
                            {!playerView && playerTargetNames.length > 0 && (
                              <span className="text-label-sm text-accent-gold">
                                Objetivo de {playerTargetNames.join(', ')}
                              </span>
                            )}
                            {!playerView && entry.kind === 'hero' && (
                              <button
                                type="button"
                                onClick={() => navigate(`/hoja/${hero.id}`)}
                                className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 px-sm text-label-sm text-text-secondary hover:text-accent-gold"
                              >
                                <Icon name="person" size={16} />
                                Abrir ficha
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                    )}
                  </article>
                );
              })
            )}
          </section>

          {!playerView && <aside className={`${focusMode ? 'hidden' : 'flex'} min-w-0 flex-col gap-md self-start lg:sticky lg:top-28 lg:col-span-4`}>
            <section className="bg-surface-1 border-ornate rounded-lg p-md flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <h2 className="epic-heading text-title-md text-text-primary">
                  {activeEntry ? 'Turno actual' : sorted.length ? 'Iniciativa pendiente' : 'Encuentro sin iniciar'}
                </h2>
                {sorted.length > 0 && <span className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-secondary tabular-data">
                  Ronda {encounter.round}
                </span>}
              </div>
              {activeEntry && !isLairAction(activeEntry) && (
                <ol aria-label="Flujo de resolución del turno" className="grid grid-cols-2 gap-1 text-label-sm sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
                  {[
                    ['1. Objetivo', selectedTargets.length > 0 || Boolean(npcTarget)],
                    ['2. Tirada', Boolean(activeEntry.actionUsed)],
                    ['3. Daño', Boolean(activeEntry.pendingImpact || activeEntry.actionUsed)],
                    ['4. Fin turno', Boolean(activeEntry.actionUsed && activeEntry.movementUsed)],
                  ].map(([stepLabel, done]) => (
                    <li key={stepLabel} className={`rounded border px-xs py-1 text-center ${
                      done ? 'border-accent-gold/50 bg-accent-gold/10 text-accent-gold font-semibold' : 'border-outline/30 bg-surface-2 text-text-secondary'
                    }`}>
                      {stepLabel}
                    </li>
                  ))}
                </ol>
              )}
              {isLairAction(activeEntry) ? (
                <div className="rounded-lg border border-accent-gold/30 bg-surface-2 p-md">
                  <h3 className="epic-heading text-accent-gold">{activeEntry.name}</h3>
                  <p className="text-body-sm text-text-secondary">{extraAttacks ? 'Todavía puedes atacar' : activeEntry.actionUsed ? 'Acción resuelta' :
                    activeEntry.lairOwner ? 'Resuelve la acción en Monstruos.' : 'Resuelve el efecto de la guarida y avanza el turno.'}</p>
                </div>
              ) : activeEntry ? (
                <div
                  key={`${encounter.round}:${activeEntry.id}`}
                  className={`combat-turn-arrive relative overflow-hidden rounded-lg border border-accent-gold/45 bg-surface-2 p-sm shadow-[inset_0_1px_0_var(--surface-sheen)] ${
                    activeHp === 0 ? 'is-fallen' : ''
                  }`}
                >
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-transparent via-accent-gold/80 to-transparent" />
                  {activeHp === 0 && (
                    <span className="fallen-stamp combat-turn-stamp" aria-hidden="true">Cayó</span>
                  )}
                  <div className="flex items-center gap-sm pt-xs">
                    <div className="relative shrink-0 rounded-lg border border-accent-gold/30 bg-surface-1 p-xs shadow-inner">
                      <CombatantPortrait
                        entry={activeEntry}
                        hero={activeHero}
                        name={nameOf(activeEntry)}
                        size="lg"
                      />
                      <span className="absolute -left-2 -top-2 rounded-full border border-accent-gold/35 bg-surface-1 px-xs py-0.5 text-label-sm font-bold text-accent-gold">#{activeIndex + 1}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-xs">
                        <span className="rounded-full bg-semantic-hp/15 px-sm py-0.5 text-label-sm font-semibold text-semantic-hp">Actuando</span>
                        <span className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">Inic. {activeEntry.init}</span>
                      </div>
                      <h3 className="truncate text-title-md font-semibold text-text-primary">
                        <span className="combatant-name">{nameOf(activeEntry)}</span>
                      </h3>
                      <p className="flex items-center gap-1 truncate text-label-sm text-text-secondary">
                        <span className="truncate">{activeHero?.classLine || bossTitle(activeEntry, encounter.entries) || 'Monstruo o PNJ'}</span>
                        <span aria-hidden="true">·</span>
                        <ArmorShield
                          value={activeHero?.ac ?? activeEntry.ac}
                          showLabel={false}
                          className="h-7 w-[1.4rem]"
                        />
                      </p>
                    </div>
                  </div>
                  <div className="mt-md rounded-md border border-outline/30 bg-surface-1/70 p-sm">
                    <div className="mb-xs flex items-center justify-between gap-xs text-label-sm">
                      <span className="inline-flex items-center gap-xs text-text-secondary"><Icon name="favorite" size={14} className="text-semantic-hp" />Puntos de golpe</span>
                      <span className={`tabular-data font-semibold ${activeHp === 0 ? 'text-semantic-danger' : 'text-text-primary'}`}>
                        {activeHp} / {activeMaxHp}
                      </span>
                    </div>
                    <div
                      className="h-2 overflow-hidden rounded-full bg-surface-1"
                      role="progressbar"
                      aria-label={`Puntos de golpe de ${nameOf(activeEntry)}`}
                      aria-valuemin={0}
                      aria-valuemax={activeMaxHp}
                      aria-valuenow={activeHp}
                    >
                      <LifeFill value={activeHp} pct={activeHpPct} tone={activeHero ? hpBarClass(activeHero) : hpToneClass(activeHpPct)} />
                    </div>
                  </div>
                  {activeConditions.length > 0 && (
                    <div className="mt-sm flex flex-wrap gap-xs" aria-label="Estados actuales">
                      {activeConditions.slice(0, 3).map((condition) => (
                        <span
                          key={condition}
                          className="rounded-full border border-semantic-warning/35 bg-semantic-warning/10 px-sm py-0.5 text-label-sm text-semantic-warning"
                        >
                          {condition}
                        </span>
                      ))}
                      {activeConditions.length > 3 && (
                        <span className="px-xs py-0.5 text-label-sm text-text-muted">
                          +{activeConditions.length - 3}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <p className="rounded-lg border-subtle bg-surface-2 p-sm text-body-sm leading-relaxed text-text-secondary">
                  {sorted.length > 0
                    ? 'Tira iniciativa o elige un combatiente para destacar el turno activo.'
                    : 'Añade héroes o criaturas y tira iniciativa para comenzar el encuentro.'}
                </p>
              )}
              {activeEntry && (
                <>
                  {!playerView && pendingImpactEntries.length > 0 && (
                    <div
                      role="alert"
                      className="flex flex-wrap items-center justify-between gap-xs rounded border border-semantic-warning/50 bg-semantic-warning/10 p-sm text-label-sm"
                    >
                      <span className="text-text-primary">
                        <strong>Cambio de turno bloqueado:</strong> impacto pendiente en{' '}
                        {pendingImpactEntries.map(nameOf).join(', ')}. Resuélvelo para avanzar.
                      </span>
                      <button
                        type="button"
                        onClick={focusPendingImpact}
                        className="min-h-11 rounded border border-semantic-warning/50 bg-surface-1 px-sm font-semibold text-accent-gold hover:bg-surface-2"
                      >
                        Ir al impacto pendiente
                      </button>
                    </div>
                  )}
                  <div className="rounded bg-surface-2 border-subtle p-sm" aria-live="polite">
                    <strong className="block text-label-sm text-accent-gold mb-xs">Antes de pasar turno</strong>
                    {activeTurnReminders.length ? (
                      <ul className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        {activeTurnReminders.map((reminder) => <li key={reminder}>• {reminder}</li>)}
                      </ul>
                    ) : <p className="text-label-sm text-text-secondary">Sin alertas: revisa acciones, movimiento y reacción.</p>}
                  </div>
                  <div className="rounded bg-surface-2 border-subtle p-sm">
                    <div className="mb-xs flex items-center justify-between gap-xs">
                      <strong className="text-label-sm text-accent-gold">Cierre de turno</strong>
                      <span className="text-label-sm text-text-muted">{activeChecklistDone}/{turnChecklistItems.length}</span>
                    </div>
                    <div className="flex flex-col">
                      {turnChecklistItems.map((item) => (
                        <label key={item.id} className="flex min-h-11 items-center gap-sm text-label-sm text-text-secondary">
                          <input
                            type="checkbox"
                            checked={checkedTurnSteps.includes(item.id)}
                            onChange={() => toggleChecklistItem(item.id)}
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {canChangeHp(activeEntry) && (
                <div className={`${selectedTargets.length ? 'grid' : 'hidden lg:grid'} grid-cols-2 gap-xs`}>
                  <button
                    type="button"
                    onClick={() => changeHp(activeEntry, -1)}
                    className="min-h-11 rounded bg-semantic-danger/15 border border-semantic-danger/40 text-semantic-danger text-label-sm font-semibold"
                  >
                    -1 PG
                  </button>
                  <button
                    type="button"
                    onClick={() => changeHp(activeEntry, 1)}
                    className="min-h-11 rounded bg-semantic-hp/15 border border-semantic-hp/40 text-semantic-hp text-label-sm font-semibold"
                  >
                    +1 PG
                  </button>
                </div>
              )}
              {activeEntry && (
                <div className="hidden lg:grid grid-cols-2 xl:grid-cols-4 gap-xs">
                  {[
                    ['actionUsed', 'Acción'],
                    ['bonusActionUsed', 'Adicional'],
                    ['movementUsed', 'Movimiento'],
                  ].map(([field, label]) => (
                    <button
                      key={field}
                      type="button"
                      aria-pressed={Boolean(activeEntry[field])}
                      onClick={() => toggleTurnAction(activeEntry.id, field)}
                      className={`min-h-11 rounded border px-xs text-label-sm font-semibold ${
                        activeEntry[field]
                          ? 'bg-accent-gold/20 border-accent-gold/50 text-accent-gold'
                          : 'bg-surface-2 border-subtle text-text-secondary'
                      }`}
                    >
                      {activeEntry[field] ? `${label} usada` : label}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={Boolean(activeEntry.reactionUsed)}
                    onClick={() => toggleReaction(activeEntry.id)}
                    className={`min-h-11 rounded border px-xs text-label-sm font-semibold ${
                      activeEntry.reactionUsed
                        ? 'bg-accent-gold/20 border-accent-gold/50 text-accent-gold'
                        : 'bg-surface-2 border-subtle text-text-secondary'
                    }`}
                  >
                    {activeEntry.reactionUsed ? 'Reacción usada' : 'Reacción'}
                  </button>
                  <p className="col-span-2 sm:col-span-4 text-label-sm text-text-muted">Se reinicia al iniciar el siguiente turno de este combatiente.</p>
                </div>
              )}

              {activeHero && <SubclassActions key={activeHero.id} hero={activeHero} encounter={encounter}
                beforeApply={recordUndo}
                applyCondition={toggleCondition}
                applyDamage={(target, damage, id) => changeHp(target, -damage, false, false, activeEntry.id, null,
                  { heroId: activeHero.id, operationId: id })} />}
              {selectedTargets.length > 0 && <div className="rounded-lg border border-outline/30 bg-surface-2/45 p-sm">
                {activeHero && <label className="flex items-center gap-xs mb-sm text-label-sm text-text-secondary">
                  <input type="checkbox" checked={creditTurn === creditKey} onChange={e => setCreditTurn(e.target.checked ? creditKey : null)} />
                  Anotar el próximo daño a enemigos o cura a aliados en las hazañas de {activeHero.name}
                </label>}
                <div className="flex flex-wrap items-center gap-sm">
                <label className="flex-1 min-w-24 flex flex-col gap-xs">
                  <span className="text-label-sm text-text-secondary">PG por objetivo</span>
                  <span className="inline-flex items-center gap-xs text-label-sm font-semibold text-accent-gold"><Icon name="groups" size={15} />{selectedTargets.length} {selectedTargets.length === 1 ? 'seleccionado' : 'seleccionados'}</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={massAmount}
                  onChange={(e) => setMassAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  aria-label="Cantidad masiva de puntos de golpe"
                  className="w-16 min-h-11 px-xs rounded bg-surface-1 border border-outline/40 text-center text-label-sm text-text-primary tabular-data"
                />
                <select aria-label="Tipo de daño de grupo" value={massType} className="rounded bg-surface-1 p-xs text-label-sm" onChange={e=>setMassType(e.target.value)}>
                  <option value="">Daño sin tipo</option>
                  {damageTypes.map(t=><option key={t}>{t}</option>)}
                </select>
                <button type="button" onClick={() => applyMassHp(-massAmount)} className="action-button action-button--danger hidden lg:inline-flex">
                  <Icon name="heart_broken" size={16} />−{massAmount} PG
                </button>
                <button type="button" onClick={() => applyMassHp(massAmount)} className="action-button action-button--positive hidden lg:inline-flex">
                  <Icon name="favorite" size={16} />+{massAmount} PG
                </button>
                <div className="min-w-40 flex-1">
                <AppSelect
                  value={massCondition}
                  ariaLabel="Estado masivo"
                  options={CONDITIONS}
                  onChange={setMassCondition}
                />
                </div>
                <button type="button" onClick={applyMassCondition} className="min-h-11 px-sm rounded bg-semantic-warning/15 border border-semantic-warning/40 text-semantic-warning text-label-sm font-semibold">
                  Aplicar estado
                </button>
                </div>
                {beginnerMode && <p className="mt-xs text-label-sm text-text-secondary">
                  Los botones de PG afectan a cada seleccionado. «Aplicar estado» lo añade a quien le falte. Puedes quitarlo en «Ver detalles».
                </p>}
              </div>}
              {beginnerMode && !selectedTargets.length && <p className="text-label-sm text-text-secondary">
                Usa el icono de grupo en cada retrato para aplicar daño, curación o estados a varios objetivos.
              </p>}

              {sorted.length > 0 && <div className="pt-sm border-t border-outline/30 flex items-center justify-between gap-sm">
                <span className="text-label-sm text-text-secondary">
                  Temporizador:{' '}
                  <strong
                    className={`tabular-data ${
                      turnSeconds <= 10 ? 'text-semantic-danger' : 'text-text-primary'
                    }`}
                  >
                    {String(Math.floor(turnSeconds / 60)).padStart(2, '0')}:
                    {String(turnSeconds % 60).padStart(2, '0')}
                  </strong>
                </span>
                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setTurnClock(timerRunning ? pauseClock(turnTimer) : startClock(60,turnSeconds || 60));
                    }}
                    className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-primary hover:border-accent-gold/50"
                  >
                    {timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTurnClock(null);
                    }}
                    className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-accent-gold"
                  >
                    60s
                  </button>
                </div>
              </div>}

              {activeNpcCount > 0 && !playerView && (
                <EncounterBalance heroes={presentCharacters} enemies={activeNpcs} />
              )}

            </section>

            {!playerView && (
              <details className="rounded-lg bg-surface-1 border-subtle px-md">
                <summary className="min-h-14 cursor-pointer py-md epic-heading text-title-md text-accent-gold">Tirada y resolución</summary>
                <div className="flex flex-col gap-sm pb-md">
                <form onSubmit={rollQuickCheck} className="grid grid-cols-2 gap-xs">
                  <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                    Personaje
                    <AppSelect
                      value={quickActorId}
                      ariaLabel="Personaje que realiza la tirada"
                      options={presentCharacters.map((hero) => ({ value: hero.id, label: hero.name }))}
                      onChange={(value) => setQuickCheckForm((form) => ({ ...form, actorId: value }))}
                    />
                  </label>
                  <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                    Tirada
                    <AppSelect
                      value={quickCheckForm.kind}
                      ariaLabel="Tipo de tirada"
                      options={[{ value: 'skill', label: 'Habilidad' }, { value: 'save', label: 'Salvación' }, { value: 'attack', label: 'Ataque' }]}
                      onChange={(value) => setQuickCheckForm((form) => ({ ...form, kind: value }))}
                    />
                  </label>
                  {quickCheckForm.kind === 'skill' ? (
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Habilidad
                      <AppSelect
                        value={quickCheckForm.skill}
                        ariaLabel="Habilidad para la tirada"
                        options={SKILLS.map((skill) => ({ value: skill.key, label: skill.name }))}
                        onChange={(value) => setQuickCheckForm((form) => ({ ...form, skill: value }))}
                      />
                    </label>
                  ) : (
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Atributo
                      <AppSelect
                        value={quickCheckForm.ability}
                        ariaLabel="Atributo de la salvación"
                        options={ATTRS.map((attr) => ({ value: attr.key, label: attr.name }))}
                        onChange={(value) => setQuickCheckForm((form) => ({ ...form, ability: value }))}
                      />
                    </label>
                  )}
                  {quickCheckForm.kind === 'attack' && (
                    <>
                      <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                        Ataque
                        <select value={quickCheckForm.attackIndex} onChange={(e) => setQuickCheckForm((form) => ({ ...form, attackIndex: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">
                          {(heroById[quickActorId]?.attacks || []).map((attack, index) => <option key={`${attack.name}-${index}`} value={index}>{attack.name} ({signed(getAttackBonus(heroById[quickActorId], attack))}) · {attack.dmg}</option>)}
                          {(heroById[quickActorId]?.attacks || []).length === 0 && <option value="0">Ataque básico</option>}
                        </select>
                      </label>
                      <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                        Objetivo
                        <select required value={quickCheckForm.targetId} onChange={(e) => setQuickCheckForm((form) => ({ ...form, targetId: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">
                          <option value="">Selecciona un objetivo</option>
                          {sorted.filter((entry) => canChangeHp(entry) && (entry.kind !== 'hero' || entry.charId !== quickActorId)).map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)} · 🛡 CA {entry.kind === 'hero' ? heroById[entry.charId]?.ac : entry.ac}</option>)}
                        </select>
                      </label>
                      <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                        Fórmula de daño
                        <input value={quickCheckForm.damage} onChange={(e) => setQuickCheckForm((form) => ({ ...form, damage: e.target.value }))} placeholder={heroById[quickActorId]?.attacks?.[Number(quickCheckForm.attackIndex)]?.dmg || 'Ej. 1d8+3'} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
                      </label>
                      {sneakDice(heroById[quickActorId],sorted.find(e=>e.charId===quickActorId),heroById[quickActorId]?.attacks?.[Number(quickCheckForm.attackIndex)]) &&
                        <label className="col-span-2 text-body-sm"><input type="checkbox" checked={!!quickCheckForm.sneak} onChange={e=>setQuickCheckForm(f=>({...f,sneak:e.target.checked}))}/> Furtivo · ventaja o aliado cercano, sin desventaja</label>}
                    </>
                  )}
                  {quickCheckForm.kind !== 'attack' && (
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      CD
                      <input type="number" min="1" value={quickCheckForm.dc} onChange={(e) => setQuickCheckForm((form) => ({ ...form, dc: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
                    </label>
                  )}
                  <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                    Tirada
                    <select value={quickCheckForm.mode} onChange={(e) => setQuickCheckForm((form) => ({ ...form, mode: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">
                      <option value="normal">Normal</option><option value="advantage">Ventaja</option><option value="disadvantage">Desventaja</option>
                    </select>
                  </label>
                  {quickRestoreOptions.length > 0 && (
                    <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                      Restaurar el equilibrio (antes de tirar)
                      <AppSelect
                        value={quickRestoreOptions.some(option => option.heroId === quickRestoreHero) ? quickRestoreHero : ''}
                        ariaLabel="Personaje que usa Restaurar el equilibrio"
                        options={[
                          { value: '', label: 'No usar' },
                          ...quickRestoreOptions.map(option => ({
                            value: option.heroId,
                            label: `${option.heroName} · ${option.balance.current}/${option.balance.max}`,
                          })),
                        ]}
                        onChange={setQuickRestoreHero}
                      />
                    </label>
                  )}
                  {quickCheckForm.kind === 'attack' && <p className="col-span-2 text-label-sm text-text-secondary">
                    {quickAttackState.error || (quickAttackState.field ? 'Usa la acción del personaje, incluso si falla.' : 'El DM controla el gasto de acción.')}
                  </p>}
                  <button type="submit" disabled={quickCheckForm.kind === 'attack' && !!quickAttackState.error}
                    className="col-span-2 py-sm rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold disabled:opacity-50">Tirar y resolver</button>
                </form>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    saveFavoriteCheck();
                  }}
                  className="grid grid-cols-[1fr_auto] gap-xs"
                >
                  <input
                    value={favoriteName}
                    onChange={(event) => setFavoriteName(event.target.value)}
                    aria-label="Nombre de la acción favorita"
                    placeholder="Guardar esta tirada como favorita"
                    className="min-h-11 min-w-0 px-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  />
                  <button type="submit" className="min-h-11 px-sm rounded bg-surface-2 border-subtle text-label-sm text-accent-gold font-semibold">
                    Guardar
                  </button>
                </form>
                {favoriteChecks.length > 0 && (
                  <div className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary font-semibold">Acciones favoritas</span>
                    <div className="flex gap-xs overflow-x-auto pb-1">
                      {favoriteChecks.map((favorite) => (
                        <div key={favorite.id} className="flex flex-none items-center gap-xs rounded bg-surface-2 border-subtle pl-sm">
                          <button
                            type="button"
                            onClick={() => runFavoriteCheck(favorite)}
                            className="min-h-11 max-w-40 truncate text-label-sm text-text-primary"
                            title={`Usar ${favorite.name} con ${quickActorId ? heroById[quickActorId]?.name : 'personaje seleccionado'}`}
                          >
                            {favorite.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFavoriteCheck(favorite.id)}
                            aria-label={`Eliminar acción favorita ${favorite.name}`}
                            className="min-h-11 min-w-11 rounded-r text-text-muted hover:text-semantic-danger"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {quickCheckResult && (
                  <div className={`p-sm rounded border text-body-sm ${quickCheckResult.success ? 'border-semantic-hp/40 bg-semantic-hp/10 text-semantic-hp' : 'border-semantic-danger/40 bg-semantic-danger/10 text-semantic-danger'}`}>
                    <strong>{quickCheckResult.actorName}: {quickCheckResult.label}</strong>
                    <p>d20 [{quickCheckResult.dice.join(', ')}] {signed(quickCheckResult.bonus)} = {quickCheckResult.total} vs {quickCheckResult.dc} · {quickCheckResult.success ? 'Éxito' : 'Fallo'}</p>
                    {quickCheckResult.targetName && <p>Objetivo: {quickCheckResult.targetName}{quickCheckResult.damage !== null ? ` · Daño aplicado: ${quickCheckResult.damage}` : ''}</p>}
                    {quickModifierOptions.length > 0 && <div className="mt-sm flex flex-wrap items-center gap-xs">
                      <span className="text-label-sm text-text-secondary">Aplicar modificador:</span>
                      {quickModifierOptions.map(option => (
                        <button key={option.heroId + option.actionKey} type="button" disabled={quickModifierBusy}
                          onClick={() => applyQuickCheckModifier(option, option.choices[0] || '')}
                          className="min-h-11 rounded border border-accent-gold/40 bg-surface-2 px-sm text-label-sm text-accent-gold disabled:opacity-50">
                          {option.heroName} · {option.action.title}{option.choices[0] === 'bonus' ? ' +' : ''}{option.balance ? ' · ' + option.balance.current + '/' + option.balance.max : ''}
                        </button>
                      ))}
                    </div>}
                    {guideLevel !== 'advanced' && <p>{explainCheck(quickCheckResult)}</p>}
                  </div>
                )}
                </div>
              </details>
            )}

            {!playerView && (
              <details className="rounded-lg bg-surface-1 border-subtle px-md" open={Boolean(partyCheck?.request)}>
                <summary className="min-h-14 cursor-pointer py-md epic-heading text-title-md text-accent-gold">
                  {partyCheck?.request ? `Tirada del grupo · ${partyCheck.results.length}/${partyCheck.request.characterIds.length}` : 'Pedir tirada al grupo'}
                </summary>
                <div className="flex flex-col gap-sm pb-md">
                <form onSubmit={startGroupCheck} className="grid grid-cols-2 gap-xs">
                  <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                    Tirada
                    <AppSelect
                      value={groupCheckForm.kind}
                      ariaLabel="Tipo de tirada grupal"
                      options={[{ value: 'skill', label: 'Habilidad' }, { value: 'save', label: 'Salvación' }]}
                      onChange={(value) => setGroupCheckForm((form) => ({ ...form, kind: value }))}
                    />
                  </label>
                  {groupCheckForm.kind === 'skill' ? (
                    <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                      Habilidad
                      <AppSelect
                        value={groupCheckForm.skill}
                        ariaLabel="Habilidad para la tirada grupal"
                        options={SKILLS.map((skill) => ({ value: skill.key, label: skill.name }))}
                        onChange={(value) => setGroupCheckForm((form) => ({ ...form, skill: value }))}
                      />
                    </label>
                  ) : (
                    <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                      Atributo
                      <AppSelect
                        value={groupCheckForm.ability}
                        ariaLabel="Atributo para la tirada grupal"
                        options={ATTRS.map((attr) => ({ value: attr.key, label: attr.name }))}
                        onChange={(value) => setGroupCheckForm((form) => ({ ...form, ability: value }))}
                      />
                    </label>
                  )}
                  <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">
                    Clase de dificultad
                    <input
                      type="number"
                      min="1"
                      value={groupCheckForm.dc}
                      onChange={(event) => setGroupCheckForm((form) => ({ ...form, dc: event.target.value }))}
                      className="min-h-11 px-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={Boolean(partyCheck?.request) || presentCharacters.length === 0}
                    className="col-span-2 min-h-11 rounded bg-accent-gold text-on-accent-gold font-semibold disabled:opacity-50"
                  >
                    {partyCheck?.request ? 'Petición en curso' : 'Solicitar a jugadores presentes'}
                  </button>
                </form>
                <p className="text-label-sm text-text-muted">
                  Cada jugador responde desde la vista de jugadores. En local funciona entre pestañas; para otros dispositivos se necesita la sincronización en tiempo real de la campaña.
                </p>
                {partyCheck?.request && (
                  <div className="rounded bg-surface-2 border-subtle p-sm" aria-live="polite">
                    <div className="flex items-start justify-between gap-xs">
                      <div>
                        <strong className="text-body-sm text-text-primary">{partyCheck.request.label} · CD {partyCheck.request.dc}</strong>
                        <p className="text-label-sm text-text-secondary">
                          {partyCheck.results.length}/{partyCheck.request.characterIds.length} respuestas ·{' '}
                          {partyCheck.results.filter((result) => result.success).length} éxitos
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => clearPartyCheck(partyCheck.request.id)}
                        className="min-h-11 px-sm rounded bg-surface-1 border-subtle text-label-sm text-text-secondary"
                      >
                        Cerrar
                      </button>
                    </div>
                    <ul className="mt-xs flex flex-col gap-xs">
                      {partyCheck.request.characterIds.map((characterId) => {
                        const result = partyCheck.results.find((item) => item.characterId === characterId);
                        const character = heroById[characterId];
                        return (
                          <li key={characterId} className="flex justify-between gap-sm text-label-sm">
                            <span className="text-text-secondary">{character?.name || 'Personaje'}</span>
                            <span className={result?.success ? 'text-semantic-hp' : 'text-text-muted'}>
                              {result ? `${result.total} · ${result.success ? 'Éxito' : 'Fallo'}` : 'Pendiente'}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
                </div>
              </details>
            )}

            <details ref={bestiary} className="scroll-mt-44 rounded-lg bg-surface-1 border-subtle px-md lg:scroll-mt-36">
              <summary className="min-h-14 cursor-pointer py-md epic-heading text-title-md text-accent-gold">Bestiario y PNJ</summary>
              <div className="flex flex-col gap-sm pb-md">
              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={groupNpcInitiatives}
                  className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                >
                  Agrupar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEncounter((prev) => ({
                      ...prev,
                      entries: [
                        ...prev.entries,
                        {
                          id: crypto.randomUUID(),
                          kind: 'npc',
                          name: 'Acción de Guarida',
                          lair: true,
                          init: 20,
                          initBonus: 0,
                          hp: 1,
                          maxHp: 1,
                          ac: 0,
                          xp: 0,
                        },
                      ],
                    }));
                    toast('Acción de Guarida añadida (Inic. 20)', 'gold');
                  }}
                  className="px-xs py-0.5 rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm hover:bg-surface-hover"
                >
                  + Guarida (20)
                </button>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => {
                    setEncounterName(`Encuentro ${encounterLibrary.length + 1}`);
                    setSaveEncounterOpen(true);
                  }}
                  className="px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold"
                >
                  Guardar encuentro
                </button>
              </div>
              {encounterLibrary.length > 0 && (
                <div className="flex flex-wrap gap-xs">
                  {encounterLibrary.map((template) => (
                    <div key={template.id} className="flex items-center gap-1 rounded bg-surface-2 border-subtle pl-sm pr-xs py-0.5">
                      <button
                        type="button"
                        onClick={() => loadEncounterTemplate(template)}
                        aria-label={`Cargar ${template.name}, ${template.entries.length} enemigos, entorno ${template.environment || 'sin especificar'}`}
                        className="flex min-h-11 items-center gap-xs text-left text-label-sm text-text-primary hover:text-accent-gold"
                      >
                        <span>{template.name} ({template.entries.length})</span>
                        {template.environment && (
                          <span className="text-label-sm text-text-muted">· {template.environment}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEncounterLibrary((items) => items.filter((item) => item.id !== template.id))}
                        aria-label={`Eliminar plantilla ${template.name}`}
                        className="text-text-muted hover:text-semantic-danger"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-xs">
                <select
                  value={encounterEnv}
                  onChange={(e) => setEncounterEnv(e.target.value)}
                  aria-label="Entorno de encuentro"
                  className="flex-1 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  <option value="Mazmorra">Mazmorra</option>
                  <option value="Bosque">Bosque</option>
                  <option value="Catacumbas">Catacumbas</option>
                </select>
                <button
                  type="button"
                  onClick={generateEncounter}
                  className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold hover:brightness-110"
                >
                  Generar
                </button>
              </div>
              <input
                type="search"
                value={bestiaryQuery}
                onChange={(e) => setBestiaryQuery(e.target.value)}
                placeholder="Buscar monstruo SRD..."
                aria-label="Buscar en bestiario SRD"
                className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary focus:border-accent-gold focus:outline-none"
              />
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {SRD_MONSTERS.filter((m) =>
                  m.name.toLowerCase().includes(bestiaryQuery.trim().toLowerCase()),
                ).map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => { setNpcForm(preset); setEditingMonsterId(''); }}
                    className="px-2 py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-accent-gold hover:border-accent-gold/50 transition-colors"
                  >
                    {preset.name} · CA {preset.ac} · {preset.hp} PG
                  </button>
                ))}
              </div>
              {canManageMonsterLibrary && monsterLibrary.length > 0 && <section aria-label="Mi bestiario" className="grid gap-xs rounded-lg border border-accent-gold/25 bg-surface-2/50 p-sm">
                <h3 className="text-label-sm font-semibold text-accent-gold">Mi bestiario · {monsterLibrary.length}</h3>
                <div className="grid gap-xs sm:grid-cols-2">
                  {monsterLibrary.map((creature) => <div key={creature.id} className="flex min-w-0 items-center gap-xs rounded border border-outline/25 bg-surface-1 p-xs">
                    <button type="button" onClick={() => loadMonsterFromLibrary(creature)}
                      className="min-h-11 min-w-0 flex-1 text-left text-label-sm hover:text-accent-gold">
                      <span className="block truncate font-semibold">{creature.name}</span>
                      <span className="block text-text-secondary">CA {creature.ac} · {creature.hp} PG · {creature.xp} PX</span>
                    </button>
                    <button type="button" aria-label={`Eliminar ${creature.name} de mi bestiario`}
                      onClick={() => setMonsterDeleteId(creature.id)}
                      className="min-h-11 min-w-11 rounded text-semantic-danger hover:bg-semantic-danger/10">×</button>
                  </div>)}
                </div>
              </section>}
              <form onSubmit={addNpc} className="flex flex-col gap-sm">
                {fromGuide && npcForm.name === fromGuide.name && <p className="text-body-sm text-accent-gold">Desde el PDF · Revisa la ficha y completa los campos vacíos. Sin bonificadores ni PX se usa 0 y sin daño se usa 1d6.</p>}
                <label className="text-label-sm text-text-secondary">Papel en el encuentro
                  <select className="w-full rounded bg-surface-2 p-sm text-text-primary" value={npcForm.side || 'enemy'} onChange={e => setNpcForm({ ...npcForm, side: e.target.value })}>
                    {Object.entries(SIDES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <input
                  type="text"
                  value={npcForm.name}
                  onChange={(e) => setNpcForm({ ...npcForm, name: e.target.value })}
                  placeholder="Nombre (ej. Goblin)"
                  aria-label="Nombre del monstruo o PNJ"
                  className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-sm">
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Bono inic.</span>
                    <input
                      type="number"
                      value={npcForm.bonus}
                      onChange={(e) => setNpcForm({ ...npcForm, bonus: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">PG máx.</span>
                    <input
                      type="number"
                      min="1"
                      value={npcForm.hp}
                      onChange={(e) => setNpcForm({ ...npcForm, hp: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="inline-flex items-center gap-1 text-label-sm text-text-secondary">
                      <Icon name="shield" size={14} className="text-accent-gold" />
                      CA
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={npcForm.ac}
                      onChange={(e) => setNpcForm({ ...npcForm, ac: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">PX</span>
                    <input
                      type="number"
                      min="0"
                      value={npcForm.xp}
                      onChange={(e) => setNpcForm({ ...npcForm, xp: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-sm">
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Ataque</span>
                    <input
                      type="text"
                      value={npcForm.atkName}
                      onChange={(e) => setNpcForm({ ...npcForm, atkName: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Impacto</span>
                    <input
                      type="number"
                      value={npcForm.atkBonus}
                      onChange={(e) => setNpcForm({ ...npcForm, atkBonus: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Daño</span>
                    <input
                      type="text"
                      value={npcForm.atkDmg}
                      onChange={(e) => setNpcForm({ ...npcForm, atkDmg: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                </div>
                <MonsterBuilderDetails profile={npcForm.profile || {}}
                  onChange={(profile) => setNpcForm((current) => ({ ...current, profile }))}/>
                {canManageMonsterLibrary ? <div className="grid gap-xs sm:grid-cols-2">
                  <button type="button" onClick={saveMonsterToLibrary}
                    className="min-h-11 rounded border border-accent-gold/45 bg-surface-2 px-sm text-label-sm font-semibold text-accent-gold hover:bg-surface-hover">
                    {editingMonsterId ? 'Actualizar en mi bestiario' : 'Guardar en mi bestiario'}
                  </button>
                  {editingMonsterId && <button type="button" onClick={() => setEditingMonsterId('')}
                    className="min-h-11 rounded border-subtle bg-surface-2 px-sm text-label-sm text-text-secondary">
                    Dejar de editar ficha guardada
                  </button>}
                </div> : <p className="text-label-sm text-text-secondary">La biblioteca de monstruos solo la puede editar el DM de la campaña.</p>}
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-xs py-sm rounded bg-surface-2 border border-accent-gold/50 text-accent-gold font-semibold text-label-lg hover:bg-surface-hover"
                >
                  <Icon name="add" size={16} />
                  Añadir al combate
                </button>
              </form>
              </div>
            </details>

            <details className="group rounded-lg border-subtle bg-surface-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-sm px-md [&::-webkit-details-marker]:hidden">
                <h2 className="epic-heading text-title-md text-accent-gold">Reloj y Área</h2>
                <span className="flex items-center gap-xs text-label-sm font-semibold tabular-data text-text-primary">
                  {Math.floor(explorationMins / 60)}h {explorationMins % 60}m
                  <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <div className="flex flex-col gap-sm border-t border-outline/30 px-md pb-md pt-sm">
              <div className="grid grid-cols-4 gap-xs">
                {[
                  [1, '+1m'],
                  [10, '+10m'],
                  [60, '+1h'],
                ].map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { setExplorationMins((v) => v + m); tickFeatures(m * 10); }}
                    className="py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50"
                  >
                    {lbl}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setExplorationMins(0)}
                  aria-label="Reiniciar el reloj de exploración"
                  className="py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-muted hover:text-text-primary"
                >
                  Reiniciar
                </button>
              </div>
              <form onSubmit={runAoeSave} className="grid grid-cols-2 gap-sm items-end pt-sm border-t border-outline/30">
                {beginnerMode && <p className="col-span-2 text-label-sm text-text-secondary">
                  Cada personaje del grupo elegido tira una salvación. Si iguala o supera la dificultad, recibe la mitad del daño. Usa 0 para tirar sin hacer daño.
                </p>}
                <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">Salvación
                <select
                  value={aoeForm.attr}
                  onChange={(e) => setAoeForm((f) => ({ ...f, attr: e.target.value }))}
                  aria-label="Atributo de salvación"
                  className="min-h-11 px-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  <option value="des">Destreza</option>
                  <option value="con">Constitución</option>
                  <option value="sab">Sabiduría</option>
                </select>
                </label>
                <label className="col-span-2 flex flex-col gap-xs text-label-sm text-text-secondary">Grupo afectado
                <select
                  value={aoeForm.targetGroup}
                  onChange={(e) => setAoeForm((f) => ({ ...f, targetGroup: e.target.value }))}
                  aria-label="Formación afectada por el área"
                  className="col-span-2 sm:col-span-4 min-h-11 px-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  <option value="all">Todos los presentes</option>
                  <option value="Vanguardia">Solo vanguardia</option>
                  <option value="Centro">Solo centro</option>
                  <option value="Retaguardia">Solo retaguardia</option>
                </select>
                </label>
                <label className="col-span-2 flex min-h-11 items-center gap-xs text-label-sm text-text-secondary">
                  <input type="checkbox" checked={aoeForm.spell} onChange={e => setAoeForm(f => ({ ...f, spell: e.target.checked }))} />
                  El efecto proviene de un conjuro (Azote de magos)
                </label>
                <label className="col-span-2 flex min-h-11 items-center gap-xs text-label-sm text-text-secondary">
                  <input type="checkbox" checked={aoeForm.shieldMaster} onChange={e => setAoeForm(f => ({ ...f, shieldMaster: e.target.checked }))} />
                  Usar reacción de Maestro de escudos si supero la salvación
                </label>
                <label className="flex min-w-0 flex-col gap-xs text-label-sm text-text-secondary">Dificultad (CD)
                <input
                  type="number"
                  min="1"
                  required
                  value={aoeForm.dc}
                  onChange={(e) => setAoeForm((f) => ({ ...f, dc: e.target.value }))}
                  aria-label="CD de salvación"
                  className="min-h-11 px-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data"
                />
                </label>
                <label className="flex min-w-0 flex-col gap-xs text-label-sm text-text-secondary">Daño (PG)
                <input
                  type="number"
                  min="0"
                  required
                  value={aoeForm.dmg}
                  onChange={(e) => setAoeForm((f) => ({ ...f, dmg: e.target.value }))}
                  aria-label="Daño de área"
                  className="min-h-11 px-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data"
                />
                </label>
                <button
                  type="submit"
                  className="col-span-2 min-h-11 px-xs rounded bg-semantic-danger text-on-semantic-danger text-label-sm font-semibold"
                >
                  {Number(aoeForm.dmg) > 0 ? 'Tirar y aplicar daño' : 'Tirar salvaciones'}
                </button>
              </form>
              </div>
            </details>

            <details className="group rounded-lg border-subtle bg-surface-1">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-sm px-md [&::-webkit-details-marker]:hidden">
                <h2 className="epic-heading text-title-md text-accent-gold">Descanso y Botín</h2>
                <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-sm border-t border-outline/30 px-md pb-md pt-sm">
                {beginnerMode && <p className="text-label-sm text-text-secondary">
                  Para repartir monedas, escribe el botín total del grupo. «Repartir» divide cada moneda entre los personajes presentes y la añade a sus fichas.
                </p>}
                <button
                  type="button"
                  onClick={rollRandomLoot}
                  className="self-end text-label-sm text-accent-gold hover:underline"
                >
                  Botín aleatorio
                </button>
              {!campaignState.camp && <><Camp dm heroes={presentCharacters}/>
              <details><summary className="cursor-pointer text-text-secondary">Descanso inmediato de toda la campaña</summary>
              <p className="text-label-sm text-text-secondary">Incluye a los ausentes. Usa el campamento si solo descansan los presentes.</p>
              <div className="grid grid-cols-2 gap-xs">
                <button
                  type="button"
                  onClick={() => {
                    const result = restParty('short');
                    if (result.blocked) return;
                    if (!result.rested) toast('Nadie tiene al menos 1 PG para iniciar un descanso.', 'gold');
                    else {
                      recordUndo('descanso corto');
                      toast(`Descanso corto completado para ${result.rested} ${result.rested === 1 ? 'ficha' : 'fichas'}.${result.skipped ? ` Se omitieron ${result.skipped} a 0 PG o muertas.` : ''} Para recuperar PG, gasta dados de golpe en cada ficha.`, 'gold');
                    }
                  }}
                  className="min-h-11 rounded bg-surface-2 px-sm border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  Descanso Corto
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const result = restParty('long');
                    if (result.blocked) return;
                    if (!result.rested) toast('Nadie tiene al menos 1 PG para iniciar un descanso.', 'gold');
                    else {
                      recordUndo('descanso largo');
                      toast(`Descanso largo completado para ${result.rested} ${result.rested === 1 ? 'ficha' : 'fichas'}.${result.skipped ? ` Se omitieron ${result.skipped} a 0 PG o muertas.` : ''}`, 'heal');
                    }
                  }}
                  className="min-h-11 rounded bg-semantic-hp/15 px-sm border border-semantic-hp/50 text-semantic-hp text-label-sm font-semibold hover:bg-semantic-hp/25"
                >
                  Descanso Largo
                </button>
              </div></details></>}
              <form onSubmit={distributeLoot} className="grid grid-cols-2 gap-xs items-end sm:grid-cols-4">
                {[
                  ['po', 'PO'],
                  ['pp', 'PP'],
                  ['pc', 'PC'],
                ].map(([k, lbl]) => (
                  <label key={k} className="flex flex-col gap-0.5">
                    <span className="text-label-sm text-text-secondary">{lbl}</span>
                    <input
                      type="number"
                      min="0"
                      value={lootForm[k]}
                      onChange={(e) => setLootForm((f) => ({ ...f, [k]: e.target.value }))}
                      className="min-h-11 w-full rounded bg-surface-2 px-xs border-subtle text-body-sm text-text-primary tabular-data"
                    />
                  </label>
                ))}
                <button
                  type="submit"
                  className="min-h-11 rounded bg-accent-gold px-sm text-on-accent-gold font-semibold text-label-sm hover:brightness-110"
                >
                  Repartir
                </button>
              </form>
              </div>
            </details>

            {!playerView && (
              <details className="group rounded-lg border-subtle bg-surface-1">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-sm px-md [&::-webkit-details-marker]:hidden">
                  <h2 className="epic-heading text-title-md text-accent-gold">Efectos temporales</h2>
                  <Icon name="expand_more" size={18} className="text-text-secondary transition-transform group-open:rotate-180" />
                </summary>
                <div className="flex flex-col gap-sm border-t border-outline/30 px-md pb-md pt-sm">
                <form onSubmit={addTemporaryEffect} className="grid grid-cols-2 gap-xs">
                  <select value={effectForm.targetId} onChange={(e) => setEffectForm((form) => ({ ...form, targetId: e.target.value }))} aria-label="Objetivo del efecto" className="col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">
                    <option value="">Objetivo del turno actual</option>
                    {sorted.filter(canChangeHp).map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)}</option>)}
                  </select>
                  <input value={effectForm.name} onChange={(e) => setEffectForm((form) => ({ ...form, name: e.target.value }))} placeholder="Nombre del efecto" aria-label="Nombre del efecto temporal" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
                  <label className="flex items-center gap-xs text-label-sm text-text-secondary">Turnos <input type="number" min="1" value={effectForm.duration} onChange={(e) => setEffectForm((form) => ({ ...form, duration: e.target.value }))} className="w-16 px-xs py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
                  <input value={effectForm.damage} onChange={e=>setEffectForm(form=>({...form,damage:e.target.value}))} maxLength={6} placeholder="Daño extra por golpe (opcional) · 1d6 o 2" aria-label="Daño adicional por golpe" className="col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
                  <button type="submit" className="col-span-2 py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Aplicar efecto</button>
                </form>
                <p className="text-label-sm text-text-secondary">La duración baja al terminar el turno del objetivo.</p>
                {encounter.entries.flatMap((entry) => (entry.effects || []).map((effect) => (
                  <div key={effect.id} className="flex items-center justify-between gap-sm px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm">
                    <span className="text-text-primary">{effect.name} — {nameOf(entry)} · {effect.remainingTurns} turno(s)</span>
                    <button type="button" onClick={() => setEncounter((prev) => ({ ...prev, entries: prev.entries.map((item) => item.id === entry.id ? { ...item, effects: item.effects.filter((activeEffect) => activeEffect.id !== effect.id) } : item) }))} aria-label={`Quitar ${effect.name}`} className="text-text-muted hover:text-semantic-danger">×</button>
                  </div>
                )))}
                </div>
              </details>
            )}

            <section className="bg-surface-1 border-subtle rounded-lg p-md text-body-sm text-text-secondary">
              <h2 className="epic-heading text-title-md text-accent-gold mb-sm">Cómo usarlo</h2>
              <p>
                1. Tira iniciativa. 2. Usa los botones + y − para cambiar PG. 3. Pasa el turno (flechas ← →).
                Los PG de los héroes se guardan también en su hoja.
              </p>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <h2 className="epic-heading text-title-md text-accent-gold">Atajos de teclado</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                {[
                  ['startCombat', 'Iniciar combate'],
                  ['rollInitiative', 'Tirar iniciativa'],
                  ['nextTurn', 'Pasar turno'],
                ].map(([action, label]) => (
                  <label key={action} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                    {label}
                    <select value={shortcuts[action]} onChange={(e) => updateShortcut(action, e.target.value)} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">
                      <option value="">Desactivado</option>
                      {SHORTCUT_OPTIONS.filter(Boolean).map((key) => <option key={key} value={key}>{key.toUpperCase()}</option>)}
                    </select>
                  </label>
                ))}
              </div>
              <p className="text-label-sm text-text-secondary">«Iniciar combate» tira iniciativa y activa el temporizador. No se ejecutan mientras escribes en un campo.</p>
            </section>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="flex items-center justify-between cursor-pointer list-none">
                <span className="epic-heading text-title-md text-accent-gold">
                  Registro del encuentro
                </span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <AttackHistory records={encounter.attackRecords} />
              <div className="mt-sm flex flex-col gap-1 max-h-48 overflow-y-auto text-label-sm text-text-secondary">
                {(encounter.log || []).length === 0 ? (
                  !encounter.attackRecords?.length && <p>Sin eventos registrados.</p>
                ) : (
                  (encounter.log || []).map((entryText, idx) => (
                    <div key={idx} className="py-0.5 border-b border-outline/20 last:border-0">
                      {entryText}
                    </div>
                  ))
                )}
              </div>
            </details>
          </aside>}
        </div>
      </main>
        {!playerView && (
          <div className={`screen-actions fixed inset-x-0 bottom-0 z-40 lg:hidden grid ${showHealthControls ? 'grid-cols-[auto_1fr_1.9fr_1fr]' : 'grid-cols-[auto_1fr]'} gap-xs border-t border-outline/40 bg-surface-1/95 p-sm backdrop-blur-md`}>
            <button type="button" onClick={undoLastAction} disabled={!undoCount} aria-label="Deshacer última acción" className="action-button action-button--quiet action-button--icon">
              <Icon name="undo" size={18} />
            </button>
            {showHealthControls && <button
              type="button"
              onClick={() => selectedTargets.length ? applyMassHp(-massAmount) : activeEntry && changeHp(activeEntry, -1)}
              aria-label={selectedTargets.length ? `Dañar ${massAmount} PG a ${selectedTargets.length} objetivos seleccionados` : 'Dañar un punto al objetivo actual'}
              className="action-button action-button--danger action-button--compact"
            >
              {selectedTargets.length ? `−${massAmount} · ${selectedTargets.length}` : '−1 PG'}
            </button>}
            {primaryButton}
            {showHealthControls && <button
              type="button"
              onClick={() => selectedTargets.length ? applyMassHp(massAmount) : activeEntry && changeHp(activeEntry, 1)}
              aria-label={selectedTargets.length ? `Curar ${massAmount} PG a ${selectedTargets.length} objetivos seleccionados` : 'Curar un punto al objetivo actual'}
              className="action-button action-button--positive action-button--compact"
            >
              {selectedTargets.length ? `+${massAmount} · ${selectedTargets.length}` : '+1 PG'}
            </button>}
          </div>
        )}

      <PromptDialog
        open={saveEncounterOpen}
        title="Guardar encuentro"
        label="Nombre del encuentro"
        value={encounterName}
        onChange={setEncounterName}
        onConfirm={saveEncounterTemplate}
        onCancel={() => setSaveEncounterOpen(false)}
        confirmLabel="Guardar"
        placeholder={`Encuentro ${encounterLibrary.length + 1}`}
      />
      <ConfirmDialog open={!!monsterDeleteId}
        title="Quitar criatura del bestiario"
        message={`Se eliminará «${monsterLibrary.find((item) => item.id === monsterDeleteId)?.name || 'esta criatura'}» de tu biblioteca. Los encuentros ya guardados no cambiarán.`}
        confirmLabel="Quitar criatura"
        onConfirm={() => { deleteMonsterFromLibrary(monsterDeleteId); setMonsterDeleteId(''); }}
        onCancel={() => setMonsterDeleteId('')} />
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} query={rulesQuery} onQueryChange={setRulesQuery} />
    </div>
  );
}
