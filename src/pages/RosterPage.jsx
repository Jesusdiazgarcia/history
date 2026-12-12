import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaDragon } from 'react-icons/fa6';
import Icon from '../components/Icon';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import PromptDialog from '../components/PromptDialog';
import AppHeader, { BrandMark } from '../components/AppHeader';
import SetupChecklist from '../components/SetupChecklist';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import WelcomeTutorial from '../components/WelcomeTutorial';
import CampaignInviteDialog from '../components/CampaignInviteDialog';
import CampaignInviteShareButton from '../components/CampaignInviteShareButton';
import CampaignSharingStatus from '../components/CampaignSharingStatus';
import CampaignHistoryPanel from '../components/CampaignHistoryPanel';
import InstallAppButton from '../components/InstallAppButton';
import { useGame } from '../context/GameContext';
import { isTableVisited, subscribeSetupProgress } from '../utils/setupProgress';
import {
  hpTextClass,
  hpPct,
  mod,
  signed,
  passivePerception,
  passiveInvestigation,
  passiveInsight,
  effectiveSpeedMeters,
  skillTotal,
  saveTotal,
  getCharExp,
  effectiveCurrentHp,
  effectiveMaxHp,
} from '../utils/character';
import { SKILLS } from '../data/skills';
import { normalizeCharacter, decodeCharacterCode } from '../utils/importCharacter';
import { separateCampaignData } from '../utils/campaignState';
import { createCampaignBackup, normalizeCampaignBackup } from '../utils/campaignBackup';
import {
  filterAndSortCharacters,
  rosterClassOptions,
  rosterRaceOptions,
} from '../utils/roster';
import { formatLastSyncedAt, getSyncStatusLabel } from '../utils/syncStatus';
import campaignBanner from '../assets/art/campaign-banner.jpg';
import campaignBanner800 from '../assets/art/campaign-banner-800.webp';
import campaignBanner1200 from '../assets/art/campaign-banner-1200.webp';
import { readImageFile } from '../utils/imageFile';
import { portraitFocusStyle } from '../utils/portraitFocus';

const NOTES_KEY = 'dd5e-campaign-notes-v1';
const WELCOME_TUTORIAL_KEY = 'dd5e-welcome-tutorial-v2';
const ROSTER_VIEW_KEY = 'dd5e-roster-view-v1';
const DASHBOARD_ROLE_KEY = 'dd5e-dashboard-role-v1';
const RECENT_CHARACTERS_KEY = 'dd5e-recent-characters-v1';
const ROSTER_FAVORITES_KEY = 'dd5e-roster-favorites-v1';
const EMPTY_PARTY_LOOT = { po: 0, pp: 0, pc: 0, items: [] };

const readIncomingInviteCode = () =>
  new URLSearchParams(window.location.search).get('invite') || '';

const shouldShowWelcomeTutorial = () => {
  try {
    return localStorage.getItem(WELCOME_TUTORIAL_KEY) !== 'complete';
  } catch (error) {
    console.error('No se pudo comprobar si la guía rápida ya se mostró.', error);
    return true;
  }
};

const readLocalValue = (key, fallback) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const readDashboardRole = () => {
  try {
    return localStorage.getItem(DASHBOARD_ROLE_KEY) === 'dm' ? 'dm' : 'player';
  } catch (error) {
    console.error('No se pudo cargar el recorrido seleccionado.', error);
    return 'player';
  }
};

const normalizePartyLoot = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return EMPTY_PARTY_LOOT;
  return {
    ...EMPTY_PARTY_LOOT,
    ...value,
    items: Array.isArray(value.items) ? value.items.filter((item) => typeof item === 'string') : [],
  };
};

export default function RosterPage() {
  const {
    characters,
    addCharacter,
    updateCharacter,
    replaceCharacters,
    restParty,
    toast,
    soundEnabled,
    toggleSound,
    campaigns,
    activeCampaign,
    switchCampaign,
    createCampaign,
    renewCampaignInvite,
    joinCampaignByCode,
    onlineCount,
    isCloudSync,
    syncStatus,
    lastSyncedAt,
    isCampaignLoading,
    beginnerMode,
    requestDiceRoll,
    campaignState,
    updateCampaignState,
    replaceCampaignState,
    privateCampaignState,
    replacePrivateCampaignState,
  } = useGame();
  const navigate = useNavigate();
  const syncLabel = getSyncStatusLabel(syncStatus, onlineCount, lastSyncedAt);
  const lastSyncedLabel = formatLastSyncedAt(lastSyncedAt);
  const syncTitle = lastSyncedLabel
    ? `Última sincronización: ${lastSyncedLabel} · ${onlineCount} en línea`
    : 'Esta campaña todavía no se ha sincronizado';
  const [filter, setFilter] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [raceFilter, setRaceFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [healthFilter, setHealthFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState('default');
  const [compactView, setCompactView] = useState(() =>
    Boolean(readLocalValue(ROSTER_VIEW_KEY, {}).compact),
  );
  const [dashboardRole, setDashboardRole] = useState(readDashboardRole);
  const [dragonRun, setDragonRun] = useState(0);
  const [favoriteIdsByCampaign, setFavoriteIdsByCampaign] = useState(() =>
    readLocalValue(ROSTER_FAVORITES_KEY, {}),
  );
  const [pendingImport, setPendingImport] = useState(null);
  const [pendingCampaignImport, setPendingCampaignImport] = useState(null);
  const [importError, setImportError] = useState('');
  const [importingFile, setImportingFile] = useState(false);
  const [heroCodeDraft, setHeroCodeDraft] = useState('');
  const [heroCodeOpen, setHeroCodeOpen] = useState(false);
  const [heroCodeError, setHeroCodeError] = useState('');
  const hasVisitedTable = useSyncExternalStore(
    subscribeSetupProgress,
    isTableVisited,
    () => false,
  );
  const [joinInviteCode, setJoinInviteCode] = useState(readIncomingInviteCode);
  const [joinInviteOpen, setJoinInviteOpen] = useState(() => Boolean(readIncomingInviteCode()));
  const [joiningInvite, setJoiningInvite] = useState(false);
  const [joinInviteError, setJoinInviteError] = useState('');
  const [welcomeTutorialOpen, setWelcomeTutorialOpen] = useState(
    () => !readIncomingInviteCode() && shouldShowWelcomeTutorial(),
  );
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [autoOpenInviteCampaignId, setAutoOpenInviteCampaignId] = useState('');
  const [savingCampaign, setSavingCampaign] = useState(false);
  const [campaignCreateError, setCampaignCreateError] = useState('');
  const [newCampaignName, setNewCampaignName] = useState('');
  const [groupCheck, setGroupCheck] = useState({ kind: 'sigilo', dc: 12, results: null });
  const [lootItemText, setLootItemText] = useState('');
  const [journalFilter, setJournalFilter] = useState('Todos');
  const [journalForm, setJournalForm] = useState({ session: '#15', tag: 'Misión', text: '' });
  const campaignId = activeCampaign?.id || 'baldur';
  const campaignCover = typeof campaignState.sharedCampaignCover === 'string' &&
    campaignState.sharedCampaignCover.startsWith('data:image/')
    ? campaignState.sharedCampaignCover
    : campaignBanner;
  const campaignCoverSrcSet = campaignCover === campaignBanner
    ? `${campaignBanner800} 800w, ${campaignBanner1200} 1200w, ${campaignBanner} 1600w`
    : undefined;
  const canEditCampaignCover = !activeCampaign?.isRemote || activeCampaign.role === 'owner';
  const lootKey = `dd5e-party-loot-${campaignId}`;
  const journalKey = `dd5e-journal-${campaignId}`;
  const notesKey = `${NOTES_KEY}-${campaignId}`;
  const localFallback = useMemo(() => ({
    partyLoot: normalizePartyLoot(readLocalValue(lootKey, EMPTY_PARTY_LOOT)),
    journalEntries: (() => {
      const entries = readLocalValue(journalKey, []);
      return Array.isArray(entries) ? entries : [];
    })(),
    campaignNotes: (() => {
      try {
        return localStorage.getItem(notesKey) ||
          (campaignId === 'baldur' ? localStorage.getItem(NOTES_KEY) : '') ||
          '';
      } catch {
        return '';
      }
    })(),
  }), [campaignId, lootKey, journalKey, notesKey]);
  const partyLoot = normalizePartyLoot(campaignState.sharedPartyLoot ?? localFallback.partyLoot);
  const journalEntries = Array.isArray(campaignState.sharedJournal)
    ? campaignState.sharedJournal
    : localFallback.journalEntries;
  const filteredJournalEntries = journalEntries
    .filter((entry) => journalFilter === 'Todos' || entry.tag === journalFilter);
  const campaignNotes = typeof campaignState.sharedNotes === 'string'
    ? campaignState.sharedNotes
    : localFallback.campaignNotes;
  const setPartyLoot = (updater) => updateCampaignState((current) => ({
    sharedPartyLoot: typeof updater === 'function'
      ? updater(normalizePartyLoot(current.sharedPartyLoot ?? localFallback.partyLoot))
      : updater,
  }));
  const setJournalEntries = (updater) => updateCampaignState((current) => ({
    sharedJournal: typeof updater === 'function'
      ? updater(Array.isArray(current.sharedJournal) ? current.sharedJournal : localFallback.journalEntries)
      : updater,
  }));
  const setCampaignNotes = (notes) => updateCampaignState({ sharedNotes: notes });
  const importRef = useRef(null);
  const searchRef = useRef(null);
  const campaignMenuRef = useRef(null);
  const moreMenuRef = useRef(null);
  const inviteOpenedFromLinkRef = useRef(Boolean(readIncomingInviteCode()));
  const handleAutoCloseInvite = useCallback(() => {
    setAutoOpenInviteCampaignId('');
  }, []);

  const handleCampaignCoverChange = async (event) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
      toast('Solo el DM propietario puede cambiar la portada de esta campaña.', 'danger');
      return;
    }
    try {
      const cover = await readImageFile(file);
      updateCampaignState({ sharedCampaignCover: cover });
      toast('Portada de campaña actualizada.', 'heal');
    } catch (error) {
      console.error('No se pudo actualizar la portada de campaña.', error);
      toast(error.message, 'danger');
    }
  };

  const resetCampaignCover = () => {
    updateCampaignState({ sharedCampaignCover: null });
    toast('Se restauró la portada original.', 'gold');
  };

  useEffect(() => {
    try {
      localStorage.setItem(ROSTER_VIEW_KEY, JSON.stringify({ compact: compactView }));
    } catch (error) {
      console.error('No se pudo guardar la preferencia de vista compacta.', error);
    }
  }, [compactView]);

  useEffect(() => {
    try {
      localStorage.setItem(DASHBOARD_ROLE_KEY, dashboardRole);
    } catch (error) {
      console.error('No se pudo guardar el recorrido seleccionado.', error);
    }
  }, [dashboardRole]);

  useEffect(() => {
    try {
      localStorage.setItem(ROSTER_FAVORITES_KEY, JSON.stringify(favoriteIdsByCampaign));
    } catch (error) {
      console.error('No se pudieron guardar los personajes favoritos.', error);
    }
  }, [favoriteIdsByCampaign]);

  const finishWelcomeTutorial = () => {
    setWelcomeTutorialOpen(false);
    try {
      localStorage.setItem(WELCOME_TUTORIAL_KEY, 'complete');
    } catch (error) {
      console.error('No se pudo guardar que la guía rápida ya se completó.', error);
      toast('No se pudo guardar esta preferencia; la guía podría volver a aparecer.', 'danger');
    }
  };

  const openWelcomeTutorial = () => {
    if (moreMenuRef.current) moreMenuRef.current.open = false;
    setWelcomeTutorialOpen(true);
  };

  const clearInviteQuery = () => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('invite')) return;
    url.searchParams.delete('invite');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };

  const closeJoinInviteDialog = () => {
    setJoinInviteOpen(false);
    setJoinInviteCode('');
    setJoinInviteError('');
    if (inviteOpenedFromLinkRef.current) {
      inviteOpenedFromLinkRef.current = false;
      clearInviteQuery();
      if (shouldShowWelcomeTutorial()) setWelcomeTutorialOpen(true);
    }
  };

  const handleJoinCampaign = async (event) => {
    event.preventDefault();
    if (joiningInvite) return;
    setJoiningInvite(true);
    setJoinInviteError('');
    try {
      const joined = await joinCampaignByCode(joinInviteCode);
      if (joined) {
        closeJoinInviteDialog();
      } else {
        setJoinInviteError('No se pudo unir. Revisa el enlace o el código; si aún falla, comprueba tu conexión e inténtalo otra vez.');
      }
    } catch (error) {
      console.error('No se pudo completar la unión a la campaña.', error);
      setJoinInviteError('No se pudo completar la unión. Comprueba tu conexión e inténtalo otra vez.');
    } finally {
      setJoiningInvite(false);
    }
  };

  const openJoinInviteDialog = (event) => {
    event.currentTarget.closest('details').open = false;
    setJoinInviteCode('');
    setJoinInviteError('');
    inviteOpenedFromLinkRef.current = false;
    setJoinInviteOpen(true);
  };

  const goToTutorialArea = (destination) => {
    finishWelcomeTutorial();
    if (destination === 'campaign') {
      window.requestAnimationFrame(() => {
        const menu = campaignMenuRef.current;
        if (!menu) return;
        menu.open = true;
        menu.querySelector('summary')?.focus();
      });
      return;
    }
    if (destination === 'roster') {
      window.requestAnimationFrame(() => {
        document.getElementById('personajes')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
      return;
    }
    navigate(destination);
  };

  useEffect(() => {
    const closeMenusOnOutsidePointer = (event) => {
      [campaignMenuRef, moreMenuRef].forEach((menuRef) => {
        const menu = menuRef.current;
        if (menu?.open && !menu.contains(event.target)) menu.open = false;
      });
    };
    document.addEventListener('pointerdown', closeMenusOnOutsidePointer);
    return () => document.removeEventListener('pointerdown', closeMenusOnOutsidePointer);
  }, []);

  useEffect(() => {
    if (isCloudSync && syncStatus === 'syncing') return;
    const legacy = {};
    if (campaignState.sharedPartyLoot === undefined) legacy.sharedPartyLoot = localFallback.partyLoot;
    if (campaignState.sharedJournal === undefined) legacy.sharedJournal = localFallback.journalEntries;
    if (campaignState.sharedNotes === undefined) legacy.sharedNotes = localFallback.campaignNotes;
    if (Object.keys(legacy).length) updateCampaignState(legacy);
  }, [
    campaignState.sharedJournal,
    campaignState.sharedNotes,
    campaignState.sharedPartyLoot,
    isCloudSync,
    localFallback,
    syncStatus,
    updateCampaignState,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(notesKey, campaignNotes);
      localStorage.setItem(lootKey, JSON.stringify(partyLoot));
      localStorage.setItem(journalKey, JSON.stringify(journalEntries));
    } catch {
      /* storage unavailable */
    }
  }, [campaignNotes, journalEntries, journalKey, lootKey, notesKey, partyLoot]);

  useEffect(() => {
    const onKey = (e) => {
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const exportCharacters = () => {
    const blob = new Blob([JSON.stringify(characters, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `cronicas-obsidiana-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`${characters.length} fichas exportadas`, 'gold');
  };

  const exportFullCampaign = () => {
    const payload = createCampaignBackup({
      campaign: activeCampaign,
      characters,
      campaignState: {
        ...campaignState,
        sharedPartyLoot: partyLoot,
        sharedJournal: journalEntries,
        sharedNotes: campaignNotes,
      },
      privateCampaignState,
    });
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `campana-${(activeCampaign?.id || 'baldur')}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Respaldo completo exportado; incluye notas privadas del DM. Guárdalo en un lugar seguro.', 'heal');
  };

  const importCharacters = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    setPendingImport(null);
    setPendingCampaignImport(null);
    setImportingFile(true);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const backup = normalizeCampaignBackup(parsed);
        if (backup) {
          if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
            throw new Error('Solo el DM propietario puede restaurar un respaldo completo de una campaña compartida. Cambia a una campaña local o pide al propietario que restaure el archivo.');
          }
          const normalized = backup.characters.map(normalizeCharacter);
          const ids = new Set(normalized.map((character) => character.id));
          if (ids.size !== normalized.length) {
            throw new Error('El respaldo contiene personajes con identificadores repetidos.');
          }
          setPendingImport(null);
          setPendingCampaignImport({ ...backup, characters: normalized });
          return;
        }
        if (!Array.isArray(parsed)) {
          if (parsed && typeof parsed === 'object') {
            const single = normalizeCharacter(parsed);
            const exists = characters.some((c) => c.id === single.id);
            if (exists) updateCharacter(single.id, () => single);
            else addCharacter(single);
            setImportError('');
            toast(`Ficha importada: ${single.name}`, 'heal');
            return;
          }
          throw new Error('El archivo debe contener una ficha o lista de fichas');
        }
        const normalized = parsed.map(normalizeCharacter);
        const ids = new Set(normalized.map((c) => c.id));
        if (ids.size !== normalized.length) {
          throw new Error('Hay fichas con el mismo "id"');
        }
        setPendingCampaignImport(null);
        setPendingImport(normalized);
        setImportError('');
      } catch (error) {
        console.error('No se pudo importar el archivo de personajes.', error);
        setImportError(
          error instanceof SyntaxError
            ? 'El archivo no contiene JSON válido. Elige un archivo .json exportado desde la aplicación.'
            : `${error.message || 'No se pudo leer el archivo.'} Puedes elegir otro archivo e intentarlo de nuevo.`,
        );
      } finally {
        setImportingFile(false);
      }
    };
    reader.onerror = (error) => {
      console.error('No se pudo leer el archivo de personajes.', error);
      setImportingFile(false);
      setImportError('No se pudo leer el archivo. Comprueba que siga disponible y vuelve a seleccionarlo.');
    };
    try {
      reader.readAsText(file);
    } catch (error) {
      console.error('No se pudo abrir el archivo de personajes.', error);
      setImportingFile(false);
      setImportError('No se pudo abrir el archivo. Selecciónalo de nuevo e inténtalo otra vez.');
    }
    event.target.value = '';
  };

  const confirmImport = () => {
    if (!pendingImport) return;
    replaceCharacters(pendingImport);
    toast(
      pendingImport.length === 1
        ? 'Se importó 1 ficha'
        : `Se importaron ${pendingImport.length} fichas`,
      'heal',
    );
    setPendingImport(null);
    setImportError('');
  };

  const confirmCampaignImport = () => {
    if (!pendingCampaignImport) return;
    if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
      setImportError('Solo el DM propietario puede restaurar un respaldo completo de una campaña compartida. Cambia a una campaña local o pide al propietario que restaure el archivo.');
      return;
    }
    const importedData = separateCampaignData({
      ...pendingCampaignImport.campaignState,
      dmTopics: pendingCampaignImport.privateCampaignState.dmTopics,
      dmTools: pendingCampaignImport.privateCampaignState.dmTools,
    }, pendingCampaignImport.privateCampaignState);
    replaceCharacters(pendingCampaignImport.characters);
    replaceCampaignState(importedData.shared);
    replacePrivateCampaignState(importedData.privateState);
    toast(`Respaldo de campaña restaurado (${pendingCampaignImport.characters.length} personajes).`, 'heal');
    setPendingCampaignImport(null);
    setImportError('');
  };

  const favoriteCharacterIds = useMemo(
    () => Array.isArray(favoriteIdsByCampaign?.[campaignId])
      ? favoriteIdsByCampaign[campaignId]
      : [],
    [campaignId, favoriteIdsByCampaign],
  );
  const rosterCharacters = useMemo(
    () => characters.map((character) => ({
      ...character,
      isFavorite: favoriteCharacterIds.includes(character.id),
    })),
    [characters, favoriteCharacterIds],
  );
  const heroes = useMemo(
    () => filterAndSortCharacters(rosterCharacters, {
      query: filter,
      classFilter,
      raceFilter,
      levelFilter,
      healthFilter,
      favoritesOnly,
      sortBy,
    }),
    [rosterCharacters, classFilter, favoritesOnly, filter, healthFilter, levelFilter, raceFilter, sortBy],
  );
  const hasRosterFilters = Boolean(
    filter || classFilter !== 'all' || raceFilter !== 'all' ||
      levelFilter !== 'all' || healthFilter !== 'all' || favoritesOnly,
  );
  const classOptions = useMemo(() => rosterClassOptions(characters), [characters]);
  const raceOptions = useMemo(() => rosterRaceOptions(characters), [characters]);
  const recentByCampaign = readLocalValue(RECENT_CHARACTERS_KEY, {});
  const recentCharacterId = recentByCampaign && typeof recentByCampaign === 'object'
    ? recentByCampaign[campaignId]
    : null;
  const recentCharacter = characters.find((character) => character.id === recentCharacterId);
  const primaryCharacter = recentCharacter || characters[0];
  const lowHealthCount = characters.filter(
    (character) => effectiveCurrentHp(character) / effectiveMaxHp(character) <= 0.25,
  ).length;
  const playerRecap = campaignState.playerInfo?.playerRecap || {};

  const avgLevel = characters.length
    ? Math.round(characters.reduce((sum, c) => sum + c.level, 0) / characters.length)
    : 1;
  const dashboardShortcuts = dashboardRole === 'dm'
    ? [
      { icon: 'edit_note', label: 'Preparar', detail: 'Escenas y recursos', onClick: () => navigate('/dm') },
      { icon: 'groups', label: 'Mesa', detail: 'Diario y recursos del grupo', onClick: () => navigate('/mesa') },
      { icon: 'swords', label: 'Combate', detail: 'Encuentros y turnos', onClick: () => navigate('/combate') },
    ]
    : [
      {
        icon: 'person',
        label: 'Personajes',
        detail: characters.length
          ? `${characters.length} ${characters.length === 1 ? 'ficha' : 'fichas'} del grupo`
          : 'Crea o importa una ficha',
        onClick: () => document.getElementById('personajes')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      },
      {
        icon: primaryCharacter ? 'auto_stories' : 'person_add',
        label: primaryCharacter ? 'Grimorio' : 'Crear personaje',
        detail: primaryCharacter ? 'Conjuros y recursos' : 'Diseña tu primer héroe',
        onClick: () => navigate(primaryCharacter ? `/grimorio/${primaryCharacter.id}` : '/forja'),
      },
      { icon: 'groups', label: 'Mesa', detail: 'Diario, pistas y botín', onClick: () => navigate('/mesa') },
    ];
  const setupSteps = [
    {
      id: 'hero',
      label: 'Crea tu primer personaje',
      done: characters.length > 0,
      onClick: () => navigate('/forja'),
    },
    {
      id: 'campaign',
      label: 'Elige o crea una campaña',
      done: Boolean(activeCampaign),
      onClick: () => {
        if (campaignMenuRef.current) campaignMenuRef.current.open = true;
      },
    },
    {
      id: 'table',
      label: 'Abre la mesa',
      done: hasVisitedTable,
      onClick: () => navigate('/mesa'),
    },
  ];

  const nextStep = dashboardRole === 'dm'
    ? {
      eyebrow: 'Tu siguiente paso · DM',
      title: 'Prepara la sesión',
      description: 'Organiza la aventura, los encuentros y las herramientas para dirigir.',
      action: 'Abrir centro de mando',
      note: 'Preparación y combate quedan a un paso.',
    }
    : recentCharacter
      ? {
        eyebrow: 'Tu siguiente paso · Jugador',
        title: 'Vuelve a la aventura',
        description: `Retoma la ficha de ${recentCharacter.name} o sigue con tu grupo en la mesa.`,
        action: `Continuar con ${recentCharacter.name}`,
        note: 'Tu ficha y tu mesa quedan a un paso.',
      }
      : characters.length
        ? {
          eyebrow: 'Tu siguiente paso · Jugador',
          title: 'Elige a tu personaje',
          description: 'Abre una ficha del grupo o continúa la sesión desde la mesa.',
          action: 'Ver personajes',
          note: 'Elige una ficha para continuar.',
        }
        : {
          eyebrow: 'Tu siguiente paso · Jugador',
          title: 'Crea tu primer personaje',
          description: 'Prepara una ficha y empieza a construir tu lugar en la aventura.',
          action: 'Crear personaje',
          note: 'La aventura empieza con tu héroe.',
        };

  const openHeroCodeDialog = () => {
    setHeroCodeError('');
    setHeroCodeOpen(true);
  };

  const importHeroCode = async () => {
    const code = heroCodeDraft.trim();
    if (!code) {
      setHeroCodeError('Pega el código del personaje.');
      return;
    }
    try {
      const hero = decodeCharacterCode(code);
      const exists = characters.some((c) => c.id === hero.id);
      if (exists) updateCharacter(hero.id, () => hero);
      else addCharacter(hero);
      setHeroCodeDraft('');
      setHeroCodeError('');
      setHeroCodeOpen(false);
      setImportError('');
      toast(`Héroe importado: ${hero.name}`, 'heal');
    } catch {
      setHeroCodeError('El código no es válido. Revísalo y vuelve a intentarlo.');
    }
  };

  const runGroupCheck = async () => {
    if (!characters.length) return;
    const dc = Math.max(1, Number(groupCheck.dc) || 10);
    const skillObj = SKILLS.find((s) => s.key === groupCheck.kind);
    const checks = characters.map((c) => {
      const bonus = skillObj
        ? skillTotal(c, skillObj)
        : saveTotal(c, groupCheck.kind.replace('save:', ''));
      return { character: c, bonus };
    });
    const roll = await requestDiceRoll({
      title: 'Tirada grupal',
      dice: checks.map(() => 20),
    });
    if (!roll) return;
    const results = checks.map(({ character, bonus }, index) => {
      const d20 = roll.rolls[index];
      const total = d20 + bonus;
      return { id: character.id, name: character.name, total, ok: total >= dc };
    });
    const passed = results.filter((r) => r.ok).length;
    const groupSuccess = passed >= Math.ceil(characters.length / 2);
    setGroupCheck((g) => ({ ...g, results, groupSuccess }));
    toast(
      `Tirada grupal (${passed}/${characters.length} vs CD ${dc}): ${groupSuccess ? 'Éxito' : 'Fallo'}`,
      groupSuccess ? 'heal' : 'danger',
    );
  };

  const copySessionSummary = async () => {
    const lines = [
      `# Resumen de Sesión — ${activeCampaign?.name || 'Campaña'}`,
      `Héroes (${characters.length}):`,
      ...characters.map(
        (c) =>
          `- **${c.name}** (Nv. ${c.level}) · ${getCharExp(c).toLocaleString('es-ES')} PX · ${c.coins?.po || 0} PO`,
      ),
      `Tesoro común: ${partyLoot.po} PO, ${partyLoot.pp} PP, ${partyLoot.pc} PC`,
    ];
    if (journalEntries.length) {
      lines.push('Notas recientes:');
      journalEntries.slice(0, 5).forEach((j) => lines.push(`- [${j.session} · ${j.tag}] ${j.text}`));
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      toast('Resumen de sesión copiado en Markdown', 'heal');
    } catch {
      toast('No se pudo copiar el resumen', 'danger');
    }
  };

  const continueFromDashboard = () => {
    if (dashboardRole === 'dm') {
      navigate('/dm');
      return;
    }
    if (recentCharacter) {
      navigate(`/hoja/${recentCharacter.id}`);
      return;
    }
    if (characters.length) {
      document.getElementById('personajes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    navigate('/forja');
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <AppHeader>
        <BrandMark />

          <div className="relative z-[60] flex w-full min-w-0 items-center justify-between gap-xs lg:w-auto lg:justify-end lg:gap-sm">
            <details
              ref={campaignMenuRef}
              className="relative z-[70] min-w-0 max-w-60 flex-1 lg:flex-none"
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                }
              }}
            >
              <summary
                aria-label={`Elegir campaña: ${activeCampaign?.name || 'Campaña'}`}
                className="inline-flex min-h-11 w-full max-w-full cursor-pointer list-none items-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-accent-gold hover:border-accent-gold/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent-gold lg:w-auto"
              >
                <Icon name="map" size={18} className="shrink-0 text-accent-gold" />
                <span className="truncate">{activeCampaign?.name || 'Seleccionar campaña'}</span>
                <Icon name="expand_more" size={18} className="shrink-0" />
              </summary>
              <div className="absolute left-0 top-full z-50 mt-xs flex max-h-[calc(100dvh-11rem)] w-64 max-w-[calc(100vw-2rem)] flex-col gap-xs overflow-y-auto overscroll-contain rounded-lg border border-outline/50 bg-surface-1 p-sm shadow-xl">
                {!creatingCampaign && (
                  <>
                    <CampaignSharingStatus
                      campaign={activeCampaign}
                      isCloudSync={isCloudSync}
                      syncStatus={syncStatus}
                      syncLabel={syncLabel}
                      syncTitle={syncTitle}
                      compact
                    />
                    {isCloudSync && !campaigns.some((campaign) => campaign.isRemote) && (
                      <EmptyState
                        compact
                        icon="group_add"
                        title="Aún no tienes una campaña compartida"
                        description="Únete con el enlace que te envió quien dirige la partida."
                        actionLabel="Unirse a campaña"
                        onAction={openJoinInviteDialog}
                      />
                    )}
                    {campaigns.length > 0 && (
                      <>
                        <div className="my-xs border-t border-outline/30" />
                        <span className="px-sm text-label-lg font-semibold text-text-secondary">
                          Cambiar campaña
                        </span>
                        <div className="flex max-h-48 flex-col gap-xs overflow-y-auto">
                          {campaigns.map((campaign) => (
                            <button
                              key={campaign.id}
                              type="button"
                              aria-pressed={campaign.id === activeCampaign?.id}
                              onClick={(event) => {
                                event.currentTarget.closest('details').open = false;
                                switchCampaign(campaign.id);
                              }}
                              className={`inline-flex min-h-11 items-center justify-between gap-sm rounded px-sm text-left text-body-sm hover:bg-surface-2 ${
                                campaign.id === activeCampaign?.id
                                  ? 'bg-surface-2 font-semibold text-accent-gold'
                                  : 'text-text-primary'
                              }`}
                            >
                              <span className="truncate">{campaign.name}</span>
                              {campaign.id === activeCampaign?.id && (
                                <Icon name="check" size={18} className="shrink-0" />
                              )}
                            </button>
                          ))}
                        </div>
                        <div className="my-xs border-t border-outline/30" />
                      </>
                    )}
                  </>
                )}
                {creatingCampaign ? (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (savingCampaign) return;
                      setSavingCampaign(true);
                      setCampaignCreateError('');
                      try {
                        const created = await createCampaign(newCampaignName);
                        if (!created) {
                          setCampaignCreateError('No se pudo crear la campaña. Revisa tu conexión e inténtalo otra vez; el nombre se conservó.');
                          return;
                        }
                        setNewCampaignName('');
                        setCreatingCampaign(false);
                        setAutoOpenInviteCampaignId(created.isRemote ? created.id : '');
                        if (created.isRemote && campaignMenuRef.current) {
                          campaignMenuRef.current.open = false;
                        }
                        toast(
                          created.isRemote
                            ? 'Campaña compartida creada. Prepara la invitación para tu party.'
                            : `Campaña local creada: ${created.name}`,
                          'heal',
                        );
                      } catch (error) {
                        console.error('No se pudo crear la campaña.', error);
                        setCampaignCreateError('No se pudo crear la campaña. Revisa tu conexión e inténtalo otra vez; el nombre se conservó.');
                      } finally {
                        setSavingCampaign(false);
                      }
                    }}
                    className="flex flex-col gap-xs"
                  >
                    <label htmlFor="new-campaign-name" className="text-body-sm text-text-secondary">
                      Nombre de campaña
                    </label>
                    <input
                      id="new-campaign-name"
                      type="text"
                      value={newCampaignName}
                      onChange={(e) => {
                        setNewCampaignName(e.target.value);
                        setCampaignCreateError('');
                      }}
                      className="min-h-11 w-full rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                    />
                    {campaignCreateError && (
                      <p role="alert" className="text-body-sm text-semantic-danger">
                        {campaignCreateError}
                      </p>
                    )}
                    <div className="flex gap-xs">
                      <button
                        type="submit"
                        disabled={savingCampaign || !newCampaignName.trim()}
                        className="min-h-11 flex-1 rounded bg-accent-gold px-sm text-body-sm font-semibold text-on-accent-gold disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingCampaign
                          ? 'Creando…'
                          : isCloudSync
                            ? 'Crear campaña compartida'
                            : 'Crear campaña local'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCreatingCampaign(false);
                          setNewCampaignName('');
                          setCampaignCreateError('');
                        }}
                        className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-secondary"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCampaignCreateError('');
                      setCreatingCampaign(true);
                    }}
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                  >
                    <Icon name="add" size={18} />
                    Nueva campaña…
                  </button>
                )}
                {!creatingCampaign && (
                  <>
                    {activeCampaign?.role === 'owner' && (
                      <>
                        {activeCampaign.inviteCode && (
                          <CampaignInviteShareButton
                            campaign={activeCampaign}
                            toast={toast}
                            autoOpen={autoOpenInviteCampaignId === activeCampaign.id}
                            onAutoClose={handleAutoCloseInvite}
                            onShareStart={() => {
                              if (campaignMenuRef.current) campaignMenuRef.current.open = false;
                            }}
                            className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-accent-gold hover:bg-surface-2"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => renewCampaignInvite(activeCampaign.id)}
                          className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                        >
                          <Icon name="autorenew" size={18} />
                          Generar o renovar enlace
                        </button>
                      </>
                    )}
                    {isCloudSync && (
                      <button
                        type="button"
                        onClick={openJoinInviteDialog}
                        className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                      >
                        <Icon name="group_add" size={18} />
                        Unirse a una campaña
                      </button>
                    )}
                  </>
                )}
              </div>
            </details>
            <button
              type="button"
              onClick={() => navigate('/mesa')}
              className="group inline-flex min-h-11 shrink-0 items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-text-primary transition-[transform,border-color,color,background-color] duration-150 hover:border-accent-gold/50 hover:bg-surface-hover hover:text-accent-gold active:scale-[0.98]"
            >
              <Icon name="groups" size={18} className="shrink-0 text-accent-gold/80 transition-colors group-hover:text-accent-gold" />
              Mesa
            </button>
            <details
              ref={moreMenuRef}
              className="group relative"
              onClick={(event) => {
                if (event.target.closest('button')) event.currentTarget.open = false;
              }}
              onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) {
                  event.currentTarget.open = false;
                }
              }}
            >
              <summary className="inline-flex min-h-11 shrink-0 cursor-pointer list-none items-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-text-primary transition-[transform,border-color,color,background-color] duration-150 hover:border-accent-gold/50 hover:bg-surface-hover hover:text-accent-gold active:scale-[0.98]">
                <Icon name="menu" size={18} className="shrink-0 text-accent-gold/80" />
                Menú
                <Icon name="expand_more" size={18} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="absolute right-0 top-full z-50 mt-xs flex w-60 max-w-[calc(100vw-2rem)] flex-col gap-xs rounded-lg border border-outline/50 bg-surface-1 p-sm shadow-xl">
                <button
                  type="button"
                  onClick={openWelcomeTutorial}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="auto_stories" size={18} />
                  Cómo empezar
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                    navigate('/aprender');
                  }}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="school" size={18} />
                  Guía para principiantes
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                    navigate('/dm');
                  }}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="shield_person" size={18} />
                  Mesa del DM
                </button>
                <button
                  type="button"
                  onClick={(event) => {
                    event.currentTarget.closest('details').open = false;
                    navigate('/combate');
                  }}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="swords" size={18} />
                  Combate
                </button>
                <InstallAppButton toast={toast} />
                <BeginnerModeToggle className="w-full justify-start" showLabel />
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name={soundEnabled ? 'volume_up' : 'volume_off'} size={18} />
                  {soundEnabled ? 'Silenciar sonidos' : 'Activar sonidos'}
                </button>
                <div className="my-xs border-t border-outline/30" />
                <button
                  type="button"
                  onClick={exportCharacters}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="download" size={18} />
                  Exportar personajes
                </button>
                <button
                  type="button"
                  disabled={importingFile}
                  onClick={() => importRef.current?.click()}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2 disabled:cursor-wait disabled:opacity-60"
                >
                  <Icon name={importingFile ? 'progress_activity' : 'upload'} size={18} className={importingFile ? 'motion-safe:animate-spin' : ''} />
                  {importingFile ? 'Leyendo archivo…' : 'Importar archivo'}
                </button>
                <button
                  type="button"
                  onClick={openHeroCodeDialog}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="qr_code" size={18} />
                  Importar por código
                </button>
                {importingFile && (
                  <p role="status" className="px-sm text-label-sm text-text-secondary">
                    Validando el archivo. No cierres la aplicación.
                  </p>
                )}
              </div>
            </details>
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={importCharacters}
            />
          </div>
      </AppHeader>

      {importError && (
        <div
          role="alert"
          className="mx-auto mt-sm flex w-[calc(100%-2rem)] max-w-[1440px] flex-col items-start gap-sm rounded-lg border border-semantic-danger/35 bg-semantic-danger/10 p-sm text-body-sm text-semantic-danger sm:mt-md sm:flex-row sm:items-center sm:justify-between sm:px-lg"
        >
          <span>{importError}</span>
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            disabled={importingFile}
            className="min-h-11 shrink-0 rounded bg-surface-1 px-sm text-label-sm font-semibold text-semantic-danger disabled:opacity-50"
          >
            Elegir otro archivo
          </button>
        </div>
      )}

      <main className="mx-auto flex min-h-screen w-full max-w-[1440px] flex-col gap-xl px-md py-lg page-enter sm:px-lg sm:py-xl">
        <section className="flex flex-col gap-md sm:flex-row sm:items-end sm:justify-between" aria-labelledby="dashboard-title">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-xs text-label-sm font-semibold uppercase tracking-[0.14em] text-accent-gold">
              <Icon name="auto_awesome" size={15} />
              La aventura
            </span>
            <h1 id="dashboard-title" tabIndex="-1" className="fantasy-title mt-xs text-[clamp(1.7rem,7vw,2.6rem)] leading-tight text-text-primary">
              Tu aventura empieza aquí
            </h1>
            <p className="mt-xs max-w-[38rem] text-body-md text-text-secondary">
              Elige tu recorrido y encuentra el siguiente paso de la campaña.
            </p>
          </div>
          <div role="group" aria-label="Elegir recorrido" className="grid w-full grid-cols-2 gap-1 rounded-lg border border-outline/40 bg-surface-1 p-1 sm:w-auto sm:min-w-64">
            {[
              ['player', 'Jugador', 'person'],
              ['dm', 'DM', 'shield_person'],
            ].map(([role, label, icon]) => (
              <button
                key={role}
                type="button"
                aria-pressed={dashboardRole === role}
                onClick={() => setDashboardRole(role)}
                className={`inline-flex min-h-11 items-center justify-center gap-xs rounded px-md text-label-sm font-semibold transition-colors ${
                  dashboardRole === role
                    ? 'bg-accent-gold text-on-accent-gold'
                    : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary'
                }`}
              >
                <Icon name={icon} size={18} />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="campaign-title" className="grid min-w-0 gap-md lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <div className="relative isolate min-h-[15rem] overflow-hidden rounded-lg border border-outline/50 bg-surface-2 sm:min-h-[19rem] lg:min-h-[22rem]">
            <img
              src={campaignCover}
              srcSet={campaignCoverSrcSet}
              sizes="(max-width: 640px) calc(100vw - 24px), (max-width: 1023px) calc(100vw - 32px), 65vw"
              alt={`Portada de ${activeCampaign?.name || 'la campaña'}`}
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/35 to-canvas/5" />
            <div className="absolute inset-0 bg-gradient-to-r from-canvas/55 via-transparent to-transparent" />
            {campaignCover === campaignBanner && (
              <>
                <FaDragon
                  key={dragonRun}
                  className="campaign-dragon-flight"
                  aria-hidden="true"
                  focusable="false"
                />
                <button
                  type="button"
                  onClick={() => setDragonRun((run) => run + 1)}
                  aria-label="Repetir vuelo del dragón"
                  title="Repetir vuelo del dragón"
                  className="campaign-dragon-replay inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-accent-gold/70 bg-canvas/85 text-accent-gold shadow-lg backdrop-blur hover:bg-accent-gold hover:text-on-accent-gold"
                >
                  <Icon name="replay" size={20} />
                </button>
              </>
            )}
            {canEditCampaignCover && (
              <div className="absolute right-3 top-3 z-20 flex flex-wrap justify-end gap-xs">
                <label className="campaign-cover-label relative inline-flex min-h-11 cursor-pointer items-center gap-xs rounded-md border border-outline/50 bg-canvas/85 px-sm text-label-sm font-semibold text-text-primary backdrop-blur transition-colors hover:border-accent-gold/60 hover:text-accent-gold">
                  <Icon name="image" size={16} />
                  <span>{campaignCover === campaignBanner ? 'Elegir portada' : 'Cambiar portada'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="Elegir portada de campaña"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    onChange={handleCampaignCoverChange}
                  />
                </label>
                {campaignCover !== campaignBanner && (
                  <button
                    type="button"
                    onClick={resetCampaignCover}
                    aria-label="Restaurar portada original"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md border border-outline/50 bg-canvas/85 text-text-primary backdrop-blur transition-colors hover:border-accent-gold/60 hover:text-accent-gold"
                  >
                    <Icon name="restart_alt" size={16} />
                  </button>
                )}
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 z-10 p-md sm:p-lg">
              <span className="inline-flex items-center gap-xs text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">
                <Icon name="auto_awesome" size={14} />
                Campaña activa
              </span>
              <h2
                id="campaign-title"
                className="epic-heading mt-xs break-words text-[clamp(1.25rem,3.8vw,1.625rem)] leading-tight text-text-primary drop-shadow-[0_2px_14px_rgba(0,0,0,0.85)]"
              >
                {activeCampaign?.name || 'Tu campaña'}
              </h2>
            </div>
          </div>

          <article className="flex min-w-0 flex-col justify-center rounded-lg border border-outline/40 bg-surface-1 p-md sm:p-lg">
            <span className="text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">
              {nextStep.eyebrow}
            </span>
            <h2 className="epic-heading mt-xs text-title-lg text-text-primary sm:text-headline-lg">
              {nextStep.title}
            </h2>
            <p className="mt-sm text-body-md text-text-secondary">
              {nextStep.description}
            </p>
            {characters.length > 0 && (
              <div className="mt-md flex flex-wrap gap-xs">
                {[
                  ['groups', `${characters.length} ${characters.length === 1 ? 'personaje' : 'personajes'}`],
                  ['trending_up', `Nivel medio ${avgLevel}`],
                  ...(lowHealthCount ? [['warning', `${lowHealthCount} con poca vida`]] : []),
                ].map(([icon, label]) => (
                  <span
                    key={label}
                    className={`inline-flex items-center gap-xs rounded-full border px-sm py-xs text-label-sm ${
                      label.includes('poca vida')
                        ? 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning'
                        : 'border-accent-gold/30 bg-surface-2 text-text-primary'
                    }`}
                  >
                    <Icon name={icon} size={14} className={label.includes('poca vida') ? '' : 'text-accent-gold'} />
                    {label}
                  </span>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={continueFromDashboard}
              className="mt-md inline-flex min-h-12 w-full min-w-0 items-center justify-center gap-xs rounded-md bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold shadow-sm shadow-accent-gold/10 transition-[transform,filter,box-shadow] duration-150 hover:brightness-110 hover:shadow-accent-gold/20 active:scale-[0.98] sm:w-auto sm:self-start"
            >
              <Icon
                name={dashboardRole === 'dm' ? 'shield_person' : recentCharacter ? 'history' : characters.length ? 'groups' : 'person_add'}
                size={18}
              />
              <span className="min-w-0 truncate">{nextStep.action}</span>
            </button>
            <div className="mt-sm flex items-start gap-xs text-label-sm text-text-secondary">
              <Icon name="route" size={16} className="mt-0.5 shrink-0 text-accent-gold" />
              <span>{nextStep.note}</span>
            </div>
            <SetupChecklist steps={setupSteps} />
            {dashboardRole === 'player' && beginnerMode && (
              <button
                type="button"
                onClick={() => navigate('/aprender')}
                className="mt-xs inline-flex min-h-11 items-center gap-xs text-left text-label-sm text-text-secondary transition-colors hover:text-accent-gold"
              >
                <Icon name="school" size={18} />
                ¿Primera vez? Ver guía
              </button>
            )}
          </article>
        </section>

        <section aria-labelledby="quick-actions-title" className="flex flex-col gap-md">
          <div>
            <span className="text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">Accesos rápidos</span>
            <h2 id="quick-actions-title" className="epic-heading mt-xs text-title-lg text-text-primary sm:text-headline-lg">
              Herramientas de la aventura
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-sm sm:grid-cols-3">
            {dashboardShortcuts.map(({ icon, label, detail, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="group flex min-h-[4.5rem] w-full min-w-0 items-center gap-md rounded-lg border border-outline/35 bg-surface-1 p-sm text-left transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-accent-gold/50 hover:bg-surface-2 sm:min-h-28 sm:flex-col sm:items-start sm:justify-between sm:p-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-accent-gold transition-colors group-hover:bg-accent-gold/10">
                  <Icon name={icon} size={21} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body-sm font-semibold text-text-primary">{label}</span>
                  <span className="mt-0.5 block truncate text-label-sm text-text-secondary">{detail}</span>
                </span>
                <Icon name="arrow_forward" size={18} className="shrink-0 text-text-secondary transition-transform group-hover:translate-x-0.5 group-hover:text-accent-gold sm:self-end" />
              </button>
            ))}
          </div>
        </section>

        {(playerRecap.summary || playerRecap.objective || playerRecap.nextLead || playerRecap.knownNames) && (
          <section className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
            <div className="mb-sm flex items-center gap-xs">
              <Icon name="history_edu" size={18} className="text-semantic-magic" />
              <h2 className="epic-heading text-title-md text-semantic-magic">Dónde quedó la aventura</h2>
            </div>
            <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
              {[
                ['Resumen', playerRecap.summary],
                ['Objetivo del grupo', playerRecap.objective],
                ['Siguiente pista', playerRecap.nextLead],
                ['Personas y lugares conocidos', playerRecap.knownNames],
              ].filter(([, value]) => value).map(([label, value]) => (
                <div key={label} className="rounded bg-surface-2 p-sm">
                  <h3 className="text-label-sm font-semibold text-text-primary">{label}</h3>
                  <p className="mt-1 whitespace-pre-wrap text-body-sm text-text-secondary">{value}</p>
                </div>
              ))}
            </div>
            {playerRecap.rewards && (
              <p className="mt-sm text-label-sm text-accent-gold">
                Recompensas: {playerRecap.rewards}
              </p>
            )}
          </section>
        )}

        <section id="personajes" aria-labelledby="roster-heading" className="scroll-mt-24 flex flex-col gap-md">
          <div className="flex flex-col gap-sm lg:flex-row lg:items-start lg:justify-between">
            <h2 id="roster-heading" className="epic-heading text-headline-lg text-accent-gold">
              Personajes ({heroes.length}{hasRosterFilters ? ` de ${characters.length}` : ''})
            </h2>
            {characters.length > 0 && (
              <div className="flex w-full flex-col gap-xs lg:max-w-3xl">
                <div className="flex flex-col gap-xs sm:flex-row">
                  <input
                    ref={searchRef}
                    type="search"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Buscar nombre o clase... (/)"
                    aria-label="Buscar personajes por nombre, clase o raza"
                    className="min-h-11 min-w-0 w-full rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-xs md:grid-cols-5">
                  <select
                    value={classFilter}
                    onChange={(event) => setClassFilter(event.target.value)}
                    aria-label="Filtrar por clase"
                    className="min-h-11 min-w-0 rounded-md border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary"
                  >
                    <option value="all">Todas las clases</option>
                    {classOptions.map((className) => (
                      <option key={className} value={className}>{className}</option>
                    ))}
                  </select>
                  <select
                    value={raceFilter}
                    onChange={(event) => setRaceFilter(event.target.value)}
                    aria-label="Filtrar por raza"
                    className="min-h-11 min-w-0 rounded-md border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary"
                  >
                    <option value="all">Todas las razas</option>
                    {raceOptions.map((race) => (
                      <option key={race} value={race}>{race}</option>
                    ))}
                  </select>
                  <select
                    value={levelFilter}
                    onChange={(event) => setLevelFilter(event.target.value)}
                    aria-label="Filtrar por nivel"
                    className="min-h-11 min-w-0 rounded-md border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary"
                  >
                    <option value="all">Todos los niveles</option>
                    <option value="1-4">Nivel 1-4</option>
                    <option value="5-10">Nivel 5-10</option>
                    <option value="11-20">Nivel 11-20</option>
                  </select>
                  <select
                    value={healthFilter}
                    onChange={(event) => setHealthFilter(event.target.value)}
                    aria-label="Filtrar por estado de salud"
                    className="min-h-11 min-w-0 rounded-md border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary"
                  >
                    <option value="all">Todos los estados</option>
                    <option value="low">Poca vida</option>
                  </select>
                  <select
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value)}
                    aria-label="Ordenar personajes"
                    className="min-h-11 min-w-0 rounded-md border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary"
                  >
                    <option value="default">Orden original</option>
                    <option value="name">Orden: nombre</option>
                    <option value="level-desc">Nivel: mayor</option>
                    <option value="level-asc">Nivel: menor</option>
                    <option value="health-asc">Vida: menor</option>
                    <option value="favorites">Favoritos primero</option>
                  </select>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-xs">
                  <div className="flex flex-wrap gap-xs">
                    <button
                      type="button"
                      aria-pressed={favoritesOnly}
                      onClick={() => setFavoritesOnly((value) => !value)}
                      className={`inline-flex min-h-11 items-center gap-xs rounded-md border px-sm text-label-sm transition-colors ${
                        favoritesOnly
                          ? 'border-accent-gold/60 bg-accent-gold/10 text-accent-gold'
                          : 'border-outline/40 bg-surface-2 text-text-secondary hover:border-accent-gold/40 hover:text-accent-gold'
                      }`}
                    >
                      <Icon name={favoritesOnly ? 'star' : 'star_border'} size={16} />
                      Favoritos
                    </button>
                    <button
                      type="button"
                      aria-pressed={compactView}
                      onClick={() => setCompactView((value) => !value)}
                      className="inline-flex min-h-11 items-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-sm text-label-sm text-text-secondary transition-colors hover:border-accent-gold/40 hover:text-accent-gold"
                    >
                      <Icon name={compactView ? 'view_agenda' : 'grid_view'} size={16} />
                      {compactView ? 'Vista amplia' : 'Vista compacta'}
                    </button>
                  </div>
                  {hasRosterFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilter('');
                        setClassFilter('all');
                        setRaceFilter('all');
                        setLevelFilter('all');
                        setHealthFilter('all');
                        setFavoritesOnly(false);
                      }}
                      className="min-h-11 rounded px-sm text-label-sm text-text-secondary underline-offset-2 hover:text-accent-gold hover:underline"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>
                <span className="text-label-sm text-text-secondary">
                  {hasRosterFilters
                    ? `${heroes.length} de ${characters.length} personajes`
                    : 'Selecciona una ficha para abrirla'}
                </span>
              </div>
            )}
          </div>

          {characters.length === 0 ? (
            <div
              role="status"
              aria-busy={isCampaignLoading}
              className="flex flex-col gap-md rounded-lg border border-dashed border-accent-gold/35 bg-surface-1 p-lg sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-sm">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent-gold/30 bg-accent-gold/10 text-accent-gold">
                  <Icon
                    name={isCampaignLoading ? 'progress_activity' : 'person_add'}
                    size={20}
                    className={isCampaignLoading ? 'motion-safe:animate-spin' : ''}
                  />
                </span>
                <div>
                  <h3 className="epic-heading text-title-md text-accent-gold">
                    {isCampaignLoading ? 'Cargando campaña' : 'Empieza tu aventura'}
                  </h3>
                  <p className="mt-xs text-body-sm text-text-secondary">
                    {isCampaignLoading
                      ? 'Estamos cargando los personajes compartidos.'
                      : 'Aún no hay personajes. Al crear uno, su ficha aparecerá aquí.'}
                  </p>
                </div>
              </div>
            </div>
          ) : heroes.length === 0 ? (
            <div className="flex flex-col gap-sm rounded-lg border border-dashed border-outline/60 bg-surface-1 p-lg sm:flex-row sm:items-center sm:justify-between">
              <p className="text-body-sm text-text-secondary">
                No hay personajes que coincidan con la búsqueda y los filtros seleccionados.
              </p>
              <button
                type="button"
                onClick={() => {
                  setFilter('');
                  setClassFilter('all');
                  setRaceFilter('all');
                  setLevelFilter('all');
                  setHealthFilter('all');
                  setFavoritesOnly(false);
                }}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-label-sm text-text-primary hover:border-accent-gold/50 hover:text-accent-gold"
              >
                <Icon name="filter_alt_off" size={16} />
                Limpiar filtros
              </button>
            </div>
          ) : (
          <div className={`grid grid-cols-1 items-stretch gap-lg ${
            compactView ? 'md:grid-cols-2 xl:grid-cols-4' : 'md:grid-cols-2 lg:grid-cols-3'
          }`}>
            {heroes.map((hero) => (
              <article
                key={hero.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/hoja/${hero.id}`)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && navigate(`/hoja/${hero.id}`)}
                className="group relative bg-surface-1 border-subtle rounded-lg flex flex-col cursor-pointer transition-all duration-200 hover:-translate-y-1 hover:border-accent-gold/50 hover:shadow-[0_16px_40px_rgba(0,0,0,0.5)] focus-visible:border-accent-gold"
              >
                <div className={`relative shrink-0 rounded-t-lg ${compactView ? 'h-36' : 'h-48 md:h-56'}`}>
                  <div className="absolute inset-0 overflow-hidden rounded-t-lg">
                    {hero.portrait ? (
                      <img
                        src={hero.portrait}
                        alt={`Retrato de ${hero.name}`}
                        className="portrait-image absolute inset-0 h-full w-full rounded-t-lg object-cover"
                        style={portraitFocusStyle(hero.portraitFocus)}
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center rounded-t-lg bg-[radial-gradient(circle_at_30%_15%,#242c40,#0d1119_72%)]">
                        <Icon
                          name={hero.icon || 'shield_person'}
                          size={64}
                          className="text-accent-gold/25"
                        />
                      </div>
                    )}
                    <div className="absolute inset-0 rounded-t-lg bg-gradient-to-t from-surface-1 via-surface-1/20 to-transparent" />
                    <button
                      type="button"
                      aria-label={hero.isFavorite
                        ? `Quitar a ${hero.name} de favoritos`
                        : `Añadir a ${hero.name} a favoritos`}
                      aria-pressed={Boolean(hero.isFavorite)}
                      onClick={(event) => {
                        event.stopPropagation();
                        setFavoriteIdsByCampaign((current) => {
                          const currentIds = Array.isArray(current?.[campaignId])
                            ? current[campaignId]
                            : [];
                          const nextIds = hero.isFavorite
                            ? currentIds.filter((id) => id !== hero.id)
                            : [...currentIds, hero.id];
                          return { ...current, [campaignId]: nextIds };
                        });
                      }}
                      className={`absolute right-md top-md z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur transition-colors ${
                        hero.isFavorite
                          ? 'border-accent-gold/60 bg-canvas/85 text-accent-gold'
                          : 'border-outline/50 bg-canvas/75 text-text-primary hover:border-accent-gold/60 hover:text-accent-gold'
                      }`}
                    >
                      <Icon name={hero.isFavorite ? 'star' : 'star_border'} size={20} fill={Boolean(hero.isFavorite)} />
                    </button>
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-sm p-md">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-xs">
                          <span className="inline-block rounded-full border border-accent-gold/30 bg-accent-gold/15 px-sm py-0.5 text-label-sm font-bold text-accent-gold backdrop-blur tabular-data">
                            Nivel {hero.level}
                          </span>
                          {effectiveCurrentHp(hero) / effectiveMaxHp(hero) <= 0.25 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-semantic-warning/50 bg-canvas/85 px-sm py-0.5 text-label-sm font-semibold text-semantic-warning backdrop-blur">
                              <Icon name="warning" size={13} />
                              Poca vida
                            </span>
                          )}
                        </div>
                        <h3 className="epic-heading mt-xs truncate text-headline-lg text-text-primary drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
                          {hero.name}
                        </h3>
                        <p className="truncate text-body-sm text-text-secondary">{hero.classLine}</p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className={`flex flex-1 flex-col justify-between ${
                  compactView ? 'gap-sm p-md pt-sm' : 'gap-md p-lg pt-sm'
                }`}>
                  <div className="flex flex-col gap-md">
                    <div className="grid grid-cols-3 gap-sm text-center">
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">PG</span>
                        <span className={`font-stat text-stat-lg tabular-data ${hpTextClass(hero)}`}>
                          {effectiveCurrentHp(hero)}/{effectiveMaxHp(hero)}
                        </span>
                      </div>
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">CA</span>
                        <span className="font-stat text-stat-lg text-accent-gold tabular-data">{hero.ac}</span>
                      </div>
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">Inic.</span>
                        <span className="font-stat text-stat-lg text-text-primary tabular-data">
                          {signed(mod(hero.stats.des))}
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <div
                        className={
                          hpPct(hero) >= 50
                            ? 'h-full bg-semantic-hp'
                            : hpPct(hero) >= 25
                              ? 'h-full bg-semantic-warning'
                              : 'h-full bg-semantic-danger'
                        }
                        style={{ width: `${hpPct(hero)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-sm pt-sm border-t border-outline/30">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/hoja/${hero.id}`);
                      }}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-xs rounded-md bg-accent-gold px-md py-sm text-label-lg font-semibold text-on-accent-gold transition-[transform,filter,box-shadow] duration-150 hover:brightness-110 hover:shadow-md hover:shadow-accent-gold/10 active:scale-[0.98]"
                    >
                      <Icon name="description" size={18} />
                      Abrir Hoja
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(
                          Object.keys(hero.slots || {}).length ? `/grimorio/${hero.id}` : `/hoja/${hero.id}`,
                        );
                      }}
                      className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md py-sm text-label-lg text-text-secondary transition-[transform,border-color,color,background-color] duration-150 hover:border-accent-gold/50 hover:bg-surface-hover hover:text-accent-gold active:scale-[0.98]"
                    >
                      <Icon
                        name={Object.keys(hero.slots || {}).length ? 'auto_stories' : 'inventory_2'}
                        size={18}
                      />
                      {Object.keys(hero.slots || {}).length ? 'Grimorio' : 'Equipo'}
                    </button>
                  </div>
                </div>
              </article>
            ))}

            <article className="bg-surface-1/60 border-2 border-dashed border-outline/60 hover:border-accent-gold rounded-lg p-lg flex flex-col items-center justify-center text-center gap-md transition-colors min-h-[340px]">
              <div className="w-14 h-14 rounded-full bg-surface-2 border-ornate flex items-center justify-center text-accent-gold">
                <Icon name="add" size={28} />
              </div>
              <div>
                <h3 className="epic-heading text-title-md text-accent-gold">Añadir personaje</h3>
                <p className="text-body-sm text-text-secondary mt-xs max-w-[20rem]">
                  Crea otra ficha para esta campaña.
                </p>
              </div>
              <button
                onClick={() => navigate('/forja')}
                className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-accent-gold/50 bg-surface-2 px-lg py-sm text-label-lg font-semibold text-accent-gold transition-[transform,border-color,background-color,box-shadow] duration-150 hover:bg-surface-hover hover:shadow-md hover:shadow-accent-gold/10 active:scale-[0.98]"
              >
                <Icon name="person_add" size={18} />
                Crear personaje
              </button>
            </article>
          </div>
          )}
        </section>

        <CampaignHistoryPanel
          campaignId={campaignId}
          isRemote={Boolean(activeCampaign?.isRemote)}
          isOwner={activeCampaign?.role === 'owner'}
          toast={toast}
        />

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-sm">
            <span className="flex items-center gap-sm">
              <Icon name="settings" size={18} className="text-accent-gold" />
              <span>
                <span className="epic-heading block text-title-md text-accent-gold">
                  Herramientas de campaña
                </span>
                <span className="text-body-sm text-text-secondary">
                  Descansos, tiradas, botín y diario
                </span>
              </span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="shrink-0 text-text-secondary transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="visibility" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">
                Exploración y Pasivas del Grupo
              </span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md overflow-x-auto flex flex-col gap-md">
            {characters.length > 0 && (
              <div className="flex flex-wrap items-center gap-sm">
                <button
                  type="button"
                  onClick={() => {
                    restParty('short');
                    toast('Descanso corto grupal completado', 'gold');
                  }}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="coffee" size={14} />
                  Descanso Corto del Grupo
                </button>
                <button
                  type="button"
                  onClick={exportFullCampaign}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="save" size={14} />
                  Respaldo Campaña
                </button>
                <button
                  type="button"
                  onClick={copySessionSummary}
                  className="inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="summarize" size={14} />
                  Resumen de Sesión
                </button>
              </div>
            )}
            {characters.length > 0 && (
              <div className="flex flex-wrap items-center gap-xs p-sm rounded bg-surface-2 border-subtle">
                <span className="text-label-sm text-text-secondary font-semibold">Tirada grupal:</span>
                <select
                  value={groupCheck.kind}
                  onChange={(e) => setGroupCheck((g) => ({ ...g, kind: e.target.value }))}
                  className="px-xs py-1 rounded bg-surface-1 border-subtle text-label-sm text-text-primary"
                >
                  <option value="sigilo">Sigilo</option>
                  <option value="percepcion">Percepción</option>
                  <option value="atletismo">Atletismo</option>
                  <option value="save:des">Salv. DES</option>
                  <option value="save:con">Salv. CON</option>
                  <option value="save:sab">Salv. SAB</option>
                </select>
                <span className="text-label-sm text-text-secondary">CD</span>
                <input
                  type="number"
                  min="1"
                  value={groupCheck.dc}
                  onChange={(e) => setGroupCheck((g) => ({ ...g, dc: e.target.value }))}
                  className="w-14 px-xs py-1 rounded bg-surface-1 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <button
                  type="button"
                  onClick={runGroupCheck}
                  className="px-sm py-1 rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                >
                  Tirar grupo
                </button>
                {groupCheck.results && (
                  <div className="flex flex-wrap items-center gap-xs ml-auto">
                    {groupCheck.results.map((r) => (
                      <span
                        key={r.id}
                        className={`px-2 py-0.5 rounded-full text-label-sm tabular-data ${
                          r.ok ? 'bg-semantic-hp/20 text-semantic-hp' : 'bg-semantic-danger/20 text-semantic-danger'
                        }`}
                      >
                        {r.name}: {r.total}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
            {characters.length === 0 ? (
              <div className="flex flex-col items-start gap-sm rounded-lg border border-dashed border-outline/50 bg-surface-2/40 p-md">
                <p className="text-body-sm text-text-secondary">Todavía no hay héroes en esta campaña.</p>
                <button
                  type="button"
                  onClick={() => navigate('/forja')}
                  className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
                >
                  Crear el primer personaje
                </button>
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="border-b border-outline/40 text-label-sm text-text-secondary uppercase">
                    <th className="py-xs pr-sm font-semibold">Héroe</th>
                    <th className="py-xs px-sm font-semibold text-center">CA</th>
                    <th className="py-xs px-sm font-semibold text-center">PG</th>
                    <th className="py-xs px-sm font-semibold text-center">Perc.</th>
                    <th className="py-xs px-sm font-semibold text-center">Inv.</th>
                    <th className="py-xs px-sm font-semibold text-center">Persp.</th>
                    <th className="py-xs px-sm font-semibold text-center">Marcha</th>
                    <th className="py-xs px-sm font-semibold text-center">Rol viaje</th>
                    <th className="py-xs pl-sm font-semibold text-right">Vel.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline/20 tabular-data">
                  {characters.map((c) => (
                    <tr key={c.id} className="hover:bg-surface-2/50">
                      <td className="py-xs pr-sm font-semibold text-text-primary">{c.name}</td>
                      <td className="py-xs px-sm text-center text-accent-gold font-bold">{c.ac}</td>
                      <td className={`py-xs px-sm text-center font-semibold ${hpTextClass(c)}`}>
                        {effectiveCurrentHp(c)}/{effectiveMaxHp(c)}
                      </td>
                      <td className="py-xs px-sm text-center text-text-primary">{passivePerception(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInvestigation(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInsight(c)}</td>
                      <td className="py-xs px-sm text-center">
                        <select
                          value={c.marchOrder || 'Centro'}
                          onChange={(e) => updateCharacter(c.id, (ch) => ({ ...ch, marchOrder: e.target.value }))}
                          className="bg-surface-2 border-subtle rounded px-1 py-0.5 text-label-sm text-text-primary"
                        >
                          <option value="Vanguardia">Vanguardia</option>
                          <option value="Centro">Centro</option>
                          <option value="Retaguardia">Retaguardia</option>
                        </select>
                      </td>
                      <td className="py-xs px-sm text-center">
                        <select
                          value={c.travelRole || 'Ninguno'}
                          onChange={(e) => updateCharacter(c.id, (ch) => ({ ...ch, travelRole: e.target.value }))}
                          className="bg-surface-2 border-subtle rounded px-1 py-0.5 text-label-sm text-text-primary"
                        >
                          <option value="Ninguno">—</option>
                          <option value="Vigía">Vigía</option>
                          <option value="Navegante">Navegante</option>
                          <option value="Rastreador">Rastreador</option>
                        </select>
                      </td>
                      <td className="py-xs pl-sm text-right text-text-secondary">{effectiveSpeedMeters(c).toLocaleString('es-ES')} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </details>

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="savings" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">
                Tesoro Compartido de la Party
              </span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
            <div className="grid grid-cols-3 gap-sm">
              {[
                ['po', 'PO'],
                ['pp', 'PP'],
                ['pc', 'PC'],
              ].map(([k, lbl]) => (
                <label key={k} className="flex items-center justify-between gap-xs p-sm rounded bg-surface-2 border-subtle text-body-sm">
                  <span className="text-accent-gold font-semibold">{lbl}</span>
                  <input
                    type="number"
                    min="0"
                    value={partyLoot[k] ?? 0}
                    onChange={(e) =>
                      setPartyLoot((l) => ({ ...l, [k]: Math.max(0, Number(e.target.value) || 0) }))
                    }
                    className="w-20 text-right bg-transparent text-text-primary tabular-data focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const txt = lootItemText.trim();
                if (!txt) return;
                setPartyLoot((l) => ({ ...l, items: [...(l.items || []), txt] }));
                setLootItemText('');
              }}
              className="flex items-center gap-xs"
            >
              <input
                type="text"
                value={lootItemText}
                onChange={(e) => setLootItemText(e.target.value)}
                placeholder="Añadir objeto, gema o llave común..."
                className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              />
              <button
                type="submit"
                className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Añadir
              </button>
            </form>
            {(partyLoot.items || []).length > 0 && (
              <div className="flex flex-wrap gap-xs">
                {partyLoot.items.map((it, idx) => (
                  <span
                    key={`${it}-${idx}`}
                    className="inline-flex items-center gap-xs px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                  >
                    {it}
                    <button
                      type="button"
                      onClick={() =>
                        setPartyLoot((l) => ({ ...l, items: l.items.filter((_, i) => i !== idx) }))
                      }
                      className="text-text-muted hover:text-semantic-danger"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </details>

        <details className="bg-surface-1 border-subtle rounded-lg p-md group">
          <summary className="flex items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="menu_book" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">Diario de Campaña</span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const txt = journalForm.text.trim();
                if (!txt) return;
                setJournalEntries((prev) => [
                  { id: crypto.randomUUID(), session: journalForm.session, tag: journalForm.tag, text: txt },
                  ...prev,
                ]);
                setJournalForm((f) => ({ ...f, text: '' }));
              }}
              className="flex flex-wrap items-center gap-xs"
            >
              <input
                type="text"
                value={journalForm.session}
                onChange={(e) => setJournalForm((f) => ({ ...f, session: e.target.value }))}
                className="w-16 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold"
                aria-label="Sesión"
              />
              <select
                value={journalForm.tag}
                onChange={(e) => setJournalForm((f) => ({ ...f, tag: e.target.value }))}
                className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
              >
                {['Misión', 'PNJ', 'Lugar', 'Pista'].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={journalForm.text}
                onChange={(e) => setJournalForm((f) => ({ ...f, text: e.target.value }))}
                placeholder="Añadir entrada de sesión..."
                className="flex-1 min-w-[160px] px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              />
              <button
                type="submit"
                className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Guardar
              </button>
            </form>
            <div className="flex flex-wrap gap-1">
              {['Todos', 'Misión', 'PNJ', 'Lugar', 'Pista'].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setJournalFilter(t)}
                  className={`px-2 py-0.5 rounded-full text-label-sm ${
                    journalFilter === t
                      ? 'bg-accent-gold text-on-accent-gold font-semibold'
                      : 'bg-surface-2 text-text-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {filteredJournalEntries.map((j) => (
                <div
                  key={j.id}
                  className="flex items-start justify-between gap-sm p-xs rounded bg-surface-2 border-subtle text-body-sm"
                >
                  <div>
                    <span className="text-accent-gold font-semibold text-label-sm mr-2">
                      [{j.session} · {j.tag}]
                    </span>
                    <span className="text-text-primary">{j.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setJournalEntries((prev) => prev.filter((x) => x.id !== j.id))}
                    className="text-text-muted hover:text-semantic-danger shrink-0"
                  >
                    ×
                  </button>
                </div>
              ))}
            {filteredJournalEntries.length === 0 && (
              <EmptyState
              compact
              icon="menu_book"
              title={journalEntries.length ? 'No hay notas de este tipo' : 'El diario de campaña está vacío'}
              description={journalEntries.length
                ? 'Prueba otra categoría para encontrar las entradas.'
                : 'Añade la primera nota con el formulario de arriba.'}
              actionLabel={journalEntries.length ? 'Ver todas' : undefined}
              onAction={journalEntries.length ? () => setJournalFilter('Todos') : undefined}
              />
            )}
            <textarea
              rows="3"
              value={campaignNotes}
              onChange={(e) => setCampaignNotes(e.target.value)}
              placeholder="Notas libres de la campaña..."
              aria-label="Diario de Campaña"
              className="inline-editable w-full text-body-sm text-text-secondary p-sm rounded bg-surface-2 border-subtle focus:border-accent-gold"
            />
          </div>
        </details>
          </div>
        </details>
        <footer className="rounded-lg border border-outline/20 bg-surface-1 px-sm py-md text-center text-label-sm text-text-secondary">
          Icono de dragón: <a className="underline underline-offset-2 hover:text-accent-gold" href="https://fontawesome.com/icons/dragon?f=classic&amp;s=solid" target="_blank" rel="noreferrer">Font Awesome Free 6</a>
          {' · '}
          <a className="underline underline-offset-2 hover:text-accent-gold" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
        </footer>
      </main>

      <WelcomeTutorial
        open={welcomeTutorialOpen}
        onFinish={finishWelcomeTutorial}
        onRoleChange={setDashboardRole}
        onPractice={() => navigate('/aprender')}
        onGoToArea={goToTutorialArea}
      />

      <CampaignInviteDialog
        open={joinInviteOpen}
        mode="join"
        inviteCode={joinInviteCode}
        isJoining={joiningInvite}
        errorMessage={joinInviteError}
        onInviteCodeChange={(value) => {
          setJoinInviteCode(value);
          setJoinInviteError('');
        }}
        onJoin={handleJoinCampaign}
        onClose={closeJoinInviteDialog}
      />

      <PromptDialog
        open={heroCodeOpen}
        title="Importar por código"
        label="Pega el código del personaje"
        value={heroCodeDraft}
        onChange={(value) => {
          setHeroCodeDraft(value);
          setHeroCodeError('');
        }}
        onConfirm={importHeroCode}
        onCancel={() => setHeroCodeOpen(false)}
        confirmLabel="Importar"
        placeholder="Pega aquí el código que te compartieron"
        error={heroCodeError}
        multiline
      />
      <ConfirmDialog
        open={Boolean(pendingImport)}
        variant="neutral"
        title="¿Reemplazar las fichas actuales?"
        message={
          characters.length
            ? `Se reemplazarán las ${characters.length} fichas actuales por ${pendingImport?.length === 1 ? '1 ficha importada' : pendingImport?.length ?? 0 + ' fichas importadas'}. Esta acción no se puede deshacer.`
            : `Se añadirán ${pendingImport?.length === 1 ? '1 ficha importada' : pendingImport?.length ?? 0 + ' fichas importadas'}. Esta acción no se puede deshacer.`
        }
        confirmLabel="Importar y Reemplazar"
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmDialog
        open={Boolean(pendingCampaignImport)}
        variant="danger"
        title="¿Restaurar el respaldo de campaña?"
        message={`Se reemplazarán ${characters.length} personajes y todos los datos de la campaña, incluidas las notas privadas del DM. Esta acción no se puede deshacer. El archivo contiene ${pendingCampaignImport?.characters.length || 0} personajes.`}
        confirmLabel="Restaurar respaldo"
        onConfirm={confirmCampaignImport}
        onCancel={() => setPendingCampaignImport(null)}
      />
    </div>
  );
}
