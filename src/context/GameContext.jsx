import { announceRest } from '../utils/gameArt';
import useTableSelection from './useTableSelection';
import { recordJournalChanges } from '../utils/personalJournal';
import { playSound, readSoundSettings, saveSoundSettings, subscribeSoundSettings } from '../utils/gameSound';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import kaelenPortrait from '../assets/art/kaelen.jpg';
import lyraPortrait from '../assets/art/lyra.jpg';
import { applyRest, canStartRest, toMetricCharacter } from '../utils/character';
import { removeDemoCharacters } from '../utils/demoCharacters';
import { saveLocalJson } from '../utils/localSave';
import { campaignAction, clearCampaignStorage, omitCampaign, withoutCampaign } from '../utils/campaignRemoval';
import { normalizeCampaignCatalog } from '../utils/campaignCatalog';
import { extractInviteCode } from '../utils/inviteLinks';
import { clearPendingCampaignCharacterSetup, savePendingCampaignCharacterSetup } from '../utils/campaignCharacterSetup';
import { separateCampaignData, stripPrivateCampaignData } from '../utils/campaignState';
import { appendRollHistory, normalizeRollHistory } from '../utils/rollHistory';
import DiceRollDialog from '../components/DiceRollDialog';
import { dieEvent } from '../utils/diceStyle';
import {
  areSyncValuesEqual,
  hasRemoteVersionConflict,
  comparePending,
  resolvePending,
} from '../utils/syncStatus';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { isBuiltinPdfId } from '../utils/campaignLibrary';
import {
  getCampaignResumeTarget, visiblePendingSnapshot,
  getInitialProfile,
  loadOrCreateUserProfile,
  loadUserPreferences,
  saveUserAvatar,
  saveUserDisplayName,
  saveUserPreferences,
} from '../utils/userProfile';
import {
  getGoogleCallbackUrl,
  GOOGLE_AUTH_FLOW_KEY,
  verifyGoogleSession,
  guestSwitchWarning,
} from '../utils/googleAuthFlow';

const STORAGE_KEY = 'dd5e-characters-v1';
const CAMPAIGNS_KEY = 'dd5e-campaigns-v1';
const ACTIVE_CAMPAIGN_KEY = 'dd5e-active-campaign-v1';
const BEGINNER_MODE_KEY = 'dd5e-beginner-mode-v1';
const EMPTY_CAMPAIGN_STATE = {};
const EMPTY_PRIVATE_CAMPAIGN_STATE = {};
const GameContext = createContext(null);

const storageKeyForCampaign = (campaignId) =>
  !campaignId || campaignId === 'baldur' ? STORAGE_KEY : `dd5e-characters-${campaignId}`;
const campaignStateKeyFor = (campaignId) => `dd5e-campaign-state-${campaignId || 'baldur'}`;
const privateCampaignStateKeyFor = (campaignId) =>
  `dd5e-campaign-private-state-${campaignId || 'baldur'}`;
const rollHistoryKeyFor = (campaignId) => `dd5e-roll-history-${campaignId || 'baldur'}`;
const remoteVersionKeyFor = (campaignId, scope) => `dd5e-remote-version-${scope}-${campaignId}`;
const accountMigrationKeyFor = (userId) => `dd5e-account-migration-v1-${userId}`;

const isMissingAssignmentSnapshotRpc = (error) => error?.code === 'PGRST202' || error?.code === '42883';

const readRemoteCampaignSnapshot = async (campaignId, role = 'owner') => {
  const { data, error } = await supabase.rpc('get_campaign_snapshot', {
    target_campaign_id: campaignId,
  });
  if (!error) return { data: (Array.isArray(data) ? data[0] : data) || null, error: null, protected: true };
  if (!isMissingAssignmentSnapshotRpc(error)) return { data: null, error, protected: false };

  if (role === 'member') {
    return {
      data: null,
      error: new Error('Esta campaña necesita activar las asignaciones de personajes en Supabase. Pide al DM que ejecute la versión actual de supabase_character_assignments.sql.'),
      protected: false,
    };
  }

  // Compatibilidad temporal hasta aplicar la migración de asignaciones en Supabase.
  const legacy = await supabase
    .from('campaigns')
    .select('characters, state, updated_at')
    .eq('id', campaignId)
    .maybeSingle();
  return { ...legacy, protected: false };
};

const syncRemoteCampaignSnapshot = async ({ campaignId, characters, state, expectedUpdatedAt, role = 'owner' }) => {
  const { data, error } = await supabase.rpc('sync_campaign_snapshot', {
    target_campaign_id: campaignId,
    target_characters: characters,
    target_state: state,
    expected_updated_at: expectedUpdatedAt,
  });
  if (!error) return { data: (Array.isArray(data) ? data[0] : data) || null, error: null, protected: true };
  if (!isMissingAssignmentSnapshotRpc(error)) return { data: null, error, protected: false };

  if (role === 'member') {
    return {
      data: null,
      error: new Error('Esta campaña necesita activar las asignaciones de personajes en Supabase. Pide al DM que ejecute la versión actual de supabase_character_assignments.sql.'),
      protected: false,
    };
  }

  // La versión anterior sigue funcionando durante el despliegue escalonado.
  let updateQuery = supabase
    .from('campaigns')
    .update({ characters, state, updated_at: nextRemoteTimestamp(expectedUpdatedAt) })
    .eq('id', campaignId);
  updateQuery = typeof expectedUpdatedAt === 'string'
    ? updateQuery.eq('updated_at', expectedUpdatedAt)
    : updateQuery.is('updated_at', null);
  const legacy = await updateQuery.select('updated_at').maybeSingle();
  return {
    data: legacy.data ? { ...legacy.data, characters, state } : null,
    error: legacy.error,
    protected: false,
  };
};

const readAccountMigrationMap = (userId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(accountMigrationKeyFor(userId)) || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const saveAccountMigrationMap = (userId, map) => {
  localStorage.setItem(accountMigrationKeyFor(userId), JSON.stringify(map));
};

const accountAuthMessage = (error) => {
  const message = String(error?.message || '').toLowerCase();
  if (message.includes('invalid login credentials')) return 'El correo o la contraseña no coinciden.';
  if (message.includes('email not confirmed')) return 'Confirma tu correo desde el enlace que te enviamos.';
  if (message.includes('user already registered') || message.includes('already been registered')) {
    return 'Ese correo ya tiene cuenta. Elige “Ya tengo cuenta” e inicia sesión.';
  }
  if (message.includes('manual linking') && (message.includes('disabled') || message.includes('not enabled'))) {
    return 'La vinculación con Google todavía no está habilitada en Supabase. Activa Manual Linking en la configuración de Auth.';
  }
  if (message.includes('identity already exists') || message.includes('identity is already linked')) {
    return 'Ese Google ya está asociado a otra cuenta. Entra desde “Ya tengo cuenta”; las campañas invitadas no se fusionan automáticamente.';
  }
  if (message.includes('provider') && (message.includes('not enabled') || message.includes('unsupported'))) {
    return 'El acceso con Google todavía no está habilitado en Supabase. Activa el proveedor Google en Authentication → Sign In / Providers.';
  }
  if (message.includes('redirect') && (message.includes('not allowed') || message.includes('allow list'))) {
    return 'Supabase bloqueó el retorno de Google. Agrega la dirección /cuenta/google de esta app a Redirect URLs.';
  }
  if (message.includes('password') && (message.includes('short') || message.includes('characters'))) {
    return 'La contraseña no cumple los requisitos de seguridad configurados.';
  }
  if (message.includes('rate limit') || message.includes('too many requests')) {
    return 'Se hicieron demasiados intentos. Espera un poco y vuelve a probar.';
  }
  if (message.includes('network') || message.includes('fetch')) return 'No se pudo conectar. Revisa tu conexión e inténtalo otra vez.';
  return 'No se pudo completar la operación de cuenta. Revisa el correo e inténtalo otra vez.';
};

const readRemoteVersion = (campaignId, scope) => {
  try {
    return localStorage.getItem(remoteVersionKeyFor(campaignId, scope));
  } catch (error) {
    console.error('No se pudo leer la versión sincronizada de la campaña.', error);
    return null;
  }
};

const storeRemoteVersion = (campaignId, scope, version) => {
  if (typeof version !== 'string' || !version) return;
  try {
    localStorage.setItem(remoteVersionKeyFor(campaignId, scope), version);
  } catch (error) {
    console.error('No se pudo guardar la versión sincronizada de la campaña.', error);
  }
};

const nextRemoteTimestamp = (currentTimestamp) => {
  const currentTime = Date.parse(currentTimestamp);
  const nextTime = Number.isFinite(currentTime) ? currentTime + 1 : 0;
  return new Date(Math.max(Date.now(), nextTime)).toISOString();
};

const createPendingSnapshot = (campaignId, scope, pendingKey, value, remoteSnapshot) => {
  const previous = readPendingState(pendingKey);
  return {
    version: crypto.randomUUID(),
    baseUpdatedAt: previous
      ? previous.baseUpdatedAt
      : readRemoteVersion(campaignId, scope),
    baseSnapshot: previous
      ? previous.baseSnapshot
      : remoteSnapshot,
    ...value,
  };
};

const loadRollHistory = (campaignId) => {
  try {
    return normalizeRollHistory(JSON.parse(localStorage.getItem(rollHistoryKeyFor(campaignId)) || '[]'));
  } catch (error) {
    console.error(`No se pudo cargar el historial de tiradas de ${campaignId}.`, error);
    return [];
  }
};

const readPendingState = (key) => {
  try {
    const pending = JSON.parse(localStorage.getItem(key) || 'null');
    return pending && typeof pending === 'object' && !Array.isArray(pending) ? pending : null;
  } catch (error) {
    console.error('No se pudo leer un cambio pendiente de sincronización.', error);
    return null;
  }
};

const clearPendingState = (key, version) => {
  try {
    const current = readPendingState(key);
    if (current?.version === version) localStorage.removeItem(key);
  } catch (error) {
    console.error('No se pudo limpiar un cambio sincronizado.', error);
  }
};

const readStoredCampaignState = (campaignId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(campaignStateKeyFor(campaignId)) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : EMPTY_CAMPAIGN_STATE;
  } catch {
    return EMPTY_CAMPAIGN_STATE;
  }
};

const readStoredPrivateCampaignState = (campaignId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(privateCampaignStateKeyFor(campaignId)) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
};

const loadCampaignData = (campaignId) =>
  separateCampaignData(
    readStoredCampaignState(campaignId),
    readStoredPrivateCampaignState(campaignId),
  );

const loadCampaignState = (campaignId) => loadCampaignData(campaignId).shared;
const loadPrivateCampaignState = (campaignId) => loadCampaignData(campaignId).privateState;

const hasLegacyMeasurements = (characters) =>
  Array.isArray(characters) &&
  characters.some((character) => character?.measurementSystem !== 'metric');

const hasLegacyBaldurData = () => {
  try {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index)).filter(Boolean);
    return keys.some((key) => {
      if (key !== STORAGE_KEY && !key.includes('baldur')) return false;
      const raw = localStorage.getItem(key);
      if (!raw) return false;
      try {
        const value = JSON.parse(raw);
        if (key === STORAGE_KEY && Array.isArray(value)) {
          return value.some((character) => !['kaelen', 'lyra'].includes(character?.id));
        }
        if (Array.isArray(value)) return value.length > 0;
        if (value && typeof value === 'object') return Object.keys(value).length > 0;
        return Boolean(value);
      } catch {
        return raw.trim().length > 0;
      }
    });
  } catch {
    // Si el navegador no permite inspeccionar el almacenamiento, conserva los datos existentes.
    return true;
  }
};

const loadCampaigns = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) || 'null');
    return normalizeCampaignCatalog(parsed, hasLegacyBaldurData());
  } catch {
    /* ignore */
  }
  return [];
};

const PORTRAIT_MIGRATIONS = { kaelen: kaelenPortrait, lyra: lyraPortrait };

const loadCharacters = (campaignId = 'baldur') => {
  try {
    const raw = localStorage.getItem(storageKeyForCampaign(campaignId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      console.error(`Los personajes guardados de ${campaignId} no tienen el formato esperado.`);
      return [];
    }
    const characters = parsed.map((c) => {
      const localPortrait = PORTRAIT_MIGRATIONS[c.id];
      const isExternal = typeof c.portrait === 'string' && c.portrait.startsWith('https://lh3.googleusercontent.com');
      const withPortrait = localPortrait && (!c.portrait || isExternal) ? { ...c, portrait: localPortrait } : c;
      const metricCharacter = toMetricCharacter(withPortrait);
      if (typeof metricCharacter.exp !== 'number') {
        return { ...metricCharacter, exp: Number(metricCharacter.xp) || 0 };
      }
      return metricCharacter;
    });
    return !campaignId || campaignId === 'baldur'
      ? removeDemoCharacters(characters, ['kaelen', 'lyra'])
      : characters;
  } catch (error) {
    console.error(`No se pudieron cargar los personajes guardados de ${campaignId}.`, error);
    return [];
  }
};

export function GameProvider({ children }) {
  const [campaigns, setCampaigns] = useState(loadCampaigns);
  const [activeCampaignId, setActiveCampaignId] = useState(() => {
    try {
      const stored = localStorage.getItem(ACTIVE_CAMPAIGN_KEY);
      return campaigns.some(c => c.id === stored) ? stored : campaigns[0]?.id || null;
    } catch {
      return campaigns[0]?.id || null;
    }
  });
  const [characters, setCharacters] = useState(() => {
    const initialCampaign = loadCampaigns().find((campaign) => campaign.id === activeCampaignId);
    return initialCampaign?.isRemote
      ? []
      : loadCharacters(activeCampaignId);
  });
  const charactersRef = useRef(characters);
  const [campaignStates, setCampaignStates] = useState(() => activeCampaignId
    ? { [activeCampaignId]: loadCampaignState(activeCampaignId) }
    : {});
  const [privateCampaignStates, setPrivateCampaignStates] = useState(() => activeCampaignId
    ? { [activeCampaignId]: loadPrivateCampaignState(activeCampaignId) }
    : {});
  const [rollHistoryByCampaign, setRollHistoryByCampaign] = useState(() => activeCampaignId
    ? { [activeCampaignId]: loadRollHistory(activeCampaignId) }
    : {});
  const [activeDiceRequest, setActiveDiceRequest] = useState(null);
  const currentDiceRollRef = useRef(null);
  const diceRollQueueRef = useRef([]);
  const rollHistory = useMemo(
    () => rollHistoryByCampaign[activeCampaignId] ?? loadRollHistory(activeCampaignId),
    [activeCampaignId, rollHistoryByCampaign],
  );
  const activeCampaign = campaigns.find((campaign) => campaign.id === activeCampaignId) || campaigns[0];
  const catalogRef = useRef(campaigns);
  catalogRef.current = campaigns;
  const [partyChecks, setPartyChecks] = useState({});
  const partyCheckChannelRef = useRef(null);
  const rollHistoryChannelRef = useRef(null);
  const partyCheck = partyChecks[activeCampaignId] || null;
  const activeCampaignIdRef = useRef(activeCampaignId);
  useEffect(() => {
    activeCampaignIdRef.current = activeCampaignId;
  }, [activeCampaignId]);
  const campaignState = campaignStates[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
  const privateCampaignState =
    privateCampaignStates[activeCampaignId] || EMPTY_PRIVATE_CAMPAIGN_STATE;
  const privateCampaignStateRef = useRef(privateCampaignState);
  privateCampaignStateRef.current = privateCampaignState;
  const setCampaignState = useCallback((updater) => {
    if (!activeCampaignId) return;
    setCampaignStates((current) => {
      const previous = current[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
      const next = typeof updater === 'function' ? updater(previous) : updater;
      return { ...current, [activeCampaignId]: next };
    });
  }, [activeCampaignId]);
  const setPrivateCampaignState = useCallback((updater) => {
    if (!activeCampaignId) return;
    setPrivateCampaignStates((current) => {
      const previous = current[activeCampaignId] || {};
      const next = typeof updater === 'function' ? updater(previous) : updater;
      return { ...current, [activeCampaignId]: next };
    });
  }, [activeCampaignId]);
  // En campañas locales, la pantalla de combate y la mesa pueden estar en pestañas distintas.
  useEffect(() => {
    if (!activeCampaignId || activeCampaign?.isRemote) return;
    const receive = event => {
      if (event.storageArea !== localStorage || !event.newValue ||
          (event.key !== campaignStateKeyFor(activeCampaignId) && event.key !== storageKeyForCampaign(activeCampaignId)) ||
          localStorage.getItem(event.key) !== event.newValue) return;
      try {
        const value = JSON.parse(event.newValue);
        if (event.key === campaignStateKeyFor(activeCampaignId) && value && typeof value === 'object' && !Array.isArray(value)) {
          setCampaignState(value);
        } else if (event.key === storageKeyForCampaign(activeCampaignId) && Array.isArray(value)) {
          setCharacters(value);
        }
      } catch { /* Se conserva la última copia válida. */ }
    };
    window.addEventListener('storage', receive);
    return () => window.removeEventListener('storage', receive);
  }, [activeCampaignId, activeCampaign?.isRemote, setCampaignState]);
  const [remoteLoadedCampaignId, setRemoteLoadedCampaignId] = useState(
    isSupabaseConfigured ? null : activeCampaignId,
  );
  const [toasts, setToasts] = useState([]);
  const [soundSettings, setSoundSettings] = useState(readSoundSettings);
  const soundEnabled = soundSettings.volume > 0;
  useEffect(() => subscribeSoundSettings(setSoundSettings), []);
  const [guideLevel, setGuideLevel] = useState(() => {
    try {
      const saved = localStorage.getItem('dd5e-guide-level');
      if (['beginner','intermediate','advanced'].includes(saved)) return saved;
      return localStorage.getItem(BEGINNER_MODE_KEY)==='false' ? 'advanced' : 'beginner';
    } catch {
      return 'beginner';
    }
  });
  const beginnerMode = guideLevel==='beginner';
  const timers = useRef({});
  const skipRemotePush = useRef(false);
  const skipRemotePrivatePush = useRef(false);
  const offlineSnapshotRef = useRef({
    campaignId: activeCampaignId,
    characters,
    campaignState,
    privateCampaignState,
  });
  const remoteSnapshotsRef = useRef({});
  const channelRef = useRef(null);
  const toastRef = useRef(null);
  const lastCloudError = useRef('');
  const campaignPushQueueRef = useRef(Promise.resolve());
  const privatePushQueueRef = useRef(Promise.resolve());
  const [onlineCount, setOnlineCount] = useState(1);
  const [presence, setPresence] = useState(null);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === 'undefined' || navigator.onLine,
  );
  const [syncStatus, setSyncStatus] = useState(() =>
    isSupabaseConfigured && activeCampaign?.isRemote ? 'syncing' : 'local',
  );
  const [syncNotice, setSyncNotice] = useState('');
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [authUser, setAuthUser] = useState(null);
  const authUserRef = useRef(authUser);
  authUserRef.current = authUser;
  const [accountCampaignsStatus, setAccountCampaignsStatus] = useState('idle');
  const [accountCampaignsError, setAccountCampaignsError] = useState('');
  const accountCampaignsRequestRef = useRef(0);
  const [accountProfile, setAccountProfile] = useState(null);
  const [accountProfileStatus, setAccountProfileStatus] = useState('idle');
  const [accountProfileError, setAccountProfileError] = useState('');
  const [accountPreferences, setAccountPreferences] = useState(null);
  const [accountPreferencesStatus, setAccountPreferencesStatus] = useState('idle');
  const accountIdentityRequestRef = useRef(0);
  const accountPreferencesRef = useRef(null);
  const lastCampaignRestoredUserRef = useRef('');
  const [combatUserId, setCombatUserId] = useState('');
  const pendingCampaignStateKeyFor = useCallback(id => `dd5e-pending-campaign-${combatUserId}:${id}`, [combatUserId]);
  const pendingPrivateStateKeyFor = useCallback(id => `dd5e-pending-private-${combatUserId}:${id}`, [combatUserId]);
  const [playerPreview, setPlayerPreview] = useState('');
  const [preferredRole, setDashboardRole] = useState(() => {
    try { return localStorage.getItem('dd5e-dashboard-role-v1') === 'dm' ? 'dm' : 'player'; }
    catch { return 'player'; }
  });
  useEffect(() => {
    try { localStorage.setItem('dd5e-dashboard-role-v1', preferredRole); }
    catch { /* Mantener la elección en memoria. */ }
  }, [preferredRole]);
  const [tableHeroIds, setTableHeroIds] = useState({});
  const tableHeroIdsRef = useRef(tableHeroIds);
  tableHeroIdsRef.current = tableHeroIds;
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [syncRetryCount, setSyncRetryCount] = useState(0);

  useEffect(() => {
    const updateNetworkState = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      if (!activeCampaign?.isRemote) return;
      if (!online) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      setSyncRetryCount((count) => count + 1);
    };
    window.addEventListener('online', updateNetworkState);
    window.addEventListener('offline', updateNetworkState);
    return () => {
      window.removeEventListener('online', updateNetworkState);
      window.removeEventListener('offline', updateNetworkState);
    };
  }, [activeCampaign?.isRemote]);

  const retrySync = useCallback(() => {
    // La sesión invitada también se inicializa al abrir una campaña local.
    if (!activeCampaign?.isRemote && (authReady || !isSupabaseConfigured)) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setSyncStatus('offline');
      return;
    }
    if (!authReady && !activeCampaign?.isRemote) {
      lastCloudError.current = '';
      setSyncNotice('');
      setSyncStatus('local');
    } else {
      setSyncStatus('syncing');
    }
    setSyncRetryCount((count) => count + 1);
  }, [activeCampaign?.isRemote, authReady]);

  const markSyncPending = useCallback(() => {
    if (!activeCampaign?.isRemote) return;
    setSyncStatus(navigator.onLine ? 'pending' : 'offline');
  }, [activeCampaign?.isRemote]);

  const updateCampaignState = useCallback((patch) => {
    markSyncPending();
    const roster = charactersRef.current;
    const publishedAt = new Date().toISOString();
    setCampaignState((current) => {
      const updates = typeof patch === 'function' ? patch(current) : patch;
      return recordJournalChanges(current, { ...current, ...updates }, roster, publishedAt);
    });
  }, [markSyncPending, setCampaignState]);
  const updatePrivateCampaignState = useCallback((patch) => {
    markSyncPending();
    setPrivateCampaignState((current) => {
      const updates = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...updates };
    });
  }, [markSyncPending, setPrivateCampaignState]);
  const replaceCampaignState = useCallback((state) => {
    markSyncPending();
    setCampaignState(state && typeof state === 'object' && !Array.isArray(state) ? state : {});
  }, [markSyncPending, setCampaignState]);
  const replacePrivateCampaignState = useCallback((state) => {
    markSyncPending();
    setPrivateCampaignState(state && typeof state === 'object' && !Array.isArray(state) ? state : {});
  }, [markSyncPending, setPrivateCampaignState]);

  const recordRoll = useCallback((candidate) => {
    if (!activeCampaignId || (candidate?.campaignId && candidate.campaignId !== activeCampaignId)) return;
    const entry = {
      ...candidate,
      id: typeof candidate?.id === 'string' ? candidate.id : crypto.randomUUID(),
      createdAt: typeof candidate?.createdAt === 'string' ? candidate.createdAt : new Date().toISOString(),
    };
    setRollHistoryByCampaign((current) => ({
      ...current,
      [activeCampaignId]: appendRollHistory(
        current[activeCampaignId] || loadRollHistory(activeCampaignId),
        entry,
      ),
    }));
  }, [activeCampaignId]);

  const requestDiceRoll = useCallback(({ title, damage, impact, optionalDamage, dice = damage?.dice, mode, attack, deferCritical }) => {
    if (!Array.isArray(dice) || dice.length === 0 ||
      dice.some((sides) => !Number.isInteger(sides) || sides < 2 || sides > 1000)) {
      return Promise.reject(new Error('La solicitud de dados no es válida.'));
    }
    return new Promise((resolve) => {
      const request = { id: crypto.randomUUID(), title, dice, attack, mode, damage, impact, optionalDamage };
      const finish = result => {
        const detail = (!damage || attack) && dieEvent({ dice, mode, attack, deferCritical }, result?.rolls);
        if (detail) window.dispatchEvent(new CustomEvent('table-event', { detail }));
        resolve(result);
      };
      const queued = { request, resolve: finish };
      if (currentDiceRollRef.current) {
        diceRollQueueRef.current.push(queued);
        return;
      }
      currentDiceRollRef.current = queued;
      setActiveDiceRequest(request);
    });
  }, []);

  const completeDiceRoll = useCallback((result) => {
    // Un segundo clic o un temporizador anterior no debe resolver la siguiente tirada.
    const current = currentDiceRollRef.current;
    if (!current || current.request !== activeDiceRequest) return;
    const next = diceRollQueueRef.current.shift();
    currentDiceRollRef.current = next || null;
    setActiveDiceRequest(next?.request || null);
    current.resolve(result);
  }, [activeDiceRequest]);

  const applyPartyCheckEvent = useCallback((event) => {
    if (!event || event.campaignId !== activeCampaignId) return;
    setPartyChecks((current) => {
      const state = current[activeCampaignId];
      if (event.action === 'request' && event.request?.id) {
        if (state?.request?.id === event.request.id) return current;
        return {
          ...current,
          [activeCampaignId]: { request: event.request, results: [] },
        };
      }
      if (event.action === 'result' && state?.request?.id === event.requestId && event.result?.characterId) {
        const results = (state.results || []).filter(
          (result) => result.characterId !== event.result.characterId,
        );
        return {
          ...current,
          [activeCampaignId]: { ...state, results: [...results, event.result] },
        };
      }
      if (event.action === 'clear' && state?.request?.id === event.requestId) {
        const next = { ...current };
        delete next[activeCampaignId];
        return next;
      }
      return current;
    });
  }, [activeCampaignId]);

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return undefined;
    const channel = new BroadcastChannel(`party-check-${activeCampaignId}`);
    channel.onmessage = ({ data }) => applyPartyCheckEvent(data);
    partyCheckChannelRef.current = channel;
    return () => {
      partyCheckChannelRef.current = null;
      channel.close();
    };
  }, [activeCampaignId, applyPartyCheckEvent]);

  const reportCloudError = useCallback((error) => {
    if (!navigator.onLine) {
      setIsOnline(false);
      setSyncStatus('offline');
      return;
    }
    const message =
      error?.message === 'combat_permission_denied'
        ? 'La mesa rechazó el cambio. Verifica con el DM quién controla la ficha y revisa la versión remota.'
        : error?.code === '42501'
        ? 'No tienes permiso para ese cambio. Revisa tu ficha y tu acceso con el DM.'
        : error?.code === 'anonymous_provider_disabled'
          ? 'Activa los inicios de sesión anónimos en Supabase Auth.'
          : error?.message || 'No se pudo sincronizar con Supabase.';
    setSyncStatus('error');
    if (lastCloudError.current === message) return;
    lastCloudError.current = message;
    setSyncNotice(message);
  }, []);

  const [reviews, setReviews] = useState({});
  const syncReview = [reviews.campaign, reviews.private].find(review =>
    review?.campaignId === activeCampaignId && activeCampaign?.isRemote &&
    (review.scope === 'campaign' || activeCampaign.role === 'owner'));

  const clearReview = useCallback(scope => {
    setReviews(current => current[scope]?.campaignId === activeCampaignId
      ? { ...current, [scope]: null } : current);
  }, [activeCampaignId]);

  const reportSyncConflict = useCallback((scope, pending, remote, updatedAt, differences) => {
    if (activeCampaignIdRef.current !== activeCampaignId) return;
    const review = { campaignId: activeCampaignId, scope, version: pending.version, remote, updatedAt, differences };
    setReviews(current => ({ ...current, [scope]: review }));
    setSyncStatus('error');
    setSyncNotice('');
  }, [activeCampaignId]);

  const resolveSyncConflict = useCallback((review, choices) => {
    if (!activeCampaign?.isRemote || activeCampaignIdRef.current !== review.campaignId ||
        review !== syncReview || !navigator.onLine) return false;
    const shared = review.scope === 'campaign';
    if (!shared && activeCampaign.role !== 'owner') return false;
    const key = shared ? pendingCampaignStateKeyFor(activeCampaignId) : pendingPrivateStateKeyFor(activeCampaignId);
    const resolved = resolvePending(review, readPendingState(key), choices);
    if (!resolved) {
      clearReview(review.scope);
      toastRef.current?.('Los datos cambiaron durante la revisión. Vuelve a comparar las versiones.', 'gold');
      retrySync();
      return false;
    }
    try {
      // Guardar primero la elección. La cola normal vuelve a leer el servidor y
      // comprueba su versión antes de enviar, también si hubo otra edición.
      localStorage.setItem(key, JSON.stringify(resolved));
    } catch {
      toastRef.current?.('No hay espacio para guardar la selección. Conservamos tu copia anterior.', 'danger');
      return false;
    }
    clearReview(review.scope);
    setSyncNotice('');
    setSyncStatus('syncing');
    if (shared) {
      skipRemotePush.current = false;
      setCharacters(resolved.characters);
      setCampaignState(resolved.state);
    } else {
      skipRemotePrivatePush.current = false;
      setPrivateCampaignState(resolved.state);
    }
    return true;
  }, [pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, activeCampaign, activeCampaignId, syncReview, clearReview, retrySync, setCampaignState, setPrivateCampaignState]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    let cancelled = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      const user = session?.user || null;
      if (authUserRef.current && authUserRef.current.id !== user?.id) {
        accountCampaignsRequestRef.current++;
        setTableHeroIds({});
        setPlayerPreview('');
        setReviews({});
        setRemoteLoadedCampaignId(null);
        const local = catalogRef.current.filter(c => !c.isRemote);
        setCampaigns(local);
        if (!local.some(c => c.id === activeCampaignIdRef.current)) {
          const id = local[0]?.id || null;
          setActiveCampaignId(id);
          if (id) {
            setCampaignStates(current => ({ ...current, [id]: loadCampaignState(id) }));
            setPrivateCampaignStates(current => ({ ...current, [id]: loadPrivateCampaignState(id) }));
          }
          setCharacters(loadCharacters(id));
          setSyncStatus('local');
          setSyncNotice('');
        }
      }
      setAuthUser(user);
      setCombatUserId(user?.id || '');
      setAuthReady(Boolean(session));
    });
    const initializeAnonymousSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        reportCloudError(error);
        return;
      }
      if (data.session) {
        if (!cancelled) {
          setAuthUser(data.session.user);
          setCombatUserId(data.session.user.id);
          setAuthReady(true);
        }
        return;
      }
      const { data: login, error: signInError } = await supabase.auth.signInAnonymously();
      if (signInError) {
        reportCloudError(signInError);
        return;
      }
      if (!cancelled) {
        setAuthUser(login.user);
        setCombatUserId(login.user.id);
        setAuthReady(true);
      }
    };
    initializeAnonymousSession();
    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [reportCloudError, syncRetryCount]);

  useEffect(() => {
    const requestId = accountIdentityRequestRef.current + 1;
    accountIdentityRequestRef.current = requestId;
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser) {
      setAccountProfile(null);
      setAccountProfileError('');
      setAccountProfileStatus('idle');
      setAccountPreferences(null);
      accountPreferencesRef.current = null;
      setAccountPreferencesStatus('idle');
      return undefined;
    }

    let cancelled = false;
    const profileFallback = getInitialProfile(authUser);
    accountPreferencesRef.current = null;
    setAccountProfile(profileFallback);
    setAccountProfileError('');
    setAccountProfileStatus('loading');
    setAccountPreferences(null);
    setAccountPreferencesStatus('loading');

    loadOrCreateUserProfile(supabase, authUser).then((profile) => {
      if (cancelled || accountIdentityRequestRef.current !== requestId) return;
      setAccountProfile(profile);
      setAccountProfileStatus('ready');
    }).catch((error) => {
      if (cancelled || accountIdentityRequestRef.current !== requestId) return;
      setAccountProfile(profileFallback);
      setAccountProfileError(error?.code === '42P01' || error?.code === 'PGRST205'
        ? 'El perfil todavía no está disponible. Puedes seguir jugando; los datos de tu partida se mantienen.'
        : 'No pudimos cargar el perfil. Puedes seguir jugando y volver a intentarlo más tarde.');
      setAccountProfileStatus('error');
    });

    loadUserPreferences(supabase, authUser.id).then((preferences) => {
      if (cancelled || accountIdentityRequestRef.current !== requestId) return;
      setAccountPreferences(preferences);
      accountPreferencesRef.current = preferences;
      setAccountPreferencesStatus('ready');
    }).catch(() => {
      if (cancelled || accountIdentityRequestRef.current !== requestId) return;
      const fallback = { user_id: authUser.id, last_campaign_id: null, last_character_ids: {} };
      setAccountPreferences(fallback);
      accountPreferencesRef.current = fallback;
      setAccountPreferencesStatus('error');
    });

    return () => { cancelled = true; };
  }, [authReady, authUser]);

  const refreshAccountCampaigns = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser) {
      return { ok: false, error: 'Inicia sesión para recuperar campañas.' };
    }
    const requestId = accountCampaignsRequestRef.current + 1;
    accountCampaignsRequestRef.current = requestId;
    setAccountCampaignsStatus('loading');
    setAccountCampaignsError('');
    try {
      const { data, error } = await supabase.rpc('list_my_campaigns');
      if (requestId !== accountCampaignsRequestRef.current) return { ok: false, cancelled: true };
      if (error) {
        const message = error.code === 'PGRST202' || error.code === '42883'
          ? 'La lista de campañas necesita la migración supabase_accounts.sql en Supabase.'
          : 'No se pudo recuperar la lista. Revisa la conexión e inténtalo otra vez.';
        setAccountCampaignsError(message);
        setAccountCampaignsStatus('error');
        return { ok: false, error: message };
      }
      const remoteCampaigns = (Array.isArray(data) ? data : []).map((row) => ({
        id: row.campaign_id,
        name: row.campaign_name,
        role: row.campaign_role === 'owner' ? 'owner' : 'member',
        isRemote: true,
      }));
      const current = catalogRef.current;
      const local = current.filter(c => !c.isRemote);
      const activeId = activeCampaignIdRef.current;
      const removed = current.some(c => c.isRemote && c.id === activeId) && !remoteCampaigns.some(c => c.id === activeId);
      if (removed) {
        const fallback = local[0];
        setActiveCampaignId(fallback?.id || null);
        setCharacters(fallback ? loadCharacters(fallback.id) : loadCharacters(null));
        if (fallback) {
          setCampaignStates(states=>({...states,[fallback.id]:loadCampaignState(fallback.id)}));
          setPrivateCampaignStates(states=>({...states,[fallback.id]:loadPrivateCampaignState(fallback.id)}));
        }
        setRemoteLoadedCampaignId(fallback?.id || null);
        setSyncStatus('local');
        setSyncNotice('');
        toastRef.current?.('Ya no tienes acceso a la campaña. Consulta al DM.', 'gold');
      }
      setCampaigns([...local, ...remoteCampaigns.map(campaign => ({
        ...campaign, inviteCode: campaign.role === 'owner' ? current.find(item => item.id === campaign.id)?.inviteCode : undefined,
      }))]);
      setAccountCampaignsStatus('ready');
      return { ok: true, campaigns: remoteCampaigns };
    } catch {
      if (requestId !== accountCampaignsRequestRef.current) return { ok: false, cancelled: true };
      const message = 'No se pudo recuperar la lista. Revisa la conexión e inténtalo otra vez.';
      setAccountCampaignsError(message);
      setAccountCampaignsStatus('error');
      return { ok: false, error: message };
    }
  }, [authReady, authUser]);

  const listCampaignParticipants = useCallback(async (campaignId) => {
    const target = campaigns.find((campaign) => campaign.id === campaignId);
    if (!supabase || !authUser || !target?.isRemote || target.role !== 'owner') {
      return { ok: false, error: 'Solo el DM de una campaña compartida puede consultar sus integrantes.' };
    }
    try {
      const [participantsResult, assignmentsResult] = await Promise.all([
        supabase.rpc('list_campaign_participants', { target_campaign_id: campaignId }),
        supabase.rpc('list_campaign_character_assignments', { target_campaign_id: campaignId }),
      ]);
      if (participantsResult.error) {
        return {
          ok: false,
          error: participantsResult.error.code === 'PGRST202' || participantsResult.error.code === '42883'
            ? 'El panel de integrantes aún no está activado para esta campaña.'
            : 'No se pudo consultar a los integrantes. Vuelve a intentarlo.',
        };
      }
      const assignmentsStatus = assignmentsResult.error
        ? assignmentsResult.error.code === 'PGRST202' || assignmentsResult.error.code === '42883'
          ? 'unavailable'
          : 'error'
        : 'ready';
      return {
        ok: true,
        participants: Array.isArray(participantsResult.data) ? participantsResult.data : [],
        assignments: assignmentsResult.error ? [] : Array.isArray(assignmentsResult.data) ? assignmentsResult.data : [],
        assignmentsStatus,
        assignmentsError: assignmentsStatus === 'error' ? 'No se pudieron consultar las asignaciones. Reintenta.' : '',
      };
    } catch {
      return { ok: false, error: 'No se pudo consultar a los integrantes. Vuelve a intentarlo.' };
    }
  }, [authUser, campaigns]);

  const listCampaignCharacterAssignments = useCallback(async (campaignId) => {
    const target = campaigns.find((campaign) => campaign.id === campaignId);
    if (!supabase || !authUser || !target?.isRemote || !['owner', 'member'].includes(target.role)) {
      return { ok: false, error: 'Las asignaciones solo están disponibles para miembros de una campaña compartida.' };
    }
    try {
      const { data, error } = await supabase.rpc('list_campaign_character_assignments', {
        target_campaign_id: campaignId,
      });
      if (error) {
        return {
          ok: false,
          unavailable: error.code === 'PGRST202' || error.code === '42883',
          error: error.code === 'PGRST202' || error.code === '42883'
            ? 'Las asignaciones todavía no están activadas.'
            : 'No se pudieron revisar las fichas asignadas.',
        };
      }
      return { ok: true, assignments: Array.isArray(data) ? data : [] };
    } catch {
      return { ok: false, error: 'No se pudieron revisar las fichas asignadas.' };
    }
  }, [authUser, campaigns]);

  const subscribeCampaignCharacterAssignments = useCallback((campaignId, onChange) => {
    const target = campaigns.find((campaign) => campaign.id === campaignId);
    if (!supabase || !authUser || !target?.isRemote || !['owner', 'member'].includes(target.role) || typeof onChange !== 'function') {
      return null;
    }
    const channel = supabase
      .channel(`character-assignments-${campaignId}-${authUser.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'campaign_character_assignments',
        filter: `campaign_id=eq.${campaignId}`,
      }, onChange)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [authUser, campaigns]);

  const assignCampaignCharacter = useCallback(async ({ campaignId, characterId, userId }) => {
    const target = campaigns.find((campaign) => campaign.id === campaignId);
    const isOwner = target?.role === 'owner';
    if (!supabase || !authUser || !target?.isRemote || !isOwner) {
      return { ok: false, error: 'Solo el DM puede asignar fichas a otra persona.' };
    }
    try {
      const { data, error } = await supabase.rpc('assign_campaign_character', {
        target_campaign_id: campaignId,
        target_character_id: characterId,
        target_user_id: userId,
      });
      if (error) {
        const message = error.message || '';
        return {
          ok: false,
          error: message.includes('character_already_assigned')
            ? 'Esta ficha ya está asignada. El DM puede cambiar a quién pertenece.'
            : message.includes('campaign_character_not_found')
              ? 'La ficha ya no existe en esta campaña. Actualiza la lista e inténtalo otra vez.'
              : error.code === 'PGRST202' || error.code === '42883'
                ? 'Las asignaciones requieren activar la migración de personajes en Supabase.'
                : 'No se pudo asignar la ficha. Comprueba la conexión e inténtalo de nuevo.',
        };
      }
      return { ok: true, assignment: (Array.isArray(data) ? data[0] : data) || null };
    } catch {
      return { ok: false, error: 'No se pudo asignar la ficha. Comprueba la conexión e inténtalo de nuevo.' };
    }
  }, [authUser, campaigns]);

  const releaseCampaignCharacterAssignment = useCallback(async ({ campaignId, characterId }) => {
    const target = campaigns.find((campaign) => campaign.id === campaignId);
    if (!supabase || !authUser || !target?.isRemote || target.role !== 'owner') {
      return { ok: false, error: 'Solo el DM puede liberar una asignación.' };
    }
    try {
      const { data, error } = await supabase.rpc('release_campaign_character_assignment', {
        target_campaign_id: campaignId,
        target_character_id: characterId,
      });
      if (error) {
        return {
          ok: false,
          error: error.code === 'PGRST202' || error.code === '42883'
            ? 'Las asignaciones requieren activar la migración de personajes en Supabase.'
            : 'No se pudo liberar la ficha. Comprueba la conexión e inténtalo de nuevo.',
        };
      }
      return { ok: true, released: Boolean(data) };
    } catch {
      return { ok: false, error: 'No se pudo liberar la ficha. Comprueba la conexión e inténtalo de nuevo.' };
    }
  }, [authUser, campaigns]);

  useEffect(() => {
    if (!authReady || !authUser) {
      accountCampaignsRequestRef.current += 1;
      setAccountCampaignsStatus('idle');
      setAccountCampaignsError('');
      return;
    }
    refreshAccountCampaigns();
  }, [authReady, authUser, refreshAccountCampaigns]);

  const changeSound = useCallback(patch => {
    const next = { ...soundSettings, ...patch, lastVolume: patch.volume || soundSettings.lastVolume };
    setSoundSettings(next);
    saveSoundSettings(next);
  }, [soundSettings]);
  const toggleSound = useCallback(() => {
    changeSound({ volume: soundEnabled ? 0 : soundSettings.lastVolume });
  }, [changeSound, soundEnabled, soundSettings.lastVolume]);

  useEffect(() => {
    charactersRef.current = characters;
    if (activeCampaign?.isRemote && remoteLoadedCampaignId !== activeCampaignId) return;
    saveLocalJson(storageKeyForCampaign(activeCampaignId), characters, 'la lista de personajes', toastRef.current);
    if (!isSupabaseConfigured || !supabase || !activeCampaign?.isRemote || !authReady) return;
    if (remoteLoadedCampaignId !== activeCampaignId) return;
    if (skipRemotePush.current) {
      skipRemotePush.current = false;
      return;
    }
    const pending = createPendingSnapshot(
      activeCampaignId,
      'campaign',
      pendingCampaignStateKeyFor(activeCampaignId),
      {
        characters,
        state: stripPrivateCampaignData(campaignState),
      },
      remoteSnapshotsRef.current.campaign,
    );
    try {
      localStorage.setItem(pendingCampaignStateKeyFor(activeCampaignId), JSON.stringify(pending));
    } catch (error) {
      console.error('No se pudo guardar una copia local antes de sincronizar.', error);
      toastRef.current?.('No se pudo guardar la copia local de la campaña.', 'danger');
      return;
    }
    if (!navigator.onLine) {
      return;
    }
    const syncCampaign = async () => {
      const pendingKey = pendingCampaignStateKeyFor(activeCampaignId);
      const latestPending = readPendingState(pendingKey);
      if (latestPending?.version !== pending.version) return;
      let pendingToSync = latestPending;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const currentPending = readPendingState(pendingKey);
        if (currentPending?.version !== pending.version) return;

        const { data: remote, error: readError } = await readRemoteCampaignSnapshot(activeCampaignId, activeCampaign?.role);
        // Una acción nueva puede haber reemplazado la copia mientras esperábamos la lectura.
        if (activeCampaignIdRef.current !== activeCampaignId || readPendingState(pendingKey)?.version !== pending.version) return;
        if (readError) {
          reportCloudError(readError);
          return;
        }
        if (!remote) {
          reportCloudError(new Error('No se encontró la campaña para sincronizar.'));
          return;
        }

        const storedPrivate = activeCampaign?.role === 'owner' ? privateCampaignStateRef.current : {};
        const separatedRemote = separateCampaignData(remote.state || {}, storedPrivate);
        const claimedLegacyLibrary = activeCampaign?.role === 'owner' &&
          Array.isArray(remote.state?.pdfLibrary) && !Array.isArray(storedPrivate.pdfLibrary);
        if (claimedLegacyLibrary) setPrivateCampaignState(separatedRemote.privateState);
        const remoteSnapshot = {
          characters: Array.isArray(remote.characters)
            ? remote.characters.map(toMetricCharacter)
            : [],
          state: separatedRemote.shared,
        };
        const merged = comparePending('campaign', pendingToSync, remoteSnapshot);
        if (merged.conflicts.length) {
          reportSyncConflict('campaign', pendingToSync, remoteSnapshot, remote.updated_at, merged.differences);
          return;
        }
        clearReview('campaign');

        const rebasedPending = {
          ...pendingToSync,
          baseUpdatedAt: remote.updated_at,
          baseSnapshot: remoteSnapshot,
          characters: merged.value.characters,
          state: merged.value.state,
        };
        try {
          localStorage.setItem(pendingKey, JSON.stringify(rebasedPending));
        } catch (error) {
          reportCloudError(error);
          return;
        }

        let savedAt = remote.updated_at;
        // Aceptar los datos que ya están en el servidor no genera una nueva versión.
        if (hasLegacyMeasurements(remote.characters) || !areSyncValuesEqual(merged.value, remoteSnapshot)) {
          const { data, error } = await syncRemoteCampaignSnapshot({
            campaignId: activeCampaignId,
            characters: rebasedPending.characters,
            state: rebasedPending.state,
            expectedUpdatedAt: remote.updated_at,
            role: activeCampaign?.role,
          });
          if (activeCampaignIdRef.current !== activeCampaignId) return;
          if (error) {
            if (error.code === '40001' || error.message?.includes('campaign_version_conflict')) {
              pendingToSync = rebasedPending;
              continue;
            }
            reportCloudError(error);
            return;
          }
          if (!data) {
            pendingToSync = rebasedPending;
            continue;
          }
          if (!data.updated_at) {
            reportCloudError(new Error('Falta la confirmación del guardado. Reintenta para verificar tu copia.'));
            return;
          }
          savedAt = data.updated_at;
        }

        clearPendingState(pendingKey, rebasedPending.version);
        storeRemoteVersion(activeCampaignId, 'campaign', savedAt);
        remoteSnapshotsRef.current.campaign = {
          characters: rebasedPending.characters,
          state: rebasedPending.state,
        };
        lastCloudError.current = '';
        const hasPendingChanges =
          readPendingState(pendingKey) ||
          readPendingState(pendingPrivateStateKeyFor(activeCampaignId));
        if (!readPendingState(pendingKey)) {
          skipRemotePush.current = true;
          setCharacters(rebasedPending.characters);
          setCampaignState(rebasedPending.state);
        }
        if (hasPendingChanges) {
          setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
          return;
        }
        setSyncNotice('');
        setSyncStatus(navigator.onLine ? 'synced' : 'offline');
        setLastSyncedAt(new Date());
        return;
      }
      reportCloudError(new Error('La campaña cambió repetidamente durante la sincronización. Vuelve a intentarlo.'));
    };
    const timeoutId = window.setTimeout(() => {
      campaignPushQueueRef.current = campaignPushQueueRef.current
        .catch(reportCloudError)
        .then(syncCampaign)
        .catch(reportCloudError);
    }, 350);
    return () => window.clearTimeout(timeoutId);
  }, [
    characters,
    campaignState,
    activeCampaignId,
    activeCampaign?.isRemote,
    activeCampaign?.role,
    pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, authReady,
    reportCloudError,
    reportSyncConflict,
    clearReview,
    setCampaignState,
    setPrivateCampaignState,
    remoteLoadedCampaignId,
    syncRetryCount,
  ]);

  useEffect(() => {
    if (activeCampaign?.isRemote && remoteLoadedCampaignId !== activeCampaignId) return;
    saveLocalJson(campaignStateKeyFor(activeCampaignId), campaignState, 'la campaña', toastRef.current);
  }, [campaignState, activeCampaignId, activeCampaign?.isRemote, remoteLoadedCampaignId]);

  useEffect(() => {
    if (activeCampaign?.isRemote && (remoteLoadedCampaignId !== activeCampaignId || activeCampaign.role !== 'owner')) return;
    saveLocalJson(privateCampaignStateKeyFor(activeCampaignId), privateCampaignState, 'las notas del DM', toastRef.current);
    if (
      !isSupabaseConfigured ||
      !supabase ||
      !authReady ||
      !activeCampaign?.isRemote ||
      activeCampaign.role !== 'owner' ||
      remoteLoadedCampaignId !== activeCampaignId
    ) return;
    if (skipRemotePrivatePush.current) {
      skipRemotePrivatePush.current = false;
      return;
    }
    const pending = createPendingSnapshot(
      activeCampaignId,
      'private',
      pendingPrivateStateKeyFor(activeCampaignId),
      {
        state: privateCampaignState,
      },
      remoteSnapshotsRef.current.private,
    );
    try {
      localStorage.setItem(pendingPrivateStateKeyFor(activeCampaignId), JSON.stringify(pending));
    } catch (error) {
      console.error('No se pudo guardar una copia local de las notas antes de sincronizar.', error);
      toastRef.current?.('No se pudo guardar la copia local de las notas.', 'danger');
      return;
    }
    if (!navigator.onLine) {
      return;
    }
    const syncPrivateCampaign = async () => {
      const pendingKey = pendingPrivateStateKeyFor(activeCampaignId);
      const latestPending = readPendingState(pendingKey);
      if (latestPending?.version !== pending.version) return;
      let pendingToSync = latestPending;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const currentPending = readPendingState(pendingKey);
        if (currentPending?.version !== pending.version) return;

        const { data: remote, error: readError } = await supabase
          .from('campaign_private_state')
          .select('state, updated_at')
          .eq('campaign_id', activeCampaignId)
          .maybeSingle();
        if (activeCampaignIdRef.current !== activeCampaignId || readPendingState(pendingKey)?.version !== pending.version) return;
        if (readError) {
          reportCloudError(readError);
          return;
        }

        const remoteState = remote?.state || {};
        const merged = comparePending('private', pendingToSync, remoteState);
        if (merged.conflicts.length) {
          reportSyncConflict('private', pendingToSync, remoteState, remote?.updated_at ?? null, merged.differences);
          return;
        }
        clearReview('private');

        const rebasedPending = {
          ...pendingToSync,
          baseUpdatedAt: remote?.updated_at || null,
          baseSnapshot: remoteState,
          state: merged.value || {},
        };
        try {
          localStorage.setItem(pendingKey, JSON.stringify(rebasedPending));
        } catch (error) {
          reportCloudError(error);
          return;
        }

        const updatedAt = nextRemoteTimestamp(remote?.updated_at);
        const values = {
          campaign_id: activeCampaignId,
          state: rebasedPending.state,
          updated_at: updatedAt,
        };
        let result;
        if (remote && areSyncValuesEqual(merged.value, remoteState)) {
          result = { data: remote };
        } else if (remote) {
          let updateQuery = supabase
            .from('campaign_private_state')
            .update(values)
            .eq('campaign_id', activeCampaignId);
          updateQuery = typeof remote.updated_at === 'string'
            ? updateQuery.eq('updated_at', remote.updated_at)
            : updateQuery.is('updated_at', null);
          result = await updateQuery.select('updated_at').maybeSingle();
        } else {
          result = await supabase
            .from('campaign_private_state')
            .insert(values)
            .select('updated_at')
            .maybeSingle();
        }
        if (activeCampaignIdRef.current !== activeCampaignId) return;
        if (result.error) {
          if (result.error.code === '23505') {
            pendingToSync = rebasedPending;
            continue;
          }
          reportCloudError(result.error);
          return;
        }
        if (!result.data) {
          pendingToSync = rebasedPending;
          continue;
        }

        clearPendingState(pendingKey, rebasedPending.version);
        const savedAt = result.data.updated_at || updatedAt;
        storeRemoteVersion(activeCampaignId, 'private', savedAt);
        remoteSnapshotsRef.current.private = rebasedPending.state;
        lastCloudError.current = '';
        const hasPendingChanges =
          readPendingState(pendingCampaignStateKeyFor(activeCampaignId)) ||
          readPendingState(pendingKey);
        if (!readPendingState(pendingKey)) {
          skipRemotePrivatePush.current = true;
          setPrivateCampaignState(rebasedPending.state);
        }
        if (hasPendingChanges) {
          setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
          return;
        }
        setSyncNotice('');
        setSyncStatus(navigator.onLine ? 'synced' : 'offline');
        setLastSyncedAt(new Date());
        return;
      }
      reportCloudError(new Error('Las notas cambiaron repetidamente durante la sincronización. Vuelve a intentarlo.'));
    };
    const timeoutId = window.setTimeout(() => {
      privatePushQueueRef.current = privatePushQueueRef.current
        .catch(reportCloudError)
        .then(syncPrivateCampaign)
        .catch(reportCloudError);
    }, 350);
    return () => window.clearTimeout(timeoutId);
  }, [
    privateCampaignState,
    activeCampaignId,
    activeCampaign?.isRemote,
    activeCampaign?.role,
    pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, authReady,
    remoteLoadedCampaignId,
    reportCloudError,
    reportSyncConflict,
    clearReview,
    setPrivateCampaignState,
    syncRetryCount,
  ]);

  useEffect(() => {
    const previous = offlineSnapshotRef.current;
    const sameCampaign = previous.campaignId === activeCampaignId;
    const campaignChanged = sameCampaign && (
      previous.characters !== characters || previous.campaignState !== campaignState
    );
    const privateChanged = sameCampaign && previous.privateCampaignState !== privateCampaignState;
    offlineSnapshotRef.current = {
      campaignId: activeCampaignId,
      characters,
      campaignState,
      privateCampaignState,
    };

    if (
      !sameCampaign ||
      navigator.onLine ||
      !activeCampaign?.isRemote ||
      remoteLoadedCampaignId === activeCampaignId ||
      (!campaignChanged && !privateChanged)
    ) return;

    if (campaignChanged) {
      const pending = createPendingSnapshot(
        activeCampaignId,
        'campaign',
        pendingCampaignStateKeyFor(activeCampaignId),
        {
          characters,
          state: stripPrivateCampaignData(campaignState),
        },
        remoteSnapshotsRef.current.campaign,
      );
      try {
        localStorage.setItem(
          pendingCampaignStateKeyFor(activeCampaignId),
          JSON.stringify(pending),
        );
      } catch (error) {
        console.error('No se pudo guardar una copia local antes de sincronizar.', error);
      }
    }

    if (privateChanged && activeCampaign.role === 'owner') {
      const pending = createPendingSnapshot(
        activeCampaignId,
        'private',
        pendingPrivateStateKeyFor(activeCampaignId),
        {
          state: privateCampaignState,
        },
        remoteSnapshotsRef.current.private,
      );
      try {
        localStorage.setItem(
          pendingPrivateStateKeyFor(activeCampaignId),
          JSON.stringify(pending),
        );
      } catch (error) {
        console.error('No se pudo guardar una copia local de las notas antes de sincronizar.', error);
      }
    }
  }, [
    activeCampaign?.isRemote,
    activeCampaign?.role,
    activeCampaignId,
    campaignState,
    pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, characters,
    privateCampaignState,
    remoteLoadedCampaignId,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem('dd5e-guide-level',guideLevel);
    } catch {
      /* storage unavailable */
    }
  }, [guideLevel]);

  useEffect(() => {
    if (!Object.prototype.hasOwnProperty.call(rollHistoryByCampaign, activeCampaignId)) return;
    try {
      localStorage.setItem(rollHistoryKeyFor(activeCampaignId), JSON.stringify(rollHistory));
    } catch (error) {
      console.error(`No se pudo guardar el historial de tiradas de ${activeCampaignId}.`, error);
    }
  }, [activeCampaignId, rollHistory, rollHistoryByCampaign]);

  useEffect(() => {
    if (!('BroadcastChannel' in window)) return undefined;
    const channel = new BroadcastChannel(`dd5e-roll-history-${activeCampaignId}`);
    rollHistoryChannelRef.current = channel;
    channel.onmessage = ({ data }) => {
      if (data?.type === 'roll') recordRoll(data.payload);
    };
    return () => {
      rollHistoryChannelRef.current = null;
      channel.close();
    };
  }, [activeCampaignId, recordRoll]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !activeCampaign?.isRemote) {
      return undefined;
    }
    if (!authReady) return undefined;

    let cancelled = false;
    let loadSequence = 0;
    let notifiedLegacy = false;
    const loadRemoteCampaign = async () => {
      const sequence = ++loadSequence;
      if (!navigator.onLine) {
        setIsOnline(false);
        setSyncStatus('offline');
        return;
      }
      const { data, error, protected: protectedSnapshot } = await readRemoteCampaignSnapshot(activeCampaignId, activeCampaign?.role);
      if (cancelled || sequence !== loadSequence) return;
      if (error) {
        if (error.message?.includes('campaign_membership_required')) {
          setRemoteLoadedCampaignId(null);
          setCharacters([]);
          void refreshAccountCampaigns();
        }
        reportCloudError(error);
        return;
      }
      if (!data) {
        reportCloudError(new Error('No se encontró la campaña o tu invitación ya no tiene acceso.'));
        return;
      }

      let privateData = null;
      if (activeCampaign.role === 'owner') {
        const privateResult = await supabase
          .from('campaign_private_state')
          .select('state, updated_at')
          .eq('campaign_id', activeCampaignId)
          .maybeSingle();
        if (cancelled) return;
        if (privateResult.error) {
          reportCloudError(privateResult.error);
          return;
        }
        privateData = privateResult.data;
      }

      if (cancelled || sequence !== loadSequence) return;
      if (!notifiedLegacy && (readPendingState('dd5e-pending-campaign-'+activeCampaignId) ||
          (activeCampaign.role === 'owner' && readPendingState('dd5e-pending-private-'+activeCampaignId)))) {
        notifiedLegacy = true;
        toastRef.current?.('Hay cambios antiguos sin identificar en este navegador. Se conservan aparte para revisar antes de restaurar.', 'gold');
      }
      let pendingCampaign = readPendingState(pendingCampaignStateKeyFor(activeCampaignId));
      const pendingPrivate = activeCampaign.role === 'owner'
        ? readPendingState(pendingPrivateStateKeyFor(activeCampaignId)) : null;
      const remoteCharacters = Array.isArray(data.characters)
        ? data.characters.map(toMetricCharacter)
        : [];
      if (protectedSnapshot && activeCampaign.role === 'member' && pendingCampaign) {
        const sanitizedPending = visiblePendingSnapshot(pendingCampaign, remoteCharacters);
        try {
          if (!areSyncValuesEqual(sanitizedPending, pendingCampaign)) {
            localStorage.setItem('dd5e-recovery-'+combatUserId+'-'+activeCampaignId+'-'+pendingCampaign.version, JSON.stringify(pendingCampaign));
            toastRef.current?.('Cambió tu acceso. Guardamos una copia local de los cambios de fichas anteriores.', 'gold');
          }
          pendingCampaign = sanitizedPending;
          localStorage.setItem(pendingCampaignStateKeyFor(activeCampaignId), JSON.stringify(sanitizedPending));
        } catch (storageError) {
          reportCloudError(storageError);
          return;
        }
      }
      const storedPrivate = activeCampaign.role === 'owner'
        ? pendingPrivate?.state || privateData?.state || loadPrivateCampaignState(activeCampaignId)
        : {};
      const separatedRemote = separateCampaignData(data.state || {}, storedPrivate);
      const remoteState = separatedRemote.shared;
      const ownerPrivate = activeCampaign.role === 'owner' ? separatedRemote.privateState : {};
      const claimedLegacyPrivate = activeCampaign.role === 'owner' && (
        (Array.isArray(data.state?.pdfLibrary) && !Array.isArray(storedPrivate.pdfLibrary)) ||
        (!storedPrivate.dmTopics && (data.state?.dmTopics || data.state?.dmTools))
      );
      const campaignConflict = pendingCampaign &&
        hasRemoteVersionConflict(pendingCampaign, data.updated_at) &&
        !areSyncValuesEqual(
          { characters: pendingCampaign.characters, state: pendingCampaign.state },
          { characters: remoteCharacters, state: remoteState },
        );
      const privateConflict = pendingPrivate &&
        hasRemoteVersionConflict(pendingPrivate, privateData?.updated_at) &&
        !areSyncValuesEqual(pendingPrivate.state, privateData?.state || {});
      if (campaignConflict || privateConflict) {
        setSyncNotice(
            'La campaña cambió en otro dispositivo. Se intentarán combinar los cambios sin sobrescribirlos.',
        );
      } else if (!pendingCampaign && !pendingPrivate) {
        setSyncNotice('');
      }
      storeRemoteVersion(activeCampaignId, 'campaign', data.updated_at);
      storeRemoteVersion(activeCampaignId, 'private', privateData?.updated_at);
      if (!pendingCampaign) {
        remoteSnapshotsRef.current.campaign = {
          characters: remoteCharacters,
          state: remoteState,
        };
      }
      if (!pendingPrivate) {
        remoteSnapshotsRef.current.private = privateData?.state || {};
      }

      if (Array.isArray(data.characters)) {
        const nextCharacters = Array.isArray(pendingCampaign?.characters)
          ? pendingCampaign.characters
          : remoteCharacters;
        skipRemotePush.current = !pendingCampaign && !hasLegacyMeasurements(data.characters);
        setCharacters(nextCharacters);
      }
      skipRemotePrivatePush.current = !pendingPrivate && !claimedLegacyPrivate;
      setCampaignState(pendingCampaign
        ? stripPrivateCampaignData(pendingCampaign.state)
        : remoteState);
      setPrivateCampaignState(activeCampaign.role === 'owner' ? ownerPrivate : {});
      setRemoteLoadedCampaignId(activeCampaignId);
      lastCloudError.current = '';
      setIsOnline(true);
      setSyncStatus(pendingCampaign || pendingPrivate ? 'syncing' : 'synced');
      if (!pendingCampaign && !pendingPrivate) setLastSyncedAt(new Date());
    };
    loadRemoteCampaign();

    const channel = supabase
      .channel(`campaign-${activeCampaignId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'campaigns',
          filter: `id=eq.${activeCampaignId}`,
        },
        () => { if (!cancelled) void loadRemoteCampaign(); },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'campaign_private_state',
          filter: `campaign_id=eq.${activeCampaignId}`,
        },
        (payload) => {
          if (activeCampaign.role === 'owner' && payload.new?.state) {
            const pending = readPendingState(pendingPrivateStateKeyFor(activeCampaignId));
            const hasConflict = pending &&
              hasRemoteVersionConflict(pending, payload.new.updated_at) &&
              !areSyncValuesEqual(pending.state, payload.new.state);
            if (hasConflict) {
              setSyncNotice(
                'La campaña cambió en otro dispositivo. Se intentarán combinar los cambios sin sobrescribirlos.',
              );
              setSyncStatus('syncing');
              setSyncRetryCount((count) => count + 1);
              return;
            }
            storeRemoteVersion(activeCampaignId, 'private', payload.new.updated_at);
            remoteSnapshotsRef.current.private = payload.new.state;
            skipRemotePrivatePush.current = true;
            setPrivateCampaignState(payload.new.state);
          }
        },
      )
      .on('presence', { event: 'sync' }, () => {
        if (cancelled) return;
        const state = channel.presenceState();
        const users = [...new Set(Object.values(state).flat().map(p => p.userId))];
        setOnlineCount(Math.max(1, users.filter(Boolean).length));
        // Una conexión propia confirmada evita interpretar una caída del DM como bajas de jugadores.
        setPresence(users.includes(combatUserId) && users.every(Boolean)
          ? { campaignId: activeCampaignId, users } : null);
      })
      .on('broadcast', { event: 'dice_roll' }, ({ payload }) => {
        if (payload?.campaignId && payload.campaignId !== activeCampaignId) return;
        if (!payload?.player || !payload?.label) return;
        recordRoll(payload);
        rollHistoryChannelRef.current?.postMessage({ type: 'roll', payload });
        toastRef.current?.(`${payload.player}: ${payload.label} → ${payload.total} (${payload.detail})`, 'gold');
      })
      .on('broadcast', { event: 'party_check' }, ({ payload }) => {
        applyPartyCheckEvent(payload);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channel.track({ online_at: new Date().toISOString(), userId: combatUserId });
        } else if (!cancelled) {
          setPresence(null);
        }
      });

    channelRef.current = channel;
    // Tras una baja RLS deja de enviar eventos a este cliente.
    const verifyVersion = async () => {
      if (document.hidden || cancelled || !navigator.onLine) return;
      const {data,error} = await supabase.from('campaigns').select('updated_at').eq('id',activeCampaignId).maybeSingle();
      if (cancelled || error) return;
      if (!data) {
        setRemoteLoadedCampaignId(null);
        setCharacters([]);
        void refreshAccountCampaigns();
      } else if (data.updated_at !== readRemoteVersion(activeCampaignId,'campaign')) {
        void loadRemoteCampaign();
      }
    };
    const membershipTimer = window.setInterval(verifyVersion, 45000);
    window.addEventListener('focus', loadRemoteCampaign);
    return () => {
      window.clearInterval(membershipTimer);
      window.removeEventListener('focus', loadRemoteCampaign);
      cancelled = true;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [
    activeCampaignId,
    activeCampaign?.isRemote,
    activeCampaign?.role,
    applyPartyCheckEvent,
    authReady,
    pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, combatUserId,
    recordRoll,
    refreshAccountCampaigns,
    reportCloudError,
    setCampaignState,
    setPrivateCampaignState,
    syncRetryCount,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(campaigns));
      if (activeCampaignId) localStorage.setItem(ACTIVE_CAMPAIGN_KEY, activeCampaignId);
      else localStorage.removeItem(ACTIVE_CAMPAIGN_KEY);
    } catch {
      /* storage unavailable */
    }
  }, [campaigns, activeCampaignId]);

  const activateCampaign = useCallback((targetCampaign) => {
    if (!targetCampaign || targetCampaign.id === activeCampaignId) return;
    const id = targetCampaign.id;
    setPlayerPreview('');
    setSyncStatus(targetCampaign?.isRemote ? 'syncing' : 'local');
    setSyncNotice('');
    setLastSyncedAt(null);
    setCampaignStates((current) => (
      current[id] ? current : { ...current, [id]: loadCampaignState(id) }
    ));
    setPrivateCampaignStates((current) => (
      current[id] ? current : { ...current, [id]: loadPrivateCampaignState(id) }
    ));
    setRollHistoryByCampaign((current) => (
      current[id] ? current : { ...current, [id]: loadRollHistory(id) }
    ));
    setRemoteLoadedCampaignId(null);
    setActiveCampaignId(id);
    setCharacters(targetCampaign?.isRemote
      ? []
      : loadCharacters(id));
    if (id !== activeCampaignId && authUser && !authUser.is_anonymous) {
      const lastCampaignId = targetCampaign?.isRemote ? id : null;
      const nextPreferences = {
        ...(accountPreferencesRef.current || {}),
        user_id: authUser.id,
        last_campaign_id: lastCampaignId,
      };
      accountPreferencesRef.current = nextPreferences;
      setAccountPreferences(nextPreferences);
      if (supabase) {
        saveUserPreferences(supabase, authUser.id, { last_campaign_id: lastCampaignId })
          .then((saved) => {
            if (authUser.id === authUserRef.current?.id) {
              accountPreferencesRef.current = { ...accountPreferencesRef.current, ...saved };
              setAccountPreferences(accountPreferencesRef.current);
            }
          })
          .catch(() => {
            if (authUser.id === authUserRef.current?.id) {
              setAccountPreferencesStatus('error');
            }
          });
      }
    }
  }, [activeCampaignId, authUser]);

  const switchCampaign = useCallback(id => {
    activateCampaign(campaigns.find(c => c.id === id));
  }, [activateCampaign, campaigns]);

  const updateAccountProfile = useCallback(async (displayName) => {
    if (!supabase || !authUser) return { ok: false, error: 'El perfil no está conectado.' };
    const userId = authUser.id;
    try {
      const result = await saveUserDisplayName(supabase, userId, displayName);
      if (result.ok) {
        if (authUserRef.current?.id === userId) {
          setAccountProfile(result.profile);
          setAccountProfileError('');
          setAccountProfileStatus('ready');
        }
      }
      return result;
    } catch {
      const message = 'No se pudo guardar el nombre. Revisa la conexión y la configuración del perfil.';
      return { ok: false, error: message };
    }
  }, [authUser]);

  const updateAccountAvatar = useCallback(async (avatarKey, avatarUrl = null) => {
    if (!supabase || !authUser) return { ok: false, error: 'El perfil no está conectado.' };
    const userId = authUser.id;
    try {
      const result = await saveUserAvatar(supabase, userId, avatarKey, avatarUrl);
      if (result.ok && authUserRef.current?.id === userId) {
        setAccountProfile(result.profile);
        setAccountProfileError('');
        setAccountProfileStatus('ready');
      }
      return result;
    } catch {
      return { ok: false, error: 'No se pudo guardar el avatar. Revisa la conexión y la configuración del perfil.' };
    }
  }, [authUser]);

  const updateAccountPreferences = useCallback(async (patch) => {
    if (!supabase || !authUser || authUser.is_anonymous) {
      return { ok: false, error: 'Las preferencias de cuenta requieren una cuenta conectada.' };
    }
    const userId = authUser.id;
    try {
      const saved = await saveUserPreferences(supabase, userId, patch);
      if (authUserRef.current?.id !== userId) return { ok: false, error: 'La cuenta cambió antes de guardar la preferencia.' };
      accountPreferencesRef.current = { ...(accountPreferencesRef.current || {}), ...saved };
      setAccountPreferences(accountPreferencesRef.current);
      setAccountPreferencesStatus('ready');
      return { ok: true, preferences: accountPreferencesRef.current };
    } catch {
      if (authUserRef.current?.id === userId) setAccountPreferencesStatus('error');
      return { ok: false, error: 'No se pudo guardar esta preferencia.' };
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser || authUser.is_anonymous || accountCampaignsStatus !== 'ready' ||
        accountPreferencesStatus !== 'ready' || !accountPreferences || !campaigns.length ||
        lastCampaignRestoredUserRef.current === authUser.id) return;
    lastCampaignRestoredUserRef.current = authUser.id;
    const resumeCampaign = getCampaignResumeTarget(accountPreferences, campaigns);
    if (resumeCampaign && resumeCampaign.id !== activeCampaignId) {
      switchCampaign(resumeCampaign.id);
    }
  }, [accountCampaignsStatus, accountPreferences, accountPreferencesStatus, activeCampaignId, authUser, campaigns, switchCampaign]);

  useEffect(() => {
    if (!authUser || authUser.is_anonymous || accountPreferencesStatus !== 'ready' ||
        !accountPreferences?.last_character_ids || typeof accountPreferences.last_character_ids !== 'object') return;
    const membershipIds = new Set(campaigns.filter((campaign) => campaign.isRemote).map((campaign) => campaign.id));
    setTableHeroIds((current) => {
      const restored = Object.fromEntries(
        Object.entries(accountPreferences.last_character_ids)
          .filter(([campaignId, characterId]) => membershipIds.has(campaignId) && typeof characterId === 'string'),
      );
      const next = { ...restored, ...current };
      return Object.keys(next).every((key) => current[key] === next[key]) ? current : next;
    });
  }, [accountPreferences, accountPreferencesStatus, authUser, campaigns]);

  const updateTableHeroIds = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(tableHeroIdsRef.current) : updater;
    tableHeroIdsRef.current = next;
    setTableHeroIds(next);
    if (!authUser || authUser.is_anonymous || !activeCampaign?.isRemote || !supabase) return;
    const selectedId = typeof next?.[activeCampaign.id] === 'string' ? next[activeCampaign.id] : null;
    updateAccountPreferences({
      last_character_ids: {
        ...(accountPreferencesRef.current?.last_character_ids || {}),
        [activeCampaign.id]: selectedId,
      },
    });
  }, [authUser, activeCampaign, updateAccountPreferences]);

  const createCampaign = useCallback(async (name) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    if (isSupabaseConfigured && (!supabase || !authReady)) {
      toastRef.current?.(
        'La sesión segura todavía no está lista. Inténtalo de nuevo en unos segundos.',
        'danger',
      );
      return null;
    }

    if (!isSupabaseConfigured || !supabase) {
      const next = {
        id: crypto.randomUUID(),
        name: trimmed,
        role: 'local',
        isRemote: false,
      };
      setCampaigns((list) => [...list, next]);
      setCampaignStates((current) => ({ ...current, [next.id]: EMPTY_CAMPAIGN_STATE }));
      setPrivateCampaignStates((current) => ({ ...current, [next.id]: {} }));
      setRemoteLoadedCampaignId(next.id);
      setActiveCampaignId(next.id);
      setCharacters([]);
      setSyncStatus('local');
      setSyncNotice('');
      setLastSyncedAt(null);
      return next;
    }

    const id = crypto.randomUUID();
    const inviteCode = crypto.randomUUID().replace(/-/g, '');
    const { data, error } = await supabase.rpc('create_campaign_with_invite', {
      p_campaign_id: id,
      p_campaign_name: trimmed,
      p_characters: [],
      p_state: {},
      p_private_state: {},
      p_invite_code: inviteCode,
    });
    if (error) {
      reportCloudError(error);
      return null;
    }
    const created = Array.isArray(data) ? data[0] : data;
    if (!created) {
      reportCloudError(new Error('Supabase no devolvió la campaña creada.'));
      return null;
    }
    const next = {
      id: created.campaign_id,
      name: created.campaign_name,
      role: 'owner',
      isRemote: true,
      inviteCode,
    };
    accountCampaignsRequestRef.current++;
    setAccountCampaignsStatus('ready');
    if (authUserRef.current && !authUserRef.current.is_anonymous) {
      lastCampaignRestoredUserRef.current = authUserRef.current.id;
      void updateAccountPreferences({last_campaign_id:next.id});
    }
    setCampaigns((list) => [...list, next]);
    const separatedCreated = separateCampaignData(created.campaign_state || {}, {});
    setCampaignStates((current) => ({
      ...current,
      [next.id]: separatedCreated.shared,
    }));
    setPrivateCampaignStates((current) => ({ ...current, [next.id]: separatedCreated.privateState }));
    skipRemotePush.current = true;
    skipRemotePrivatePush.current = true;
    setRemoteLoadedCampaignId(next.id);
    setActiveCampaignId(next.id);
    setCharacters([]);
    setSyncNotice('');
    setLastSyncedAt(null);
    setSyncStatus('synced');
    setLastSyncedAt(new Date());
    return next;
  }, [authReady, reportCloudError, updateAccountPreferences]);

  const joinCampaignByCode = useCallback(async (rawCode, onError) => {
    const fail = message => {
      if (onError) onError(message);
      else toastRef.current?.(message, 'danger');
      return null;
    };
    const code = extractInviteCode(rawCode, window.location.origin)
      .replace(/[\s-]/g, '')
      .toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(code)) return fail('Código incompleto. Pega el enlace que compartió el DM.');
    if (!navigator.onLine) return fail('Sin conexión. Conserva el enlace y vuelve a intentarlo al reconectar.');
    if (!supabase || !authReady) return fail('La sesión todavía no está lista. Inténtalo de nuevo en unos segundos.');
    const actor = authUserRef.current?.id;
    const { data, error } = await supabase.rpc('join_campaign_by_invite', { p_invite_code: code });
    if (actor !== authUserRef.current?.id) return fail('La cuenta cambió. Vuelve a abrir la invitación.');
    if (error) {
      if (error.message?.includes('invite_expired')) return fail('Este enlace venció. Pídele al DM que genere uno nuevo.');
      if (error.message?.includes('invite_limit_reached')) return fail('El enlace alcanzó su límite de usos. Pide uno nuevo al DM.');
      if (error.message?.includes('invalid_invitation_code')) return fail('El enlace no es válido o se renovó. Pide al DM el enlace actual.');
      return fail('No se pudo entrar. Comprueba la conexión y vuelve a intentarlo.');
    }
    const joined = Array.isArray(data) ? data[0] : data;
    if (!joined) return fail('Campaña no disponible. Comprueba con el DM que la invitación sigue vigente.');
    const joinedRole = joined.campaign_role === 'owner' ? 'owner' : 'member';
    const returnedCharacters = Array.isArray(joined.campaign_characters) ? joined.campaign_characters : [];
    const alreadyLoadedForThisCampaign = activeCampaignIdRef.current === joined.campaign_id &&
      charactersRef.current.length > 0;
    let hasAssignedCharacter = alreadyLoadedForThisCampaign;
    if (joinedRole === 'member' && !hasAssignedCharacter) {
      try {
        const { data: assignedData, error: assignmentReadError } = await supabase.rpc('get_campaign_snapshot', {
          target_campaign_id: joined.campaign_id,
        });
        if (actor !== authUserRef.current?.id) return fail('La cuenta cambió. Vuelve a abrir la invitación.');
        const assignedSnapshot = Array.isArray(assignedData) ? assignedData[0] : assignedData;
        hasAssignedCharacter = !assignmentReadError && Array.isArray(assignedSnapshot?.characters) && assignedSnapshot.characters.length > 0;
      } catch {
        hasAssignedCharacter = false;
      }
    }
    const needsCharacterSetup = joinedRole === 'member' && !hasAssignedCharacter;
    if (needsCharacterSetup) {
      savePendingCampaignCharacterSetup({
        campaignId: joined.campaign_id,
        campaignName: joined.campaign_name,
        userId: actor,
      });
    } else {
      clearPendingCampaignCharacterSetup(joined.campaign_id);
    }
    accountCampaignsRequestRef.current++;
    setAccountCampaignsStatus('ready');
    lastCampaignRestoredUserRef.current = actor;
    if (actor && !authUserRef.current.is_anonymous) void updateAccountPreferences({last_campaign_id:joined.campaign_id});
    if (activeCampaignIdRef.current === joined.campaign_id) {
      setSyncRetryCount(count=>count+1);
      return { id: joined.campaign_id, name: joined.campaign_name, role: joinedRole, needsCharacterSetup };
    }
    const next = {
      id: joined.campaign_id,
      name: joined.campaign_name,
      role: joinedRole,
      isRemote: true,
    };
    if (next.role === 'owner') next.inviteCode = code;
    setCampaigns((list) =>
      list.some((campaign) => campaign.id === next.id)
        ? list.map((campaign) => campaign.id === next.id ? next : campaign)
        : [...list, next],
    );
    const separatedJoined = separateCampaignData(joined.campaign_state || {}, {});
    setCampaignStates((current) => ({
      ...current,
      [next.id]: separatedJoined.shared,
    }));
    setPrivateCampaignStates((current) => ({
      ...current,
      [next.id]: next.role === 'owner' ? separatedJoined.privateState : {},
    }));
    skipRemotePush.current = true;
    skipRemotePrivatePush.current = !(next.role === 'owner' && Array.isArray(separatedJoined.privateState.pdfLibrary));
    setRemoteLoadedCampaignId(null);
    setSyncStatus('syncing');
    setSyncNotice('');
    setLastSyncedAt(null);
    setActiveCampaignId(next.id);
    // La RPC de invitación puede pertenecer a un esquema anterior que devuelve todo el roster.
    // Solo el propietario puede usar esa copia; un miembro espera el snapshot filtrado por asignación.
    setCharacters(joinedRole === 'owner' ? returnedCharacters.map(toMetricCharacter) : []);
    toastRef.current?.(`Te uniste a la campaña: ${next.name}`, 'heal');
    return { ...next, needsCharacterSetup };
  }, [authReady, updateAccountPreferences]);

  const renewCampaignInvite = useCallback(async (campaignId) => {
    const campaign = campaigns.find((item) => item.id === campaignId);
    if (!campaign || campaign.role !== 'owner') return null;
    if (!isSupabaseConfigured || !supabase) {
      toastRef.current?.('Las invitaciones requieren una campaña compartida con Supabase.', 'danger');
      return null;
    }
    if (!authReady) {
      toastRef.current?.('La sesión segura todavía no está lista. Inténtalo de nuevo en unos segundos.', 'danger');
      return null;
    }

    const inviteCode = crypto.randomUUID().replace(/-/g, '');
    let error;
    try {
      ({ error } = await supabase.rpc('renew_campaign_invite', {
        p_campaign_id: campaignId,
        p_invite_code: inviteCode,
      }));
    } catch (requestError) {
      reportCloudError(requestError);
      return null;
    }
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') {
        toastRef.current?.('Ejecuta supabase_improvements.sql para renovar invitaciones.', 'danger');
      } else {
        reportCloudError(error);
      }
      return null;
    }

    setCampaigns((list) =>
      list.map((item) => (item.id === campaignId ? { ...item, inviteCode } : item)),
    );
    toastRef.current?.('Nuevo enlace generado. Caduca en 30 días; el anterior dejó de funcionar.', 'heal');
    return inviteCode;
  }, [authReady, campaigns, reportCloudError]);

  const linkAccount = useCallback(async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser) {
      return { ok: false, error: 'La conexión segura todavía no está lista. Inténtalo de nuevo.' };
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) {
      return { ok: false, error: 'Escribe tu correo y una contraseña.' };
    }
    try {
      const { data, error } = await supabase.auth.updateUser(
        { email: normalizedEmail, password },
        { emailRedirectTo: `${window.location.origin}/cuenta` },
      );
      if (error) throw error;
      if (data.user) {
        setAuthUser(data.user);
        setCombatUserId(data.user.id);
      }
      return {
        ok: true,
        user: data.user,
        needsEmailConfirmation: Boolean(data.user?.is_anonymous || !data.user?.email_confirmed_at),
      };
    } catch (error) {
      return { ok: false, error: accountAuthMessage(error) };
    }
  }, [authReady, authUser]);

  const pendingForCampaign = useCallback(id => Boolean(
    readPendingState(pendingCampaignStateKeyFor(id)) || readPendingState(pendingPrivateStateKeyFor(id))
  ), [pendingCampaignStateKeyFor, pendingPrivateStateKeyFor]);

  const removalInProgress = useRef(false);
  const removeCampaign = async (id, action) => {
    const target = catalogRef.current.find(c => c.id === id);
    if (!target || !action || action !== campaignAction(target) || id !== activeCampaignIdRef.current) {
      return { error: 'La campaña cambió. Vuelve a seleccionarla.' };
    }
    if (removalInProgress.current) return { error: 'Ya hay una operación en curso.' };
    removalInProgress.current = true;
    try {
      if (target.isRemote) {
        if (!authUser || !authReady || !supabase || !navigator.onLine || authUserRef.current?.id !== authUser.id) {
          return { error: 'Comprueba tu conexión y tu sesión antes de continuar.' };
        }
        if (pendingForCampaign(id) || syncReview || syncStatus === 'pending') {
          return { error: 'Hay cambios sin guardar. Sincroniza la campaña antes de continuar.' };
        }
        const { error } = await supabase.rpc(action === 'leave' ? 'leave_campaign' : 'delete_my_campaign', { cid: id });
        if (error) {
          if (isMissingAssignmentSnapshotRpc(error)) return { error: 'Falta activar la gestión de bajas en Supabase. Pide al administrador que aplique supabase_campaign_removal.sql.' };
          if (error.code === '42501') return { error: 'Tu cuenta no tiene permiso para esta operación. Actualiza la lista de campañas.' };
          return { error: 'No se pudo confirmar la operación. Comprueba la conexión y actualiza la lista.' };
        }
        if (authUserRef.current?.id !== authUser.id) return { error: 'La sesión cambió. Actualiza la lista de campañas.' };
        accountCampaignsRequestRef.current++;
        setAccountCampaignsStatus('ready');
      }
      const remaining = withoutCampaign(catalogRef.current, id);
      const next = remaining.find(c => !c.isRemote) || remaining[0];
      const removedActiveCampaign = id === activeCampaignIdRef.current;
      let cleanupFailed = false;
      try {
        localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(remaining));
      } catch {
        if (!target.isRemote) return { error: 'No se pudo guardar la lista de campañas. Revisa el almacenamiento del navegador.' };
        cleanupFailed = true;
      }
      setCampaigns(remaining);
      if (removedActiveCampaign) {
        if (next) activateCampaign(next);
        else {
          setActiveCampaignId(null);
          setRemoteLoadedCampaignId(null);
          setSyncStatus('local');
          setSyncNotice('');
          setLastSyncedAt(null);
        }
      }
      for (const setter of [setCampaignStates, setPrivateCampaignStates, setRollHistoryByCampaign, setPartyChecks, setTableHeroIds]) {
        setter(current => omitCampaign(current, id));
      }
      clearPendingCampaignCharacterSetup(id);
      try {
        clearCampaignStorage(localStorage, target, combatUserId, characters);
        sessionStorage.removeItem('dd5e-dm-area-v1-' + id);
        if (authUser) {
          const mapping = readAccountMigrationMap(authUser.id);
          for (const [localId, copy] of Object.entries(mapping)) {
            if (localId === id || copy?.remoteId === id) delete mapping[localId];
          }
          saveAccountMigrationMap(authUser.id, mapping);
        }
        if (action !== 'leave') {
          const { deleteCampaignPdfs } = await import('../utils/pdfStore');
          await deleteCampaignPdfs(id);
        }
      } catch {
        cleanupFailed = true;
      }
      if (removedActiveCampaign && !next) {
        setCharacters(id === 'baldur' && !target.isRemote ? [] : loadCharacters(null));
      }
      return { ok: true, cleanupFailed };
    } catch {
      return { error: 'No se pudo confirmar la operación. Actualiza la lista antes de reintentar.' };
    } finally {
      removalInProgress.current = false;
    }
  };

  const signInAccount = useCallback(async ({ email, password, confirmedKey }) => {
    if (!isSupabaseConfigured || !supabase || !authReady) {
      return { ok: false, error: 'La conexión segura todavía no está lista. Inténtalo de nuevo.' };
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) return { ok: false, error: 'Escribe tu correo y contraseña.' };
    const warning = guestSwitchWarning(authUser, campaigns, pendingForCampaign, confirmedKey);
    if (warning) return { ok: false, warning };
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (error) throw error;
      setAuthUser(data.user);
      setCombatUserId(data.user.id);
      setAuthReady(true);
      return { ok: true, user: data.user };
    } catch (error) {
      return { ok: false, error: accountAuthMessage(error) };
    }
  }, [pendingForCampaign, authReady, authUser, campaigns]);

  const signInWithGoogle = useCallback(async (mode = 'login', confirmedKey) => {
    const flowMode = mode === 'link' ? 'link' : 'login';
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser) {
      return { ok: false, error: 'La conexión segura todavía no está lista. Inténtalo de nuevo.' };
    }
    if (flowMode === 'link' && !authUser.is_anonymous) {
      return { ok: false, error: 'La sesión ya está vinculada a una cuenta.' };
    }
    if (flowMode === 'login') {
      const warning = guestSwitchWarning(authUser, campaigns, pendingForCampaign, confirmedKey);
      if (warning) return { ok: false, warning };
    }

    const flow = { mode: flowMode, userId: flowMode === 'link' ? authUser.id : null };
    try {
      sessionStorage.setItem(GOOGLE_AUTH_FLOW_KEY, JSON.stringify(flow));
    } catch {
      return { ok: false, error: 'El navegador no permite guardar el estado temporal del acceso. Revisa la configuración de privacidad e inténtalo otra vez.' };
    }

    const options = { redirectTo: getGoogleCallbackUrl(window.location.origin) };
    try {
      const result = flowMode === 'link'
        ? await supabase.auth.linkIdentity({ provider: 'google', options })
        : await supabase.auth.signInWithOAuth({ provider: 'google', options });
      if (result.error) throw result.error;
      return { ok: true, mode: flowMode };
    } catch (error) {
      try { sessionStorage.removeItem(GOOGLE_AUTH_FLOW_KEY); } catch { /* La sesión no se altera. */ }
      return { ok: false, error: accountAuthMessage(error) };
    }
  }, [pendingForCampaign, authReady, authUser, campaigns]);

  const completeGoogleAccountFlow = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: false, error: 'Google requiere una conexión a Supabase.' };
    }
    const queryError = new URLSearchParams(window.location.search).get('error');
    const hashError = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('error');
    if (queryError || hashError) {
      try { sessionStorage.removeItem(GOOGLE_AUTH_FLOW_KEY); } catch { /* La sesión invitada sigue intacta. */ }
      return { ok: false, error: 'Google canceló o rechazó el acceso. Tu sesión actual sigue intacta; puedes volver a intentarlo.' };
    }
    let flow;
    try {
      flow = JSON.parse(sessionStorage.getItem(GOOGLE_AUTH_FLOW_KEY) || 'null');
    } catch {
      return { ok: false, error: 'No se pudo recuperar el estado temporal del acceso. Vuelve a iniciar el flujo de Google.' };
    }
    if (!flow || !['login', 'link'].includes(flow.mode)) {
      return { ok: false, error: 'No hay un acceso de Google pendiente. Vuelve a la pantalla de cuenta para empezar.' };
    }

    try {
      const result = await verifyGoogleSession(supabase.auth, flow);
      if (!result.retryable) {
        try { sessionStorage.removeItem(GOOGLE_AUTH_FLOW_KEY); } catch { /* El flujo ya terminó. */ }
      }
      return result;
    } catch {
      return { ok: false, retryable: true, error: 'No pudimos comprobar tu sesión. Revisa la conexión y vuelve a intentarlo.' };
    }
  }, []);

  const requestAccountPasswordReset = useCallback(async (email) => {
    if (!isSupabaseConfigured || !supabase) {
      return { ok: false, error: 'La recuperación requiere una cuenta conectada a Supabase.' };
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail) return { ok: false, error: 'Escribe el correo de tu cuenta.' };
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
        redirectTo: `${window.location.origin}/cuenta/recuperar`,
      });
      if (error) throw error;
      return { ok: true };
    } catch (error) {
      return { ok: false, error: accountAuthMessage(error) };
    }
  }, []);

  const updateRecoveredPassword = useCallback(async (password) => {
    if (!isSupabaseConfigured || !supabase || !authReady || !password) {
      return { ok: false, error: 'Abre el enlace de recuperación y escribe una contraseña nueva.' };
    }
    try {
      const { data, error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (data.user) setAuthUser(data.user);
      return { ok: true, user: data.user };
    } catch (error) {
      return { ok: false, error: accountAuthMessage(error) };
    }
  }, [authReady]);

  const signOutAccount = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || authUser?.is_anonymous) {
      return { ok: false, error: 'No hay una cuenta permanente abierta.' };
    }
    const remoteCampaigns = campaigns.filter((campaign) => campaign.isRemote);
    const hasPendingRemoteChanges = remoteCampaigns.some((campaign) => (
      readPendingState(pendingCampaignStateKeyFor(campaign.id)) ||
      readPendingState(pendingPrivateStateKeyFor(campaign.id))
    ));
    if (hasPendingRemoteChanges || (!isOnline && remoteCampaigns.length)) {
      return {
        ok: false,
        error: 'Hay campañas compartidas sin una conexión segura para confirmar sus cambios. Reconecta y espera a que se sincronicen antes de cerrar sesión.',
      };
    }
    const { error } = await supabase.auth.signOut();
    if (error) return { ok: false, error: accountAuthMessage(error) };

    const localCampaigns = campaigns.filter((campaign) => !campaign.isRemote);
    const fallback = localCampaigns[0];
    setCampaigns(localCampaigns);
    setActiveCampaignId(fallback?.id || null);
    setCharacters(loadCharacters(fallback?.id || null));
    setRemoteLoadedCampaignId(fallback?.id || null);
    setSyncStatus('local');
    setSyncNotice('');
    setLastSyncedAt(null);
    const { data, error: guestError } = await supabase.auth.signInAnonymously();
    if (guestError) {
      setAuthReady(false);
      setAuthUser(null);
      return { ok: false, error: 'La cuenta se cerró, pero no se pudo iniciar el modo invitado. Recarga cuando tengas conexión.' };
    }
    setAuthUser(data.user);
    setCombatUserId(data.user.id);
    setAuthReady(true);
    return { ok: true };
  }, [pendingCampaignStateKeyFor, pendingPrivateStateKeyFor, authUser, campaigns, isOnline]);

  const migrateLocalCampaigns = useCallback(async (localCampaignIds) => {
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser || authUser.is_anonymous) {
      return { ok: false, migrated: [], skippedPdfs: [], errors: ['Vincula primero este dispositivo a una cuenta permanente.'] };
    }
    if (!Array.isArray(localCampaignIds) || !localCampaignIds.length) {
      return { ok: false, migrated: [], skippedPdfs: [], errors: ['Selecciona al menos una campaña local.'] };
    }
    const selected = campaigns.filter((campaign) =>
      localCampaignIds.includes(campaign.id) && !campaign.isRemote,
    );
    if (selected.length !== new Set(localCampaignIds).size) {
      return { ok: false, migrated: [], skippedPdfs: [], errors: ['La lista de campañas cambió. Actualiza la página y vuelve a elegirlas.'] };
    }
    const migrated = [];
    const skippedPdfs = [];
    const errors = [];
    const mapping = readAccountMigrationMap(authUser.id);

    for (const localCampaign of selected) {
      const existingMapping = mapping[localCampaign.id];
      if (existingMapping?.complete) {
        migrated.push({ localId: localCampaign.id, id: existingMapping.remoteId, name: existingMapping.name, alreadyMigrated: true });
        continue;
      }
      const remoteId = existingMapping?.remoteId || crypto.randomUUID();
      const inviteCode = existingMapping?.inviteCode || crypto.randomUUID().replace(/-/g, '');
      mapping[localCampaign.id] = { remoteId, inviteCode, name: localCampaign.name, complete: false };
      try {
        saveAccountMigrationMap(authUser.id, mapping);
      } catch {
        errors.push(`${localCampaign.name}: no se pudo guardar el identificador de migración local. No se envió la campaña.`);
        continue;
      }

      try {
        const { data: membership, error: membershipError } = await supabase
          .from('campaign_members')
          .select('role')
          .eq('campaign_id', remoteId)
          .eq('user_id', authUser.id)
          .maybeSingle();
        if (membershipError) throw membershipError;

        if (membership?.role !== 'owner') {
          const campaignCharacters = localCampaign.id === activeCampaignId
            ? characters
            : loadCharacters(localCampaign.id);
          const storedShared = campaignStates[localCampaign.id] ?? loadCampaignState(localCampaign.id);
          const storedPrivate = privateCampaignStates[localCampaign.id] ?? loadPrivateCampaignState(localCampaign.id);
          const separated = separateCampaignData(storedShared, storedPrivate);
          const privateForRemote = { ...separated.privateState };
          const localPdfLibrary = Array.isArray(privateForRemote.pdfLibrary) ? privateForRemote.pdfLibrary : [];
          const pdfsRemainingOnDevice = localPdfLibrary.filter((pdf) => !isBuiltinPdfId(pdf.id));
          if (pdfsRemainingOnDevice.length) {
            skippedPdfs.push(...pdfsRemainingOnDevice.map((pdf) => ({
              campaignId: localCampaign.id,
              campaignName: localCampaign.name,
              name: pdf.name || 'PDF importado',
            })));
          }
          if (localPdfLibrary.length) {
            const builtInPdfs = localPdfLibrary.filter((pdf) => isBuiltinPdfId(pdf.id));
            if (builtInPdfs.length) privateForRemote.pdfLibrary = builtInPdfs;
            else delete privateForRemote.pdfLibrary;
          }

          const { error } = await supabase.rpc('create_campaign_with_invite', {
            p_campaign_id: remoteId,
            p_campaign_name: localCampaign.name,
            p_characters: campaignCharacters,
            p_state: separated.shared,
            p_private_state: privateForRemote,
            p_invite_code: inviteCode,
          });
          if (error) {
            const { data: verifiedOwner, error: verifyError } = await supabase
              .from('campaign_members')
              .select('role')
              .eq('campaign_id', remoteId)
              .eq('user_id', authUser.id)
              .maybeSingle();
            if (verifyError || verifiedOwner?.role !== 'owner') throw error;
          }
        }

        mapping[localCampaign.id] = { remoteId, inviteCode, name: localCampaign.name, complete: true };
        saveAccountMigrationMap(authUser.id, mapping);
        const remoteCampaign = {
          id: remoteId,
          name: localCampaign.name,
          role: 'owner',
          isRemote: true,
          inviteCode,
        };
        setCampaigns((current) => current.some((campaign) => campaign.id === remoteId)
          ? current.map((campaign) => campaign.id === remoteId ? remoteCampaign : campaign)
          : [...current, remoteCampaign]);
        migrated.push({ localId: localCampaign.id, id: remoteId, name: localCampaign.name, alreadyMigrated: Boolean(membership) });
      } catch (error) {
        errors.push(`${localCampaign.name}: ${accountAuthMessage(error)}`);
      }
    }
    return { ok: errors.length === 0, migrated, skippedPdfs, errors };
  }, [activeCampaignId, authReady, authUser, campaignStates, campaigns, characters, privateCampaignStates]);

  const broadcastRoll = useCallback((payload) => {
    const event = {
      ...payload,
      id: crypto.randomUUID(),
      campaignId: activeCampaignId,
      createdAt: new Date().toISOString(),
    };
    recordRoll(event);
    if (channelRef.current) {
      channelRef.current.send({ type: 'broadcast', event: 'dice_roll', payload: event });
    }
    rollHistoryChannelRef.current?.postMessage({ type: 'roll', payload: event });
  }, [activeCampaignId, recordRoll]);

  const broadcastPartyCheckEvent = useCallback((event) => {
    const payload = { campaignId: activeCampaignId, ...event };
    if (channelRef.current) {
      channelRef.current.send({ type: 'broadcast', event: 'party_check', payload });
    }
    partyCheckChannelRef.current?.postMessage(payload);
  }, [activeCampaignId]);

  const requestPartyCheck = useCallback((request) => {
    const nextRequest = { ...request, id: crypto.randomUUID() };
    setPartyChecks((current) => ({
      ...current,
      [activeCampaignId]: { request: nextRequest, results: [] },
    }));
    broadcastPartyCheckEvent({ action: 'request', request: nextRequest });
    return nextRequest;
  }, [activeCampaignId, broadcastPartyCheckEvent]);

  const submitPartyCheckResult = useCallback((requestId, result) => {
    const event = { action: 'result', requestId, result };
    applyPartyCheckEvent({ campaignId: activeCampaignId, ...event });
    broadcastPartyCheckEvent(event);
  }, [activeCampaignId, applyPartyCheckEvent, broadcastPartyCheckEvent]);

  const clearPartyCheck = useCallback((requestId) => {
    const event = { action: 'clear', requestId };
    applyPartyCheckEvent({ campaignId: activeCampaignId, ...event });
    broadcastPartyCheckEvent(event);
  }, [activeCampaignId, applyPartyCheckEvent, broadcastPartyCheckEvent]);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const dismissToast = useCallback((id) => {
    setToasts((list) => list.filter((t) => t.id !== id));
    if (timers.current[id]) {
      clearTimeout(timers.current[id]);
      delete timers.current[id];
    }
  }, []);

  const toast = useCallback(
    (message, tone = 'gold', action = null) => {
      const id = crypto.randomUUID();
      const actions = (Array.isArray(action) ? action : action ? [action] : []).filter(
        (item) => item && typeof item.label === 'string' && typeof item.onClick === 'function',
      );
      playSound(tone === 'danger' ? 'alert' : 'notice');
      setToasts((list) => [...list, { id, message, tone, action: actions }]);
      timers.current[id] = setTimeout(() => {
        setToasts((list) => list.filter((t) => t.id !== id));
        delete timers.current[id];
      }, actions.length ? 5200 : 3200);
    },
    [],
  );
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const clearRollHistory = useCallback(() => {
    setRollHistoryByCampaign((current) => ({ ...current, [activeCampaignId]: [] }));
  }, [activeCampaignId]);

  const localCampaignSummaries = useMemo(() => campaigns
    .filter((campaign) => !campaign.isRemote)
    .map((campaign) => {
      const localCharacters = campaign.id === activeCampaignId ? characters : loadCharacters(campaign.id);
      const shared = campaignStates[campaign.id] ?? loadCampaignState(campaign.id);
      const privateState = privateCampaignStates[campaign.id] ?? loadPrivateCampaignState(campaign.id);
      const separated = separateCampaignData(shared, privateState);
      const pdfs = Array.isArray(separated.privateState.pdfLibrary) ? separated.privateState.pdfLibrary : [];
      return {
        id: campaign.id,
        name: campaign.name,
        characterCount: localCharacters.length,
        localPdfCount: pdfs.filter((pdf) => !isBuiltinPdfId(pdf.id)).length,
      };
    }), [activeCampaignId, campaignStates, campaigns, characters, privateCampaignStates]);

  const localCharactersForInvite = useMemo(() => campaigns
    .filter((campaign) => !campaign.isRemote)
    .flatMap((campaign) => {
      const roster = campaign.id === activeCampaignId && !activeCampaign?.isRemote
        ? characters
        : loadCharacters(campaign.id);
      return roster.map((character) => ({
        key: `${campaign.id}:${character.id}`,
        campaignId: campaign.id,
        campaignName: campaign.name,
        character,
      }));
    }), [activeCampaign?.isRemote, activeCampaignId, campaigns, characters]);

  const blockedCombatEdit = useCallback((id, ownerOnly = false) => {
    const session = campaignState.combatSession;
    if (activeCampaign?.role !== 'member' || !session || session.mode === 'manual') return false;
    const blocked = campaignState.liveTable?.combatants?.some(entry =>
      entry.characterId && (!id || entry.characterId === id) &&
      (ownerOnly || !combatUserId || session.claims[entry.characterId] !== combatUserId));
    if (blocked) toastRef.current?.(ownerOnly ? 'El DM gestiona las fichas en combate.' :
      'Vincula tu ficha en Mesa antes de editarla durante el combate.', 'gold');
    return blocked;
  }, [activeCampaign?.role, campaignState.combatSession, campaignState.liveTable, combatUserId]);
  const updateCharacter = useCallback((id, updater) => {
    if (blockedCombatEdit(id)) return false;
    markSyncPending();
    setCharacters((list) => list.map((c) => (c.id === id ? updater(c) : c)));
    return true;
  }, [markSyncPending, blockedCombatEdit]);

  const addCharacter = useCallback(async (character) => {
    if (activeCampaignIdRef.current !== activeCampaignId) {
      toastRef.current?.('Cambiaste de campaña. Vuelve a importar la ficha en la campaña correcta.', 'danger');
      return false;
    }
    if (activeCampaign?.isRemote && activeCampaign.role === 'member') {
      if (!supabase || remoteLoadedCampaignId !== activeCampaignId || syncStatus !== 'synced') {
        toastRef.current?.('Espera a que la campaña esté sincronizada. Conservamos el borrador.', 'gold');
        return false;
      }
      const { error } = await supabase.rpc('create_my_character', { cid:activeCampaignId, hero:character });
      if (activeCampaignIdRef.current !== activeCampaignId || combatUserId !== authUserRef.current?.id) return false;
      if (error) {
        toastRef.current?.(isMissingAssignmentSnapshotRpc(error)
          ? 'Para añadir fichas de jugadores, el DM debe activar la versión actual de supabase_character_assignments.sql en Supabase.'
          : 'No se pudo crear la ficha. Comprueba la conexión y que no exista ya en la campaña.', 'danger');
        return false;
      }
      clearPendingCampaignCharacterSetup(activeCampaignId);
      setRemoteLoadedCampaignId(null);
      setSyncStatus('syncing');
      setSyncRetryCount(count=>count+1);
      return true;
    }
    // La Forja solo descarta el borrador después de confirmar la escritura.
    const next = [...charactersRef.current, character];
    if (!saveLocalJson(storageKeyForCampaign(activeCampaignId), next, 'la ficha', toastRef.current)) return false;
    charactersRef.current = next;
    markSyncPending();
    setCharacters((list) => [...list, character]);
    return true;
  }, [activeCampaignId, markSyncPending, activeCampaign, remoteLoadedCampaignId, syncStatus, combatUserId]);

  const removeCharacter = useCallback((id) => {
    if (activeCampaign?.role === 'member') return;
    if (blockedCombatEdit(id, true)) return;
    const character = characters.find((item) => item.id === id);
    if (!character) return;
    const deletedCampaignId = activeCampaignId;
    markSyncPending();
    setCharacters((list) => list.filter((item) => item.id !== id));
    toastRef.current?.(`Ficha de ${character.name} eliminada`, 'danger', {
      label: 'Deshacer',
      onClick: () => {
        if (activeCampaignIdRef.current !== deletedCampaignId) {
          toastRef.current?.('Vuelve a la campaña donde estaba esa ficha para deshacer la eliminación.', 'danger');
          return;
        }
        markSyncPending();
        setCharacters((list) =>
          list.some((item) => item.id === id) ? list : [...list, character],
        );
        toastRef.current?.(`Ficha de ${character.name} restaurada`, 'heal');
      },
    });
  }, [activeCampaignId, activeCampaign?.role, characters, markSyncPending, blockedCombatEdit]);

  const replaceCharacters = useCallback((list) => {
    if (activeCampaign?.role === 'member' || blockedCombatEdit(null, true)) return false;
    markSyncPending();
    setCharacters(list);
    return true;
  }, [activeCampaign?.role, markSyncPending, blockedCombatEdit]);

  const restParty = useCallback((type) => {
    if (blockedCombatEdit(null)) return { rested: 0, skipped: 0, blocked: true };
    const rested = characters.filter(canStartRest).length;
    const skipped = characters.length - rested;
    if (!rested) return { rested: 0, skipped, blocked: false };
    markSyncPending();
    setCharacters((list) => list.map((c) => canStartRest(c) ? applyRest(c, type) : c));
    if (type === 'long' && characters.some(h => applyRest(h, type).hp.current > h.hp.current)) playSound('heal');
    announceRest(type);
    return { rested, skipped };
  }, [markSyncPending, blockedCombatEdit, characters]);

  const tableSelection = useTableSelection({
    campaign: activeCampaign, userId: authUser?.id, characters,
    attendance: campaignState.playerInfo?.attendance,
    selectedId: tableHeroIds[activeCampaignId], updateSelection: updateTableHeroIds,
    listAssignments: listCampaignCharacterAssignments, subscribe: subscribeCampaignCharacterAssignments,
  });

  const value = {
    characters,
    updateCharacter,
    addCharacter,
    removeCharacter,
    replaceCharacters,
    restParty,
    toast,
    dismissToast,
    toasts,
    soundEnabled,
    soundSettings,
    changeSound,
    toggleSound,
    beginnerMode,
    guideLevel, setGuideLevel,
    campaigns,
    accountUser: authUser,
    accountReady: authReady,
    isPermanentAccount: Boolean(authUser && !authUser.is_anonymous),
    accountProfile,
    accountProfileStatus,
    accountProfileError,
    updateAccountProfile,
    updateAccountAvatar,
    accountPreferences,
    accountPreferencesStatus,
    updateAccountPreferences,
    localCampaignSummaries,
    localCharactersForInvite,
    accountCampaigns: campaigns.filter((campaign) => campaign.isRemote),
    accountCampaignsStatus,
    accountCampaignsError,
    refreshAccountCampaigns,
    listCampaignParticipants,
    listCampaignCharacterAssignments,
    subscribeCampaignCharacterAssignments,
    assignCampaignCharacter,
    releaseCampaignCharacterAssignment,
    linkAccount,
    signInAccount,
    signInWithGoogle,
    completeGoogleAccountFlow,
    requestAccountPasswordReset,
    updateRecoveredPassword,
    signOutAccount,
    migrateLocalCampaigns,
    activeCampaign,
    combatUserId,
    dashboardRole: activeCampaign?.role === 'member' ? 'player'
      : activeCampaign?.role === 'owner' ? playerPreview === activeCampaignId ? 'player' : 'dm' : preferredRole,
    setDashboardRole: role => {
      if (activeCampaign?.role === 'owner') setPlayerPreview(role === 'player' ? activeCampaignId : '');
      else if (!activeCampaign?.isRemote) setDashboardRole(role);
    },
    tableSelection,
    switchCampaign,
    removeCampaign,
    createCampaign,
    joinCampaignByCode,
    renewCampaignInvite,
    requestDiceRoll,
    broadcastRoll,
    rollHistory,
    clearRollHistory,
    partyCheck,
    requestPartyCheck,
    submitPartyCheckResult,
    clearPartyCheck,
    campaignState: activeCampaign?.isRemote && remoteLoadedCampaignId !== activeCampaignId ? EMPTY_CAMPAIGN_STATE : campaignState,
    updateCampaignState,
    replaceCampaignState,
    privateCampaignState: activeCampaign?.isRemote && (activeCampaign.role !== 'owner' || remoteLoadedCampaignId !== activeCampaignId)
      ? EMPTY_PRIVATE_CAMPAIGN_STATE : privateCampaignState,
    updatePrivateCampaignState,
    replacePrivateCampaignState,
    onlineCount,
    onlineUsers: isOnline && presence?.campaignId === activeCampaignId ? presence?.users : null,
    isOnline,
    syncStatus: syncReview && isOnline ? 'error' : syncStatus,
    syncNotice,
    retrySync,
    syncReview,
    resolveSyncConflict,
    lastSyncedAt,
    isCampaignLoading: Boolean(
      activeCampaign?.isRemote &&
      remoteLoadedCampaignId !== activeCampaignId &&
      isOnline &&
      syncStatus !== 'error',
    ),
    isCloudSync: isSupabaseConfigured,
  };

  return (
    <GameContext.Provider value={value}>
      {children}
      <DiceRollDialog
        effects={soundSettings.effects}
        request={activeDiceRequest}
        onComplete={completeDiceRoll}
      />
    </GameContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
