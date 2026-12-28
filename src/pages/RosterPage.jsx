import { hasGrimoire } from '../utils/spellcasting';
import { ClassFrame, LifeFill } from '../components/GameArt';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { FaDragon } from 'react-icons/fa6';
import Icon from '../components/Icon';
import AppSelect from '../components/AppSelect';
import ArmorShield from '../components/ArmorShield';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import PromptDialog from '../components/PromptDialog';
import AppHeader from '../components/AppHeader';
import SetupChecklist from '../components/SetupChecklist';
import MechanicHelp from '../components/MechanicHelp';
import { useMobileLayout } from '../utils/navigation';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import WelcomeTutorial from '../components/WelcomeTutorial';
import { CampaignActivity } from '../components/CampaignAccess';
import { pendingInvite, saveInvite, clearInvite } from '../utils/inviteLinks';
import { turnId } from '../utils/combatSession';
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
import { createCampaignBackup, normalizeCampaignBackup, missingPdfNames, preparePdfRestore, withCampaignPdfs } from '../utils/campaignBackup';
import { getPdfFile, restorePdfFiles } from '../utils/pdfStore';
import { formatLastSyncedAt, getSyncStatusLabel } from '../utils/syncStatus';
import { buildSessionResumeBrief } from '../utils/sessionContinuity';
import { buildJournalKnownReferences, filterJournalEntries, matchJournalEntryReferences } from '../utils/personalJournal';
import mobileBanner from '../assets/art/campaign-mobile.svg';
import './MobileHome.css';
import campaignBanner from '../assets/art/campaign-banner.jpg';
import campaignBanner800 from '../assets/art/campaign-banner-800.webp';
import campaignBanner1200 from '../assets/art/campaign-banner-1200.webp';
import { readImageFile } from '../utils/imageFile';
import { portraitFocusStyle } from '../utils/portraitFocus';

const NOTES_KEY = 'dd5e-campaign-notes-v1';
const WELCOME_TUTORIAL_KEY = 'dd5e-welcome-tutorial-v2';
const ROSTER_FAVORITES_KEY = 'dd5e-roster-favorites-v1';
const EMPTY_PARTY_LOOT = { po: 0, pp: 0, pc: 0, items: [] };

const readIncomingInviteCode = () =>
  new URLSearchParams(window.location.search).get('invite') || pendingInvite();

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

const normalizePartyLoot = (value) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return EMPTY_PARTY_LOOT;
  return {
    ...EMPTY_PARTY_LOOT,
    ...value,
    items: Array.isArray(value.items) ? value.items.filter((item) => typeof item === 'string') : [],
  };
};

function MobileHero({ hero, onOpen }) {
  const pct = hpPct(hero);
  const classLine = hero.classLine?.trim() || '';
  const description = /\d/.test(classLine)
    ? classLine
    : [classLine, 'Nivel ' + hero.level].filter(Boolean).join(' · ');
  return (
    <button type="button" onClick={onOpen} className="home-hero" aria-label={`Abrir ficha de ${hero.name}`}>
      <span className="home-portrait">
        {hero.portrait ? <img src={hero.portrait} alt="" style={portraitFocusStyle(hero.portraitFocus)} />
          : <Icon name={hero.icon || 'shield'} size={30} />}
        <ClassFrame hero={hero} />
      </span>
      <span className="min-w-0">
        <span className="epic-heading block text-title-md">{hero.name}</span>
        <span className="mt-xs block text-label-sm text-text-secondary">{description}</span>
      </span>
      <ArmorShield value={hero.ac} className="h-[3.25rem] w-[2.6rem]" />
      <span className="home-health">
        <span className="flex justify-between text-label-sm text-text-secondary">
          Puntos de golpe
          <b className={hpTextClass(hero)}>{effectiveCurrentHp(hero)} / {effectiveMaxHp(hero)}</b>
        </span>
        <LifeFill pct={pct} value={effectiveCurrentHp(hero)}
          tone={pct >= 50 ? 'bg-semantic-hp' : pct >= 25 ? 'bg-semantic-warning' : 'bg-semantic-danger'} />
      </span>
    </button>
  );
}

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
    dashboardRole, setDashboardRole, tableSelection, accountUser, accountPreferences,
  } = useGame();
  const navigate = useNavigate();
  const mobile = useMobileLayout();
  const syncLabel = getSyncStatusLabel(syncStatus, onlineCount, lastSyncedAt);
  const lastSyncedLabel = formatLastSyncedAt(lastSyncedAt);
  const syncTitle = lastSyncedLabel
    ? `Última sincronización: ${lastSyncedLabel} · ${onlineCount} en línea`
    : 'Esta campaña todavía no se ha sincronizado';
  const [dragonRun, setDragonRun] = useState(0);
  const [favoriteIdsByCampaign, setFavoriteIdsByCampaign] = useState(() =>
    readLocalValue(ROSTER_FAVORITES_KEY, {}),
  );
  const [pendingImport, setPendingImport] = useState(null);
  const [pendingCampaignImport, setPendingCampaignImport] = useState(null);
  const [importError, setImportError] = useState('');
  const [importingFile, setImportingFile] = useState(false);
  const [exportingBackup, setExportingBackup] = useState(false);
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
  const [journalQuery, setJournalQuery] = useState('');
  const [journalForm, setJournalForm] = useState({ session: '#15', tag: 'Misión', text: '' });
  const campaignId = activeCampaign?.id || 'baldur';
  const currentCampaign = useRef(campaignId);
  useEffect(() => {
    currentCampaign.current = campaignId;
    return () => { currentCampaign.current = null; };
  }, [campaignId]);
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
  const knownJournalRefs = useMemo(
    () => buildJournalKnownReferences(campaignState),
    [campaignState],
  );
  const filteredJournalEntries = filterJournalEntries(
    journalEntries.filter((entry) => journalFilter === 'Todos' || entry.tag === journalFilter),
    { query: journalQuery },
  );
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
    clearInvite();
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
      const joined = await joinCampaignByCode(joinInviteCode, setJoinInviteError);
      if (joined) {
        closeJoinInviteDialog();
        setWelcomeTutorialOpen(false);
        navigate(joined.role === 'owner' ? '/dm' : '/mesa', {replace:true});
      }
    } catch (error) {
      console.error('No se pudo completar la unión a la campaña.', error);
      setJoinInviteError('No se pudo completar la unión. Comprueba tu conexión e inténtalo otra vez.');
    } finally {
      setJoiningInvite(false);
    }
  };

  const openJoinInviteDialog = (event) => {
    const menu = event.currentTarget.closest('details');
    if (menu) menu.open = false;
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

  const exportFullCampaign = async () => {
    if (exportingBackup) return;
    setExportingBackup(true);
    try {
      const payload = await withCampaignPdfs(createCampaignBackup({
        campaign: activeCampaign,
        characters,
        campaignState: {
          ...campaignState,
          sharedPartyLoot: partyLoot,
          sharedJournal: journalEntries,
          sharedNotes: campaignNotes,
        },
        privateCampaignState,
      }), getPdfFile);
      if (currentCampaign.current !== campaignId) return;
      const missing = missingPdfNames(payload);
      if (missing.length && !window.confirm(`Faltan originales en este dispositivo.\n${missing.join('\n')}\n\n¿Descargar un respaldo parcial? Para incluirlos, exporta desde el dispositivo donde los importaste.`)) return;
      const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `campana-${campaignId}-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const count = payload.pdfAttachments.reduce((sum, item) => sum + Object.keys(item.files).length, 0);
      toast(`Respaldo ${missing.length ? 'parcial' : 'exportado'} · ${count} PDF originales. Contiene información privada del DM.`, 'gold');
    } catch {
      toast('No se pudo crear el respaldo. Comprueba el acceso a los PDF y el espacio disponible.', 'danger');
    } finally {
      setExportingBackup(false);
    }
  };

  const importCharacters = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImportError('');
    setPendingImport(null);
    setPendingCampaignImport(null);
    setImportingFile(true);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const backup = normalizeCampaignBackup(parsed);
        if (!backup && parsed?.format === 'obsidiana-campaign-backup') throw new Error('El respaldo está incompleto o tiene una versión incompatible.');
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
          setPendingCampaignImport({ ...backup, characters: normalized, targetId: campaignId, missing: missingPdfNames(backup) });
          return;
        }
        if (!Array.isArray(parsed)) {
          if (parsed && typeof parsed === 'object') {
            const single = normalizeCharacter(parsed);
            const exists = characters.some((c) => c.id === single.id);
            const accepted = exists ? updateCharacter(single.id, () => single) : await addCharacter(single);
            if (!accepted) return;
            setImportError('');
            toast(`Ficha importada: ${single.name}`, 'heal');
            return;
          }
          throw new Error('El archivo debe contener una ficha o lista de fichas');
        }
        if (activeCampaign?.role === 'member') throw new Error('Solo el DM puede sustituir el grupo. Importa una ficha individual.');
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
    if (!replaceCharacters(pendingImport)) return;
    toast(
      pendingImport.length === 1
        ? 'Se importó 1 ficha'
        : `Se importaron ${pendingImport.length} fichas`,
      'heal',
    );
    setPendingImport(null);
    setImportError('');
  };

  const confirmCampaignImport = async () => {
    if (!pendingCampaignImport || importingFile || pendingCampaignImport.targetId !== campaignId) return;
    if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
      setImportError('Solo el DM propietario puede restaurar un respaldo completo de una campaña compartida. Cambia a una campaña local o pide al propietario que restaure el archivo.');
      return;
    }
    setImportingFile(true);
    try {
      const { records, state, privateState } = preparePdfRestore(pendingCampaignImport, campaignId);
      const importedData = separateCampaignData(state, privateState);
      await restorePdfFiles(records);
      if (currentCampaign.current !== campaignId) return;
      replaceCharacters(pendingCampaignImport.characters);
      replaceCampaignState(importedData.shared);
      replacePrivateCampaignState(importedData.privateState);
      toast(`Campaña restaurada · ${pendingCampaignImport.characters.length} personajes · ${records.length} entradas con PDF.`, 'heal');
      setImportError('');
    } catch (error) {
      toast(error.message || 'No se pudo restaurar el respaldo.', 'danger');
    } finally {
      setPendingCampaignImport(null);
      setImportingFile(false);
    }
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
  const heroes = rosterCharacters;
  const { playing, presentCharacters, selectCharacter } = tableSelection;
  const table = campaignState.liveTable;
  const dm = dashboardRole === 'dm';
  const myTurn = !dm && playing && table?.activeCharacterId === playing.id;
  const needsSave = playing?.hp?.current === 0 && !playing.dead && !playing.deathSaves?.stable;
  const session = dm ? privateCampaignState.dmTopics?.session : null;
  const dmResume = dm && activeCampaign?.role !== 'member'
    ? buildSessionResumeBrief(privateCampaignState.dmTopics)
    : null;
  const scene = campaignState.playerInfo?.playerBoard?.sceneTitle;
  const lowHealthCount = characters.filter(
    (character) => effectiveCurrentHp(character) / effectiveMaxHp(character) <= 0.25,
  ).length;
  const playerRecap = campaignState.playerInfo?.playerRecap || {};

  const avgLevel = characters.length
    ? Math.round(characters.reduce((sum, c) => sum + c.level, 0) / characters.length)
    : 1;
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

  const nextStep = (() => {
    if (tableSelection.needsAssignment && !isCampaignLoading) {
      return { eyebrow:'Tu grupo', title:'Elige tu personaje', description:'Solicita una ficha libre al DM o crea tu personaje en la mesa.',
        action:'Ver opciones', path:'/mesa', icon:'groups' };
    }
    if (!dm && !playing && (characters.length || activeCampaign?.role === 'member')) {
      return { eyebrow:'Tu grupo', title:'Tu personaje en la mesa',
        description:presentCharacters.length ? 'Elige con quién jugar.' : 'Revisa las fichas disponibles para esta partida.',
        action:'Ir a la mesa',path:'/mesa',icon:'groups' };
    }
    const pending = !dm && playing && Object.values(campaignState.combatSession?.requests || {}).some(r =>
      r && !r.closed && r.heroes?.includes(playing.id) && !r.answers?.[playing.id] &&
      (r.kind !== 'reaction' || r.turn === turnId(table)));
    if (pending && table?.turns?.length) return { eyebrow:'Combate',title:'El DM espera tu respuesta',
      description:playing.name + ', revisa la solicitud en la mesa.',action:'Responder',path:'/mesa#acciones',icon:'swords' };
    const lastView = accountPreferences?.last_views?.[campaignId];
    if (table?.turns?.length) {
      const saving = myTurn && needsSave;
      return {
        eyebrow: 'Combate · Ronda ' + table.round,
        title: myTurn ? 'Es tu turno, ' + playing.name : 'Turno de ' + table.activeName,
        description: saving ? 'Tienes 0 PG. Revisa si debes tirar una salvación contra muerte.' :
          dm ? 'Continúa con el orden de iniciativa y las acciones del grupo.' :
          myTurn ? 'Elige tu acción y envíasela al DM.' : 'Sigue los turnos y responde a las solicitudes del DM.',
        action: dm ? 'Volver al combate' : saving ? 'Salvación contra muerte' : myTurn ? 'Jugar mi turno' : 'Entrar a la mesa',
        path: dm ? '/combate' : saving && !activeCampaign?.isRemote ? '/hoja/' + playing.id + '#salvacion' : '/mesa#acciones',
        icon: 'swords',
      };
    }
    if (dm) {
      const active = session?.status === 'active';
      const resumeSummary = dmResume
        ? [
            dmResume.lastObjective ? `Objetivo: ${dmResume.lastObjective}` : '',
            dmResume.pendingItems.length ? `${dmResume.pendingItems.length} pendiente${dmResume.pendingItems.length === 1 ? '' : 's'}` : '',
            dmResume.lastDecisions ? 'Decisiones archivadas listas' : '',
          ].filter(Boolean).join(' · ')
        : '';
      return { eyebrow: active ? 'Sesión en curso' : 'Director de juego', title: active ? session.title || 'Continuar sesión' : dmResume?.lastTitle ? `Retomar: ${dmResume.lastTitle}` : 'Prepara la sesión',
        description: active ? scene || session.sceneTitle || dmResume?.lastObjective || 'Retoma la última escena.' : resumeSummary || 'Organiza las escenas y los encuentros de tu próxima partida.',
        action: active ? 'Continuar sesión' : 'Preparar campaña', path: active || lastView === 'director' ? '/dm?area=director' : lastView === 'mesa' ? '/dm?area=mesa' : '/dm', icon:'shield_person' };
    }
    if (scene && characters.length) return { eyebrow:'En la mesa', title:scene,
      description:playerRecap.objective || 'Consulta la escena y las pistas del grupo.', action:'Continuar aventura', path:'/mesa', icon:'groups' };
    if (playerRecap.summary && characters.length) return { eyebrow:'Última sesión',title:playerRecap.sessionTitle || 'Dónde quedó la aventura',
      description:playerRecap.objective || 'Recuerda lo ocurrido y consulta la siguiente pista.',action:'Ver resumen',path:'/#resumen',icon:'history_edu' };
    if (playing && activeCampaign?.role === 'member') {
      return { eyebrow:'Tu personaje',title:playing.name,description:playing.classLine || 'Retoma tu aventura.',
        action:lastView === 'sheet' ? 'Abrir ficha' : 'Volver a la mesa',path:lastView === 'sheet' ? '/hoja/'+playing.id : '/mesa',icon:'person' };
    }
    if (playing) return { eyebrow:'Tu personaje',title:playing.name,
      description:playing.classLine || 'Retoma tu aventura.',action:'Abrir ficha',path:'/hoja/' + playing.id,icon:'person' };
    return { eyebrow:'Primera partida',title:'Crea tu primer personaje',description:'Elige su especie, clase y habilidades en la Forja.',action:'Crear personaje',path:'/forja',icon:'person_add' };
  })();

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
      const accepted = exists ? updateCharacter(hero.id, () => hero) : await addCharacter(hero);
      if (!accepted) return;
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

  const mobileHero = mobile && !dm && playing;
  const showBrief = !mobileHero || Boolean(table?.turns?.length || nextStep.path === '/#resumen' || scene);
  const continueFromDashboard = () => navigate(showBrief ? nextStep.path : '/mesa');
  const replayDragon = campaignCover === campaignBanner && (
    <button
      type="button"
      onClick={() => setDragonRun((run) => run + 1)}
      aria-label="Repetir vuelo del dragón"
      title="Repetir vuelo del dragón"
      className="campaign-dragon-replay inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-accent-gold/70 bg-canvas/85 text-accent-gold shadow-lg backdrop-blur hover:bg-accent-gold hover:text-on-accent-gold"
    >
      <Icon name="replay" size={20} />{mobile && <span>Repetir vuelo del dragón</span>}
    </button>
  );
  const coverActions = canEditCampaignCover && (
    <div className={mobile ? "flex flex-wrap gap-xs" : "absolute right-3 top-3 z-20 flex flex-wrap justify-end gap-xs"}>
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
  );
  const homeControls = (
          <div className="home-controls relative z-[60] flex w-full min-w-0 items-center justify-between gap-xs lg:w-auto lg:justify-end lg:gap-sm">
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
                        setDashboardRole('dm');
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
            {activeCampaign?.role !== 'member' && (
          <div role="group" aria-label="Elegir vista de inicio; los permisos de campaña no cambian" className="grid grid-cols-2 gap-1 rounded-lg border border-outline/40 bg-surface-1 p-1 sm:w-auto ">
            {[
              ['player', 'Jugador', 'person'],
              ['dm', 'DM', 'shield_person'],
            ].map(([role, label, icon]) => (
              <button
                key={role}
                type="button"
                aria-pressed={dashboardRole === role}
                onClick={() => setDashboardRole(role)}
                className={`inline-flex min-h-11 items-center justify-center gap-xs rounded px-sm text-label-sm font-semibold transition-colors ${
                  dashboardRole === role
                    ? 'bg-accent-gold/15 text-accent-gold'
                    : 'text-text-secondary hover:bg-surface-2 hover:text-text-primary'
                }`}
              >
                <Icon name={icon} size={18} />
                {label}
              </button>
            ))}
          </div>
            )}
            {activeCampaign?.role !== 'member' && (
              <span className="max-w-48 text-label-sm leading-snug text-text-secondary">
                {dashboardRole === 'dm'
                  ? 'Preparar escenas y dirigir la partida.'
                  : 'Abrir tu ficha y seguir la aventura.'}
              </span>
            )}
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
              <summary aria-label="Gestión" className="inline-flex min-h-11 shrink-0 cursor-pointer list-none items-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md text-body-sm font-semibold text-text-primary transition-[transform,border-color,color,background-color] duration-150 hover:border-accent-gold/50 hover:bg-surface-hover hover:text-accent-gold active:scale-[0.98]">
                <Icon name="menu" size={18} className="shrink-0 text-accent-gold/80" />
                <span className="hidden sm:inline">Gestión</span><span className="sr-only sm:hidden">Gestión</span>
                <Icon name="expand_more" size={18} className="shrink-0 transition-transform group-open:rotate-180" />
              </summary>
              <div className="absolute max-h-[60dvh] overflow-y-auto right-0 top-full z-50 mt-xs flex w-60 max-w-[calc(100vw-2rem)] flex-col gap-xs rounded-lg border border-outline/50 bg-surface-1 p-sm shadow-xl">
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
                  onClick={() => navigate('/cuenta')}
                  className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-body-sm text-text-primary hover:bg-surface-2"
                >
                  <Icon name="person" size={18} />
                  Cuenta y campañas
                </button>
                {mobile && coverActions}
                {mobile && replayDragon}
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
  );

  const sessionStatus = (
    <section aria-label="Estado actual de la partida" className="mt-md rounded-lg border border-outline/30 bg-surface-2/70 p-sm">
      <div className="flex items-center justify-between gap-xs">
        <h3 className="text-label-sm font-semibold uppercase tracking-wide text-text-secondary">Estado de la partida</h3>
        <MechanicHelp ids={['session-status']} />
      </div>
      <dl className="mt-xs grid gap-xs sm:grid-cols-2">
        {[
          ['Campaña', activeCampaign?.name || 'Sin campaña activa'],
          ['Escena para la mesa', scene || campaignState.playerInfo?.session?.sceneTitle || 'Sin escena publicada'],
          ['Combate', table?.turns?.length
            ? `Ronda ${table.round || 1} · ${table.activeName || 'turno pendiente'}`
            : 'Sin combate activo'],
          ['Sincronización', activeCampaign?.isRemote ? syncLabel : 'Solo este dispositivo'],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0 rounded border border-outline/25 bg-surface-1 px-sm py-xs">
            <dt className="text-label-sm text-text-muted">{label}</dt>
            <dd className="mt-0.5 break-words text-label-sm font-semibold text-text-primary">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      {!mobile && <AppHeader>{homeControls}</AppHeader>}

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

      <main className="roster-main mx-auto flex w-full max-w-[1440px] flex-col gap-lg px-md py-md page-enter sm:px-lg sm:py-lg">
        <h1 id="dashboard-title" tabIndex="-1" className="sr-only">Inicio de {activeCampaign?.name || 'Death & Plays'}</h1>
        <section aria-labelledby="campaign-title" className="home-dashboard grid min-w-0 gap-md lg:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
          <div className="home-cover relative isolate min-h-[11rem] overflow-hidden rounded-lg border border-outline/50 bg-surface-2 sm:min-h-[19rem] lg:min-h-[17rem]">
            {mobile && homeControls}
            <img
              src={mobile && campaignCover === campaignBanner ? mobileBanner : campaignCover}
              srcSet={mobile ? undefined : campaignCoverSrcSet}
              sizes="(max-width: 640px) calc(100vw - 24px), (max-width: 1023px) calc(100vw - 32px), 65vw"
              alt={`Portada de ${activeCampaign?.name || 'la campaña'}`}
              fetchPriority="high"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-canvas/95 via-canvas/35 to-canvas/5" />
            <div className="absolute inset-0 bg-gradient-to-r from-canvas/55 via-transparent to-transparent" />
            {campaignCover === campaignBanner && (
              <>
                <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
                  <FaDragon
                    key={dragonRun}
                    className="campaign-dragon-flight"
                    aria-hidden="true"
                    focusable="false"
                  />
                </div>
                {!mobile && replayDragon}
              </>
            )}
            {!mobile && coverActions}
            <div className="home-heading absolute inset-x-0 bottom-0 z-10 p-md sm:p-lg">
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
              {mobile && <p className="mt-xs flex items-center gap-xs text-label-sm text-text-primary">
                <Icon name="map" size={16} />
                {[scene || campaignState.playerInfo?.session?.sceneTitle, table?.turns?.length ? 'Ronda ' + (table.round || 1) : null].filter(Boolean).join(' · ') || (dm ? 'Vista del DM' : 'Jugador')}
              </p>}
            </div>
          </div>

          <article className="home-next flex min-w-0 flex-col justify-center rounded-lg border border-outline/40 bg-surface-1 p-md sm:p-lg">
            {mobileHero && <MobileHero hero={mobileHero} onOpen={() => navigate('/hoja/' + mobileHero.id)} />}
            {showBrief && (
              <div className="home-brief">
                <span className="text-label-sm font-semibold uppercase tracking-[0.12em] text-accent-gold">
                  {nextStep.eyebrow}
                </span>
                <h2 className="epic-heading mt-xs text-title-lg text-text-primary sm:text-headline-lg">
                  {nextStep.title}
                </h2>
                <p className="mt-sm text-body-md text-text-secondary">
                  {nextStep.description}
                </p>
              </div>
            )}
            {characters.length > 0 && (!mobile || dm) && (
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
              {!mobile && <Icon name={nextStep.icon} size={18} />}
              <span className="min-w-0 truncate">{mobileHero && !showBrief ? 'Ir a la mesa' : nextStep.action}</span>
              {mobile && <Icon name="arrow_forward" size={19} />}
            </button>
            {mobile ? (
              <details className="home-status">
                <summary className="cursor-pointer text-label-sm text-text-secondary">Estado de la partida</summary>
                {sessionStatus}
              </details>
            ) : sessionStatus}
            {!characters.length && !activeCampaign?.isRemote && isCloudSync && <button className="mt-sm min-h-11 text-accent-gold text-label-sm" onClick={openJoinInviteDialog}>Unirse a una campaña</button>}
            {beginnerMode && !dm && (!hasVisitedTable || !characters.length) && <details className="mt-sm text-body-sm text-text-secondary">
              <summary className="cursor-pointer py-sm">Primeros pasos</summary>
              <SetupChecklist steps={setupSteps} />
              <button
                type="button"
                onClick={() => navigate('/aprender')}
                className="mt-xs inline-flex min-h-11 items-center gap-xs text-left text-label-sm text-text-secondary transition-colors hover:text-accent-gold"
              >
                <Icon name="school" size={18} />
                ¿Primera vez? Ver guía
              </button>
            </details>}
          </article>
        </section>

        {activeCampaign?.isRemote && accountUser && <CampaignActivity key={accountUser.id+campaignId} cid={campaignId} />}
        <section id="personajes" aria-labelledby="roster-heading" className="scroll-mt-24 flex flex-col gap-md">
          <div className="flex items-center justify-between gap-sm">
            <h2 id="roster-heading" className="epic-heading text-headline-lg text-accent-gold">
              Personajes ({heroes.length})
            </h2>
            {heroes.length > 0 && <span className="text-label-sm text-text-secondary">Selecciona una ficha para abrirla</span>}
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
                    {isCampaignLoading ? 'Cargando campaña' : '¿Ya tienes una ficha?'}
                  </h3>
                  <p className="mt-xs text-body-sm text-text-secondary">
                    {isCampaignLoading
                      ? 'Estamos cargando los personajes compartidos.'
                      : 'Importa un personaje con su código o desde un archivo.'}
                  </p>
                </div>
              </div>
              {!isCampaignLoading && <div className="flex flex-wrap gap-sm sm:ml-auto">
                <button onClick={openHeroCodeDialog} className="min-h-11 rounded border-subtle px-md text-label-sm text-accent-gold">Por código</button>
                <button onClick={() => importRef.current?.click()} disabled={importingFile} className="min-h-11 rounded border-subtle px-md text-label-sm text-text-primary">Desde archivo</button>
              </div>}
            </div>
          ) : (
          <div className="grid grid-cols-1 items-stretch gap-lg md:grid-cols-2 lg:grid-cols-3">
            {heroes.map((hero) => (
              <article
                key={hero.id}
                onClick={() => navigate(`/hoja/${hero.id}`)}
                className="group relative flex cursor-pointer flex-col rounded-lg border-subtle bg-surface-1 transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-accent-gold/50 hover:shadow-[0_16px_40px_rgba(0,0,0,0.4)] active:translate-y-0"
              >
                <div className="relative h-48 shrink-0 rounded-t-lg md:h-56">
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
                    <ClassFrame hero={hero} large />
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

                <div className="flex flex-1 flex-col justify-between gap-md p-lg pt-sm">
                  <div className="flex flex-col gap-md">
                    <div className="grid grid-cols-3 gap-sm text-center">
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">PG</span>
                        <span className={`font-stat text-stat-lg tabular-data ${hpTextClass(hero)}`}>
                          {effectiveCurrentHp(hero)}/{effectiveMaxHp(hero)}
                        </span>
                      </div>
                      <div className="flex items-center justify-center bg-surface-2 border-subtle rounded p-sm">
                        <ArmorShield value={hero.ac} className="h-[3.7rem] w-[2.9rem]" />
                      </div>
                      <div className="bg-surface-2 border-subtle rounded p-sm">
                        <span className="text-label-sm text-text-secondary block">Inic.</span>
                        <span className="font-stat text-stat-lg text-text-primary tabular-data">
                          {signed(mod(hero.stats.des))}
                        </span>
                      </div>
                    </div>

                    <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                      <LifeFill pct={hpPct(hero)} value={effectiveCurrentHp(hero)}
                        tone={hpPct(hero) >= 50 ? 'bg-semantic-hp' : hpPct(hero) >= 25 ? 'bg-semantic-warning' : 'bg-semantic-danger'} />
                    </div>
                  </div>

                  {!dm && presentCharacters.some(character => character.id === hero.id) && hero.id !== playing?.id && (
                    <button type="button"
                      onClick={event => {
                        event.stopPropagation();
                        selectCharacter(hero.id);
                        navigate('/mesa');
                      }}
                      className="min-h-11 w-full truncate rounded-md bg-surface-2 px-sm text-label-lg font-semibold text-accent-gold hover:bg-surface-hover">
                      Elegir a {hero.name} para la mesa
                    </button>
                  )}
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
                          hasGrimoire(hero) ? `/grimorio/${hero.id}` : `/hoja/${hero.id}#equipo`,
                        );
                      }}
                      className="inline-flex min-h-11 items-center justify-center gap-xs rounded-md border border-outline/40 bg-surface-2 px-md py-sm text-label-lg text-text-secondary transition-[transform,border-color,color,background-color] duration-150 hover:border-accent-gold/50 hover:bg-surface-hover hover:text-accent-gold active:scale-[0.98]"
                    >
                      <Icon
                        name={hasGrimoire(hero) ? 'auto_stories' : 'inventory_2'}
                        size={18}
                      />
                      {hasGrimoire(hero) ? 'Grimorio' : 'Equipo'}
                    </button>
                  </div>
                </div>
              </article>
            ))}

            <article className="group min-h-[340px] rounded-lg border-2 border-dashed border-outline/60 bg-surface-1/60 p-lg flex flex-col items-center justify-center text-center gap-md transition-[transform,border-color,background-color,box-shadow] duration-200 hover:-translate-y-1 hover:border-accent-gold/70 hover:bg-surface-1 hover:shadow-[0_16px_40px_rgba(0,0,0,0.35)]">
              <div className="flex h-14 w-14 items-center justify-center rounded-full border border-accent-gold/30 bg-accent-gold/10 text-accent-gold transition-transform duration-200 group-hover:scale-105">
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

        {(playerRecap.summary || playerRecap.objective || playerRecap.nextLead || playerRecap.knownNames || playerRecap.rewards) && (
          <section id="resumen" className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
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

        <CampaignHistoryPanel
          campaignId={campaignId}
          isRemote={Boolean(activeCampaign?.isRemote)}
          isOwner={activeCampaign?.role === 'owner'}
          toast={toast}
        />

        <details id="gestion" className="bg-surface-1 border-subtle rounded-lg p-md group">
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
            <div className="flex flex-wrap items-center gap-sm">
              {characters.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (restParty('short')) toast('Descanso corto completado. Para recuperar PG, gasta dados de golpe en cada ficha.', 'gold');
                  }}
                  className="inline-flex min-h-11 items-center gap-xs px-sm rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="coffee" size={14} />
                  Descanso Corto del Grupo
                </button>
              )}
              <button
                type="button"
                onClick={exportFullCampaign}
                disabled={exportingBackup || importingFile}
                className="inline-flex min-h-11 items-center gap-xs px-sm rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
              >
                <Icon name="save" size={14} />
                {exportingBackup ? 'Preparando respaldo…' : 'Respaldo Campaña'}
              </button>
              {characters.length > 0 && (
                <button
                  type="button"
                  onClick={copySessionSummary}
                  className="inline-flex min-h-11 items-center gap-xs px-sm rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="summarize" size={14} />
                  Resumen de Sesión
                </button>
              )}
            </div>
            {characters.length > 0 && (
              <div className="flex flex-wrap items-center gap-xs p-sm rounded bg-surface-2 border-subtle">
                <span className="text-label-sm text-text-secondary font-semibold">Tirada grupal:</span>
                <AppSelect
                  ariaLabel="Prueba o salvación grupal"
                  value={groupCheck.kind}
                  onChange={(kind) => setGroupCheck((g) => ({ ...g, kind }))}
                  className="min-w-[8.5rem]"
                  options={[
                    { value: 'sigilo', label: 'Sigilo' },
                    { value: 'percepcion', label: 'Percepción' },
                    { value: 'atletismo', label: 'Atletismo' },
                    { value: 'save:des', label: 'Salv. DES' },
                    { value: 'save:con', label: 'Salv. CON' },
                    { value: 'save:sab', label: 'Salv. SAB' },
                  ]}
                />
                <span className="text-label-sm text-text-secondary">CD</span>
                <input
                  type="number"
                  min="1"
                  value={groupCheck.dc}
                  onChange={(e) => setGroupCheck((g) => ({ ...g, dc: e.target.value }))}
                  className="min-h-11 w-16 px-xs rounded bg-surface-1 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <button
                  type="button"
                  onClick={runGroupCheck}
                  className="min-h-11 rounded bg-accent-gold px-sm text-on-accent-gold text-label-sm font-semibold"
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
                    <th className="py-xs px-sm font-semibold text-center">
                      <span className="inline-flex items-center justify-center gap-1">
                        <Icon name="shield" size={14} className="text-accent-gold" />
                        CA
                      </span>
                    </th>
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
                      <td className="py-xs px-sm text-center">
                        <ArmorShield value={c.ac} showLabel={false} className="h-9 w-[1.75rem]" />
                      </td>
                      <td className={`py-xs px-sm text-center font-semibold ${hpTextClass(c)}`}>
                        {effectiveCurrentHp(c)}/{effectiveMaxHp(c)}
                      </td>
                      <td className="py-xs px-sm text-center text-text-primary">{passivePerception(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInvestigation(c)}</td>
                      <td className="py-xs px-sm text-center text-text-primary">{passiveInsight(c)}</td>
                      <td className="py-xs px-sm text-center">
                        <AppSelect
                          ariaLabel={`Orden de marcha de ${c.name}`}
                          value={c.marchOrder || 'Centro'}
                          onChange={(val) => updateCharacter(c.id, (ch) => ({ ...ch, marchOrder: val }))}
                          className="min-w-[7.5rem]"
                          options={['Vanguardia', 'Centro', 'Retaguardia']}
                        />
                      </td>
                      <td className="py-xs px-sm text-center">
                        <AppSelect
                          ariaLabel={`Rol de viaje de ${c.name}`}
                          value={c.travelRole || 'Ninguno'}
                          onChange={(val) => updateCharacter(c.id, (ch) => ({ ...ch, travelRole: val }))}
                          className="min-w-[7rem]"
                          options={[
                            { value: 'Ninguno', label: '—' },
                            { value: 'Vigía', label: 'Vigía' },
                            { value: 'Navegante', label: 'Navegante' },
                            { value: 'Rastreador', label: 'Rastreador' },
                          ]}
                        />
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
                      aria-label={`Quitar ${it} del tesoro compartido`}
                      onClick={() =>
                        setPartyLoot((l) => ({ ...l, items: l.items.filter((_, i) => i !== idx) }))
                      }
                      className="inline-flex min-h-11 min-w-11 items-center justify-center text-text-muted hover:text-semantic-danger"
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
          <summary className="flex min-h-11 items-center justify-between cursor-pointer list-none">
            <span className="flex items-center gap-sm">
              <Icon name="menu_book" size={18} className="text-accent-gold" />
              <span className="epic-heading text-title-md text-accent-gold">Diario de Campaña</span>
              <span className="rounded-full bg-surface-2 px-xs py-0.5 text-label-sm text-text-secondary">Compartido</span>
            </span>
            <Icon
              name="expand_more"
              size={18}
              className="text-text-secondary group-open:rotate-180 transition-transform"
            />
          </summary>
          <div className="mt-md flex flex-col gap-sm">
            <p className="text-label-sm text-text-secondary">
              Notas compartidas del grupo. No incluye notas privadas del Director.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const txt = journalForm.text.trim();
                if (!txt) return;
                setJournalEntries((prev) => [
                  { id: crypto.randomUUID(), session: journalForm.session, tag: journalForm.tag, text: txt, createdAt: new Date().toISOString() },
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
                className="min-h-11 w-20 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold"
                aria-label="Sesión"
              />
              <AppSelect
                ariaLabel="Categoría de entrada del diario"
                value={journalForm.tag}
                onChange={(tag) => setJournalForm((f) => ({ ...f, tag }))}
                className="min-w-[7.5rem]"
                options={['Misión', 'PNJ', 'Lugar', 'Pista']}
              />
              <input
                type="text"
                value={journalForm.text}
                onChange={(e) => setJournalForm((f) => ({ ...f, text: e.target.value }))}
                placeholder="Añadir entrada de sesión..."
                aria-label="Texto de la entrada"
                className="min-h-11 flex-1 min-w-[160px] px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
              />
              <button
                type="submit"
                className="min-h-11 px-md py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Guardar
              </button>
            </form>
            <input
              type="search"
              value={journalQuery}
              onChange={(e) => setJournalQuery(e.target.value)}
              placeholder="Buscar por texto, sesión, misión o lugar…"
              aria-label="Buscar en el diario de campaña"
              className="min-h-11 w-full rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
            />
            <div className="flex flex-wrap gap-xs">
              {['Todos', 'Misión', 'PNJ', 'Lugar', 'Pista'].map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={journalFilter === t}
                  onClick={() => setJournalFilter(t)}
                  className={`min-h-11 px-sm rounded-full text-label-sm ${
                    journalFilter === t
                      ? 'bg-accent-gold text-on-accent-gold font-semibold'
                      : 'bg-surface-2 text-text-secondary'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            {filteredJournalEntries.map((j) => {
              const matches = matchJournalEntryReferences(j, knownJournalRefs);
              return (
                <div
                  key={j.id}
                  className="flex items-start justify-between gap-sm p-sm rounded bg-surface-2 border-subtle text-body-sm [overflow-wrap:anywhere]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="text-accent-gold font-semibold text-label-sm mr-2">
                      [{j.session} · {j.tag}]
                    </span>
                    <span className="text-text-primary">{j.text}</span>
                    {matches.length > 0 && (
                      <div className="mt-xs flex flex-wrap gap-1">
                        {matches.map((match) => (
                          <span key={`${match.kind}-${match.value}`} className="rounded-full bg-surface-1 px-xs py-0.5 text-label-sm text-accent-gold">
                            {match.label}: {match.value}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label="Eliminar entrada del diario"
                    onClick={() => setJournalEntries((prev) => prev.filter((x) => x.id !== j.id))}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center text-text-muted hover:text-semantic-danger shrink-0"
                  >
                    ×
                  </button>
                </div>
              );
            })}
            {filteredJournalEntries.length === 0 && (
              <EmptyState
              compact
              icon="menu_book"
              title={journalEntries.length ? 'No hay notas que coincidan' : 'El diario de campaña está vacío'}
              description={journalEntries.length
                ? 'Prueba otra categoría o limpia la búsqueda.'
                : 'Añade la primera nota con el formulario de arriba.'}
              actionLabel={journalEntries.length ? 'Ver todas' : undefined}
              onAction={journalEntries.length ? () => { setJournalFilter('Todos'); setJournalQuery(''); } : undefined}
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
        onLogin={accountUser?.is_anonymous ? () => {
          if (!saveInvite(joinInviteCode)) return setJoinInviteError('Comprueba el código y permite guardar datos en esta pestaña para continuar.');
          clearInviteQuery();
          navigate('/cuenta/entrar');
        } : undefined}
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
        open={pendingCampaignImport?.targetId === campaignId}
        variant="danger"
        title="¿Restaurar el respaldo de campaña?"
        message={`Se reemplazarán las fichas y los datos de la campaña, incluidas las notas privadas del DM. Esta acción no se puede deshacer. El respaldo contiene ${pendingCampaignImport?.characters.length || 0} personajes y ${pendingCampaignImport?.pdfAttachments.length || 0} entradas con PDF.${pendingCampaignImport?.missing.length ? ' Sin originales adjuntos para ' + pendingCampaignImport.missing.join(', ') + '.' : ''}`}
        confirmLabel={importingFile ? 'Restaurando…' : 'Restaurar respaldo'}
        confirmDisabled={importingFile}
        onConfirm={confirmCampaignImport}
        onCancel={() => { if (!importingFile) setPendingCampaignImport(null); }}
      />
    </div>
  );
}
