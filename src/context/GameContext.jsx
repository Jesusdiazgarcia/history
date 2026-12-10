import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_CHARACTERS, LYRA_PORTRAIT, PORTRAIT } from '../data/dndData';
import { applyRest, toMetricCharacter } from '../utils/character';
import { removeDemoCharacters } from '../utils/demoCharacters';
import { separateCampaignData, stripPrivateCampaignData } from '../utils/campaignState';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STORAGE_KEY = 'dd5e-characters-v1';
const CAMPAIGNS_KEY = 'dd5e-campaigns-v1';
const ACTIVE_CAMPAIGN_KEY = 'dd5e-active-campaign-v1';
const SOUND_KEY = 'dd5e-sound-v1';
const BEGINNER_MODE_KEY = 'dd5e-beginner-mode-v1';
const EMPTY_CAMPAIGN_STATE = {};
const EMPTY_PRIVATE_CAMPAIGN_STATE = {};
const GameContext = createContext(null);

const storageKeyForCampaign = (campaignId) =>
  !campaignId || campaignId === 'baldur' ? STORAGE_KEY : `dd5e-characters-${campaignId}`;
const campaignStateKeyFor = (campaignId) => `dd5e-campaign-state-${campaignId || 'baldur'}`;
const privateCampaignStateKeyFor = (campaignId) =>
  `dd5e-campaign-private-state-${campaignId || 'baldur'}`;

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

const playTone = (tone) => {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = tone === 'heal' ? 587.33 : tone === 'danger' ? 220 : 440;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.03, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.16);
  } catch {
    /* audio unavailable */
  }
};

const PORTRAIT_MIGRATIONS = { kaelen: PORTRAIT, lyra: LYRA_PORTRAIT };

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
      ? removeDemoCharacters(characters, DEFAULT_CHARACTERS)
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
  const [campaignStates, setCampaignStates] = useState(() => ({
    [activeCampaignId]: loadCampaignState(activeCampaignId),
  }));
  const [privateCampaignStates, setPrivateCampaignStates] = useState(() => ({
    [activeCampaignId]: loadPrivateCampaignState(activeCampaignId),
  }));
  const activeCampaign = campaigns.find((campaign) => campaign.id === activeCampaignId) || campaigns[0];
  const [partyChecks, setPartyChecks] = useState({});
  const partyCheckChannelRef = useRef(null);
  const partyCheck = partyChecks[activeCampaignId] || null;
  const campaignState = campaignStates[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
  const privateCampaignState =
    privateCampaignStates[activeCampaignId] || EMPTY_PRIVATE_CAMPAIGN_STATE;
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
  const [remoteLoadedCampaignId, setRemoteLoadedCampaignId] = useState(
    isSupabaseConfigured ? null : activeCampaignId,
  );
  const [toasts, setToasts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [beginnerMode, setBeginnerMode] = useState(() => {
    try {
      const saved = localStorage.getItem(BEGINNER_MODE_KEY);
      return saved === null || saved === 'true';
    } catch {
      return true;
    }
  });
  const timers = useRef({});
  const skipRemotePush = useRef(false);
  const skipRemotePrivatePush = useRef(false);
  const channelRef = useRef(null);
  const toastRef = useRef(null);
  const lastCloudError = useRef('');
  const [onlineCount, setOnlineCount] = useState(1);
  const [syncStatus, setSyncStatus] = useState(() =>
    isSupabaseConfigured && activeCampaign?.isRemote ? 'syncing' : 'local',
  );
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const updateCampaignState = useCallback((patch) => {
    setCampaignState((current) => {
      const updates = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...updates };
    });
  }, [setCampaignState]);
  const updatePrivateCampaignState = useCallback((patch) => {
    setPrivateCampaignState((current) => {
      const updates = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...updates };
    });
  }, [setPrivateCampaignState]);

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
    const message =
      error?.code === '42501'
        ? 'Supabase denegó el acceso. Ejecuta la versión actual de supabase_schema.sql en el SQL Editor.'
        : error?.code === 'anonymous_provider_disabled'
          ? 'Activa los inicios de sesión anónimos en Supabase Auth.'
          : error?.message || 'No se pudo sincronizar con Supabase.';
    setSyncStatus('error');
    if (lastCloudError.current === message) return;
    lastCloudError.current = message;
    toastRef.current?.(message, 'danger');
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    let cancelled = false;
    const initializeAnonymousSession = async () => {
      const { data, error } = await supabase.auth.getSession();
      if (error) {
        reportCloudError(error);
        return;
      }
      if (data.session) {
        if (!cancelled) setAuthReady(true);
        return;
      }
      const { error: signInError } = await supabase.auth.signInAnonymously();
      if (signInError) {
        reportCloudError(signInError);
        return;
      }
      if (!cancelled) setAuthReady(true);
    };
    initializeAnonymousSession();
    return () => {
      cancelled = true;
    };
  }, [reportCloudError]);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SOUND_KEY, String(next));
      } catch {
        /* storage unavailable */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(storageKeyForCampaign(activeCampaignId), JSON.stringify(characters));
    } catch {
      /* storage unavailable */
    }
    if (!isSupabaseConfigured || !supabase || !activeCampaign?.isRemote || !authReady) return;
    if (remoteLoadedCampaignId !== activeCampaignId) return;
    if (skipRemotePush.current) {
      skipRemotePush.current = false;
      return;
    }
    supabase
      .from('campaigns')
      .update(
        {
          characters,
          state: stripPrivateCampaignData(campaignState),
          updated_at: new Date().toISOString(),
        },
      )
      .eq('id', activeCampaignId)
      .then(({ error }) => {
        if (error) {
          reportCloudError(error);
          return;
        }
        lastCloudError.current = '';
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      });
  }, [
    characters,
    campaignState,
    activeCampaignId,
    activeCampaign?.isRemote,
    authReady,
    reportCloudError,
    remoteLoadedCampaignId,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(campaignStateKeyFor(activeCampaignId), JSON.stringify(campaignState));
    } catch {
      /* storage unavailable */
    }
  }, [campaignState, activeCampaignId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        privateCampaignStateKeyFor(activeCampaignId),
        JSON.stringify(privateCampaignState),
      );
    } catch {
      /* storage unavailable */
    }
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
    supabase
      .from('campaign_private_state')
      .upsert(
        {
          campaign_id: activeCampaignId,
          state: privateCampaignState,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'campaign_id' },
      )
      .then(({ error }) => {
        if (error) {
          reportCloudError(error);
          return;
        }
        lastCloudError.current = '';
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
      });
  }, [
    privateCampaignState,
    activeCampaignId,
    activeCampaign?.isRemote,
    activeCampaign?.role,
    authReady,
    remoteLoadedCampaignId,
    reportCloudError,
  ]);

  useEffect(() => {
    try {
      localStorage.setItem(BEGINNER_MODE_KEY, String(beginnerMode));
    } catch {
      /* storage unavailable */
    }
  }, [beginnerMode]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !activeCampaign?.isRemote) {
      return undefined;
    }
    if (!authReady) return undefined;

    let cancelled = false;
    const loadRemoteCampaign = async () => {
      const { data, error } = await supabase
        .from('campaigns')
        .select('characters, state')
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
          .select('state')
          .eq('campaign_id', activeCampaignId)
          .maybeSingle();
        if (cancelled) return;
        if (privateResult.error) {
          reportCloudError(privateResult.error);
          return;
        }
        privateData = privateResult.data;
      }

      if (Array.isArray(data.characters)) {
        skipRemotePush.current = !hasLegacyMeasurements(data.characters);
        setCharacters(data.characters.map(toMetricCharacter));
      }
      skipRemotePrivatePush.current = true;
      setCampaignState({
        ...loadCampaignState(activeCampaignId),
        ...stripPrivateCampaignData(data.state),
      });
      setPrivateCampaignState(
        activeCampaign.role === 'owner'
          ? privateData?.state || loadPrivateCampaignState(activeCampaignId)
          : {},
      );
      setRemoteLoadedCampaignId(activeCampaignId);
      lastCloudError.current = '';
      setSyncStatus('synced');
      setLastSyncedAt(new Date());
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
          if (Array.isArray(nextChars)) {
            skipRemotePush.current = !hasLegacyMeasurements(nextChars);
            setCharacters(nextChars.map(toMetricCharacter));
          }
          if (nextState && typeof nextState === 'object') {
            if (!Array.isArray(nextChars)) skipRemotePush.current = true;
            setRemoteLoadedCampaignId(activeCampaignId);
            setCampaignState((current) => ({
              ...current,
              ...stripPrivateCampaignData(nextState),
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
            skipRemotePrivatePush.current = true;
            setPrivateCampaignState(payload.new.state);
          }
        },
      )
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        setOnlineCount(Math.max(1, Object.keys(state).length));
      })
      .on('broadcast', { event: 'dice_roll' }, ({ payload }) => {
        if (payload?.player && payload?.label) {
          toastRef.current?.(`${payload.player}: ${payload.label} → ${payload.total} (${payload.detail})`, 'gold');
        }
      })
      .on('broadcast', { event: 'party_check' }, ({ payload }) => {
        applyPartyCheckEvent(payload);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          channel.track({ online_at: new Date().toISOString() });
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
    reportCloudError,
    setCampaignState,
    setPrivateCampaignState,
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
    setCampaignStates((current) => (
      current[id] ? current : { ...current, [id]: loadCampaignState(id) }
    ));
    setPrivateCampaignStates((current) => (
      current[id] ? current : { ...current, [id]: loadPrivateCampaignState(id) }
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
    setCampaignStates((current) => ({
      ...current,
      [next.id]: stripPrivateCampaignData(created.campaign_state),
    }));
    setPrivateCampaignStates((current) => ({ ...current, [next.id]: {} }));
    skipRemotePush.current = true;
    skipRemotePrivatePush.current = true;
    setRemoteLoadedCampaignId(next.id);
    setActiveCampaignId(next.id);
    setCharacters([]);
    setSyncStatus('synced');
    setLastSyncedAt(new Date());
    return next;
  }, [authReady, reportCloudError]);

  const joinCampaignByCode = useCallback(async (rawCode) => {
    const code = String(rawCode || '').trim().replace(/[\s-]/g, '').toLowerCase();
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
      if (error.message?.includes('invalid_invitation_code')) {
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
    setCampaignStates((current) => ({
      ...current,
      [next.id]: stripPrivateCampaignData(joined.campaign_state),
    }));
    setPrivateCampaignStates((current) => ({ ...current, [next.id]: {} }));
    skipRemotePush.current = true;
    skipRemotePrivatePush.current = true;
    setRemoteLoadedCampaignId(null);
    setSyncStatus('syncing');
    setActiveCampaignId(next.id);
    setCharacters(
      Array.isArray(joined.campaign_characters)
        ? joined.campaign_characters.map(toMetricCharacter)
        : [],
    );
    toastRef.current?.(`Te uniste a la campaña: ${next.name}`, 'heal');
    return next;
  }, [authReady, reportCloudError]);

  const broadcastRoll = useCallback((payload) => {
    if (channelRef.current) {
      channelRef.current.send({ type: 'broadcast', event: 'dice_roll', payload });
    }
  }, []);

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
      if (soundEnabled) playTone(tone);
      setToasts((list) => [...list, { id, message, tone, action: actions }]);
      timers.current[id] = setTimeout(() => {
        setToasts((list) => list.filter((t) => t.id !== id));
        delete timers.current[id];
      }, actions.length ? 5200 : 3200);
    },
    [soundEnabled],
  );
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const updateCharacter = useCallback((id, updater) => {
    setCharacters((list) => list.map((c) => (c.id === id ? updater(c) : c)));
  }, []);

  const addCharacter = useCallback((character) => {
    setCharacters((list) => [...list, character]);
  }, []);

  const removeCharacter = useCallback((id) => {
    setCharacters((list) => list.filter((c) => c.id !== id));
  }, []);

  const replaceCharacters = useCallback((list) => {
    setCharacters(list);
  }, []);

  const restParty = useCallback((type) => {
    setCharacters((list) => list.map((c) => applyRest(c, type)));
  }, []);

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
    toggleSound,
    beginnerMode,
    setBeginnerMode,
    campaigns,
    activeCampaign,
    switchCampaign,
    createCampaign,
    joinCampaignByCode,
    broadcastRoll,
    partyCheck,
    requestPartyCheck,
    submitPartyCheckResult,
    clearPartyCheck,
    campaignState,
    updateCampaignState,
    privateCampaignState,
    updatePrivateCampaignState,
    onlineCount,
    syncStatus,
    lastSyncedAt,
    isCloudSync: isSupabaseConfigured,
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error('useGame must be used inside GameProvider');
  return ctx;
}
