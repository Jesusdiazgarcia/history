import { announceRest } from '../utils/gameArt';
import { recordJournalChanges } from '../utils/personalJournal';
import { playSound, readSoundSettings, saveSoundSettings, subscribeSoundSettings } from '../utils/gameSound';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import kaelenPortrait from '../assets/art/kaelen.jpg';
import lyraPortrait from '../assets/art/lyra.jpg';
import { applyRest, toMetricCharacter } from '../utils/character';
import { removeDemoCharacters } from '../utils/demoCharacters';
import { saveLocalJson } from '../utils/localSave';
import { extractInviteCode } from '../utils/inviteLinks';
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
  getGoogleCallbackUrl,
  GOOGLE_AUTH_FLOW_KEY,
  verifyGoogleSession,
  shouldBlockExternalAccountSwitch,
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
const pendingCampaignStateKeyFor = (campaignId) => `dd5e-pending-campaign-${campaignId}`;
const pendingPrivateStateKeyFor = (campaignId) => `dd5e-pending-private-${campaignId}`;
const remoteVersionKeyFor = (campaignId, scope) => `dd5e-remote-version-${scope}-${campaignId}`;
const accountMigrationKeyFor = (userId) => `dd5e-account-migration-v1-${userId}`;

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

const loadCampaigns = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CAMPAIGNS_KEY) || 'null');
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    /* ignore */
  }
  return [{ id: 'baldur', name: 'La Caída de Baldur' }];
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
    return campaignId === 'baldur'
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
      return localStorage.getItem(ACTIVE_CAMPAIGN_KEY) || 'baldur';
    } catch {
      return 'baldur';
    }
  });
  const [characters, setCharacters] = useState(() => loadCharacters(activeCampaignId));
  const charactersRef = useRef(characters);
  const [campaignStates, setCampaignStates] = useState(() => ({
    [activeCampaignId]: loadCampaignState(activeCampaignId),
  }));
  const [privateCampaignStates, setPrivateCampaignStates] = useState(() => ({
    [activeCampaignId]: loadPrivateCampaignState(activeCampaignId),
  }));
  const [rollHistoryByCampaign, setRollHistoryByCampaign] = useState(() => ({
    [activeCampaignId]: loadRollHistory(activeCampaignId),
  }));
  const [activeDiceRequest, setActiveDiceRequest] = useState(null);
  const currentDiceRollRef = useRef(null);
  const diceRollQueueRef = useRef([]);
  const rollHistory = useMemo(
    () => rollHistoryByCampaign[activeCampaignId] ?? loadRollHistory(activeCampaignId),
    [activeCampaignId, rollHistoryByCampaign],
  );
  const activeCampaign = campaigns.find((campaign) => campaign.id === activeCampaignId) || campaigns[0];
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
    setCampaignStates((current) => {
      const previous = current[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
      const next = typeof updater === 'function' ? updater(previous) : updater;
      return { ...current, [activeCampaignId]: next };
    });
  }, [activeCampaignId]);
  const setPrivateCampaignState = useCallback((updater) => {
    setPrivateCampaignStates((current) => {
      const previous = current[activeCampaignId] || {};
      const next = typeof updater === 'function' ? updater(previous) : updater;
      return { ...current, [activeCampaignId]: next };
    });
  }, [activeCampaignId]);
  // En campañas locales, la pantalla de combate y la mesa pueden estar en pestañas distintas.
  useEffect(() => {
    if (activeCampaign?.isRemote) return;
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
  const [accountCampaignsStatus, setAccountCampaignsStatus] = useState('idle');
  const [accountCampaignsError, setAccountCampaignsError] = useState('');
  const accountCampaignsRequestRef = useRef(0);
  const [combatUserId, setCombatUserId] = useState('');
  const [preferredRole, setDashboardRole] = useState(() => {
    try { return localStorage.getItem('dd5e-dashboard-role-v1') === 'dm' ? 'dm' : 'player'; }
    catch { return 'player'; }
  });
  useEffect(() => {
    try { localStorage.setItem('dd5e-dashboard-role-v1', preferredRole); }
    catch { /* Mantener la elección en memoria. */ }
  }, [preferredRole]);
  const [tableHeroIds, setTableHeroIds] = useState({});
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
    if (!activeCampaign?.isRemote) return;
    if (!navigator.onLine) {
      setIsOnline(false);
      setSyncStatus('offline');
      return;
    }
    setSyncStatus('syncing');
    setSyncRetryCount((count) => count + 1);
  }, [activeCampaign?.isRemote]);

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
    if (candidate?.campaignId && candidate.campaignId !== activeCampaignId) return;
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
        ? 'Supabase denegó el acceso. Ejecuta la versión actual de supabase_schema.sql en el SQL Editor.'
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
  }, [activeCampaign, activeCampaignId, syncReview, clearReview, retrySync, setCampaignState, setPrivateCampaignState]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    let cancelled = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (cancelled) return;
      const user = session?.user || null;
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

  const refreshAccountCampaigns = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser || authUser.is_anonymous) {
      return { ok: false, error: 'Inicia sesión con una cuenta para recuperar campañas.' };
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
      setCampaigns((current) => {
        const remoteById = new Map(remoteCampaigns.map((campaign) => [campaign.id, campaign]));
        return [
          ...current.filter((campaign) => !campaign.isRemote),
          ...remoteCampaigns.map((campaign) => ({
            ...campaign,
            inviteCode: current.find((item) => item.id === campaign.id)?.inviteCode,
          })),
          ...current.filter((campaign) => campaign.isRemote && !remoteById.has(campaign.id)),
        ];
      });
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

  useEffect(() => {
    if (!authReady || !authUser || authUser.is_anonymous) {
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

        const { data: remote, error: readError } = await supabase
          .from('campaigns')
          .select('characters, state, updated_at')
          .eq('id', activeCampaignId)
          .maybeSingle();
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

        const updatedAt = nextRemoteTimestamp(remote.updated_at);
        let savedAt = remote.updated_at;
        // Aceptar los datos que ya están en el servidor no genera una nueva versión.
        if (hasLegacyMeasurements(remote.characters) || !areSyncValuesEqual(merged.value, remoteSnapshot)) {
          let updateQuery = supabase
            .from('campaigns')
            .update({
              characters: rebasedPending.characters,
              state: rebasedPending.state,
              updated_at: updatedAt,
            })
            .eq('id', activeCampaignId);
          updateQuery = typeof remote.updated_at === 'string'
            ? updateQuery.eq('updated_at', remote.updated_at)
            : updateQuery.is('updated_at', null);
          const { data, error } = await updateQuery.select('updated_at').maybeSingle();
          if (activeCampaignIdRef.current !== activeCampaignId) return;
          if (error) {
            reportCloudError(error);
            return;
          }
          if (!data) {
            pendingToSync = rebasedPending;
            continue;
          }
          savedAt = data.updated_at || updatedAt;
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
    authReady,
    reportCloudError,
    reportSyncConflict,
    clearReview,
    setCampaignState,
    setPrivateCampaignState,
    remoteLoadedCampaignId,
    syncRetryCount,
  ]);

  useEffect(() => {
    saveLocalJson(campaignStateKeyFor(activeCampaignId), campaignState, 'la campaña', toastRef.current);
  }, [campaignState, activeCampaignId]);

  useEffect(() => {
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
    authReady,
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
    characters,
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
    const loadRemoteCampaign = async () => {
      if (!navigator.onLine) {
        setIsOnline(false);
        setSyncStatus('offline');
        return;
      }
      const { data, error } = await supabase
        .from('campaigns')
        .select('characters, state, updated_at')
        .eq('id', activeCampaignId)
        .maybeSingle();
      if (cancelled) return;
      if (error) {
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

      const pendingCampaign = readPendingState(pendingCampaignStateKeyFor(activeCampaignId));
      const pendingPrivate = activeCampaign.role === 'owner'
        ? readPendingState(pendingPrivateStateKeyFor(activeCampaignId)) : null;
      const remoteCharacters = Array.isArray(data.characters)
        ? data.characters.map(toMetricCharacter)
        : [];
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
        : { ...loadCampaignState(activeCampaignId), ...remoteState });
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
        (payload) => {
          const nextChars = payload.new?.characters;
          const nextState = payload.new?.state;
          const remoteCharacters = Array.isArray(nextChars)
            ? nextChars.map(toMetricCharacter)
            : [];
          const storedPrivate = activeCampaign.role === 'owner' ? privateCampaignStateRef.current : {};
          const separatedRealtime = separateCampaignData(nextState || {}, storedPrivate);
          const remoteCampaignState = separatedRealtime.shared;
          const claimedLegacyPrivate = activeCampaign.role === 'owner' && (
            (Array.isArray(nextState?.pdfLibrary) && !Array.isArray(storedPrivate.pdfLibrary)) ||
            (!storedPrivate.dmTopics && Boolean(nextState?.dmTopics)) ||
            (!storedPrivate.dmTools && Boolean(nextState?.dmTools))
          );
          const pending = readPendingState(pendingCampaignStateKeyFor(activeCampaignId));
          const hasConflict = pending &&
            hasRemoteVersionConflict(pending, payload.new?.updated_at) &&
            (
              (Array.isArray(nextChars) &&
                !areSyncValuesEqual(pending.characters, remoteCharacters)) ||
              (nextState && typeof nextState === 'object' &&
                !areSyncValuesEqual(pending.state, remoteCampaignState))
            );
          if (hasConflict) {
            setSyncNotice(
              'La campaña cambió en otro dispositivo. Se intentarán combinar los cambios sin sobrescribirlos.',
            );
            setSyncStatus('syncing');
            setSyncRetryCount((count) => count + 1);
            return;
          }
          storeRemoteVersion(activeCampaignId, 'campaign', payload.new?.updated_at);
          remoteSnapshotsRef.current.campaign = {
            characters: remoteCharacters,
            state: remoteCampaignState,
          };
          if (Array.isArray(nextChars)) {
            skipRemotePush.current = !hasLegacyMeasurements(nextChars);
            setCharacters(remoteCharacters);
          }
          if (nextState && typeof nextState === 'object') {
            if (!Array.isArray(nextChars)) skipRemotePush.current = true;
            if (claimedLegacyPrivate) {
              skipRemotePrivatePush.current = false;
              setPrivateCampaignState(separatedRealtime.privateState);
            }
            setRemoteLoadedCampaignId(activeCampaignId);
            setCampaignState((current) => ({
              ...current,
              ...remoteCampaignState,
            }));
          }
        },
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
        setOnlineCount(Math.max(1, Object.keys(state).length));
        const users = Object.values(state).flat().map(p => p.userId);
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

    return () => {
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
    combatUserId,
    recordRoll,
    reportCloudError,
    setCampaignState,
    setPrivateCampaignState,
    syncRetryCount,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(campaigns));
      localStorage.setItem(ACTIVE_CAMPAIGN_KEY, activeCampaignId);
    } catch {
      /* storage unavailable */
    }
  }, [campaigns, activeCampaignId]);

  const switchCampaign = useCallback((id) => {
    const targetCampaign = campaigns.find((campaign) => campaign.id === id);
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
    setCharacters(loadCharacters(id));
  }, [campaigns]);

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
  }, [authReady, reportCloudError]);

  const joinCampaignByCode = useCallback(async (rawCode) => {
    const code = extractInviteCode(rawCode, window.location.origin)
      .replace(/[\s-]/g, '')
      .toLowerCase();
    if (!code) return null;
    if (!isSupabaseConfigured || !supabase) {
      toastRef.current?.('Configura Supabase para unirte a salas remotas', 'danger');
      return null;
    }
    if (!authReady) {
      toastRef.current?.(
        'La sesión segura todavía no está lista. Inténtalo de nuevo en unos segundos.',
        'danger',
      );
      return null;
    }
    if (!/^[a-f0-9]{32}$/.test(code)) {
      toastRef.current?.('El código de invitación debe tener 32 caracteres hexadecimales.', 'danger');
      return null;
    }
    const { data, error } = await supabase.rpc('join_campaign_by_invite', {
      p_invite_code: code,
    });
    if (error) {
      if (error.message?.includes('invite_expired')) {
        toastRef.current?.('Este enlace venció. Pídele al DM que genere uno nuevo.', 'danger');
      } else if (error.message?.includes('invite_limit_reached')) {
        toastRef.current?.('Este enlace alcanzó el límite de usos. Pídele al DM que lo renueve.', 'danger');
      } else if (error.message?.includes('invalid_invitation_code')) {
        toastRef.current?.('Código de invitación no válido.', 'danger');
      } else {
        reportCloudError(error);
      }
      return null;
    }
    const joined = Array.isArray(data) ? data[0] : data;
    if (!joined) {
      toastRef.current?.('No se encontró una campaña para ese código.', 'danger');
      return null;
    }
    const next = {
      id: joined.campaign_id,
      name: joined.campaign_name,
      role: joined.campaign_role === 'owner' ? 'owner' : 'member',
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
    setCharacters(
      Array.isArray(joined.campaign_characters)
        ? joined.campaign_characters.map(toMetricCharacter)
        : [],
    );
    toastRef.current?.(`Te uniste a la campaña: ${next.name}`, 'heal');
    return next;
  }, [authReady, reportCloudError]);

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

  const signInAccount = useCallback(async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase || !authReady) {
      return { ok: false, error: 'La conexión segura todavía no está lista. Inténtalo de nuevo.' };
    }
    const normalizedEmail = String(email || '').trim().toLowerCase();
    if (!normalizedEmail || !password) return { ok: false, error: 'Escribe tu correo y contraseña.' };
    if (authUser?.is_anonymous) {
      const hasRemoteCampaign = campaigns.some((campaign) => campaign.isRemote);
      const hasPendingRemoteChanges = campaigns.some((campaign) => campaign.isRemote && (
        readPendingState(pendingCampaignStateKeyFor(campaign.id)) ||
        readPendingState(pendingPrivateStateKeyFor(campaign.id))
      ));
      if (shouldBlockExternalAccountSwitch({
        isAnonymous: true,
        hasRemoteCampaign,
        hasPendingRemoteChanges,
      })) {
        return {
          ok: false,
          error: 'Este navegador ya tiene una sesión invitada vinculada a campañas compartidas. Vincula esa sesión a una cuenta o guarda y transfiere sus campañas antes de entrar con otra cuenta.',
        };
      }
    }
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
  }, [authReady, authUser, campaigns]);

  const signInWithGoogle = useCallback(async (mode = 'login') => {
    const flowMode = mode === 'link' ? 'link' : 'login';
    if (!isSupabaseConfigured || !supabase || !authReady || !authUser) {
      return { ok: false, error: 'La conexión segura todavía no está lista. Inténtalo de nuevo.' };
    }
    if (flowMode === 'link' && !authUser.is_anonymous) {
      return { ok: false, error: 'La sesión ya está vinculada a una cuenta.' };
    }
    if (flowMode === 'login' && authUser.is_anonymous) {
      const hasRemoteCampaign = campaigns.some((campaign) => campaign.isRemote);
      const hasPendingRemoteChanges = campaigns.some((campaign) => campaign.isRemote && (
        readPendingState(pendingCampaignStateKeyFor(campaign.id)) ||
        readPendingState(pendingPrivateStateKeyFor(campaign.id))
      ));
      if (shouldBlockExternalAccountSwitch({
        isAnonymous: true,
        hasRemoteCampaign,
        hasPendingRemoteChanges,
      })) {
        return {
          ok: false,
          error: 'Este navegador tiene una sesión invitada vinculada a campañas compartidas. Vincula primero esa sesión a Google; entrar con otra cuenta podría quitarte el acceso a esta partida.',
        };
      }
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
  }, [authReady, authUser, campaigns]);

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
    const fallback = localCampaigns[0] || { id: 'baldur', name: 'La Caída de Baldur', role: 'local', isRemote: false };
    setCampaigns(localCampaigns.length ? localCampaigns : [fallback]);
    setActiveCampaignId(fallback.id);
    setCharacters(loadCharacters(fallback.id));
    setRemoteLoadedCampaignId(fallback.id);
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
  }, [authUser, campaigns, isOnline]);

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

  const addCharacter = useCallback((character) => {
    if (activeCampaignIdRef.current !== activeCampaignId) {
      toastRef.current?.('Cambiaste de campaña. Vuelve a importar la ficha en la campaña correcta.', 'danger');
      return false;
    }
    // La Forja solo descarta el borrador después de confirmar la escritura.
    const next = [...charactersRef.current, character];
    if (!saveLocalJson(storageKeyForCampaign(activeCampaignId), next, 'la ficha', toastRef.current)) return false;
    charactersRef.current = next;
    markSyncPending();
    setCharacters((list) => [...list, character]);
    return true;
  }, [activeCampaignId, markSyncPending]);

  const removeCharacter = useCallback((id) => {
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
  }, [activeCampaignId, characters, markSyncPending, blockedCombatEdit]);

  const replaceCharacters = useCallback((list) => {
    if (blockedCombatEdit(null, true)) return;
    markSyncPending();
    setCharacters(list);
  }, [markSyncPending, blockedCombatEdit]);

  const restParty = useCallback((type) => {
    if (blockedCombatEdit(null)) return false;
    markSyncPending();
    setCharacters((list) => list.map((c) => applyRest(c, type)));
    if (type === 'long' && characters.some(h => applyRest(h, type).hp.current > h.hp.current)) playSound('heal');
    announceRest(type);
    return true;
  }, [markSyncPending, blockedCombatEdit, characters]);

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
    localCampaignSummaries,
    accountCampaigns: campaigns.filter((campaign) => campaign.isRemote),
    accountCampaignsStatus,
    accountCampaignsError,
    refreshAccountCampaigns,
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
    dashboardRole: activeCampaign?.role === 'member' ? 'player' : preferredRole,
    setDashboardRole,
    tableHeroId: tableHeroIds[activeCampaignId],
    setTableHeroIds,
    switchCampaign,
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
    campaignState,
    updateCampaignState,
    replaceCampaignState,
    privateCampaignState,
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
