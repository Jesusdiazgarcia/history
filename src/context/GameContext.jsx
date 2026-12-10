import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_CHARACTERS, LYRA_PORTRAIT, PORTRAIT } from '../data/dndData';
import { applyRest, toMetricCharacter } from '../utils/character';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STORAGE_KEY = 'dd5e-characters-v1';
const CAMPAIGNS_KEY = 'dd5e-campaigns-v1';
const ACTIVE_CAMPAIGN_KEY = 'dd5e-active-campaign-v1';
const SOUND_KEY = 'dd5e-sound-v1';
const BEGINNER_MODE_KEY = 'dd5e-beginner-mode-v1';
const EMPTY_CAMPAIGN_STATE = {};
const GameContext = createContext(null);

const storageKeyForCampaign = (campaignId) =>
  !campaignId || campaignId === 'baldur' ? STORAGE_KEY : `dd5e-characters-${campaignId}`;
const campaignStateKeyFor = (campaignId) => `dd5e-campaign-state-${campaignId || 'baldur'}`;

const loadCampaignState = (campaignId) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(campaignStateKeyFor(campaignId)) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : EMPTY_CAMPAIGN_STATE;
  } catch {
    return EMPTY_CAMPAIGN_STATE;
  }
};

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
    if (!raw) return campaignId === 'baldur' ? DEFAULT_CHARACTERS : [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return campaignId === 'baldur' ? DEFAULT_CHARACTERS : [];
    return parsed.map((c) => {
      const localPortrait = PORTRAIT_MIGRATIONS[c.id];
      const isExternal = typeof c.portrait === 'string' && c.portrait.startsWith('https://lh3.googleusercontent.com');
      const withPortrait = localPortrait && (!c.portrait || isExternal) ? { ...c, portrait: localPortrait } : c;
      const metricCharacter = toMetricCharacter(withPortrait);
      if (typeof metricCharacter.exp !== 'number') {
        return { ...metricCharacter, exp: Number(metricCharacter.xp) || 0 };
      }
      return metricCharacter;
    });
  } catch {
    return campaignId === 'baldur' ? DEFAULT_CHARACTERS : [];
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
  const [partyChecks, setPartyChecks] = useState({});
  const partyCheckChannelRef = useRef(null);
  const partyCheck = partyChecks[activeCampaignId] || null;
  const campaignState = campaignStates[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
  const setCampaignState = useCallback((updater) => {
    setCampaignStates((current) => {
      const previous = current[activeCampaignId] || EMPTY_CAMPAIGN_STATE;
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
  const channelRef = useRef(null);
  const toastRef = useRef(null);
  const lastCloudError = useRef('');
  const [onlineCount, setOnlineCount] = useState(1);
  const [syncStatus, setSyncStatus] = useState(isSupabaseConfigured ? 'syncing' : 'local');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const updateCampaignState = useCallback((patch) => {
    setCampaignState((current) => {
      const updates = typeof patch === 'function' ? patch(current) : patch;
      return { ...current, ...updates };
    });
  }, [setCampaignState]);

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
        ? 'Supabase no tiene permisos para campaigns. Ejecuta supabase_schema.sql en el SQL Editor del proyecto.'
        : error?.message || 'No se pudo sincronizar con Supabase.';
    setSyncStatus('error');
    if (lastCloudError.current === message) return;
    lastCloudError.current = message;
    toastRef.current?.(message, 'danger');
  }, []);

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
    if (!isSupabaseConfigured || !supabase) return;
    if (remoteLoadedCampaignId !== activeCampaignId) return;
    if (skipRemotePush.current) {
      skipRemotePush.current = false;
      return;
    }
    const campName =
      campaigns.find((c) => c.id === activeCampaignId)?.name || 'Campaña';
    supabase
      .from('campaigns')
      .upsert(
        {
          id: activeCampaignId,
          name: campName,
          characters,
          state: campaignState,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' },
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
  }, [characters, campaignState, activeCampaignId, campaigns, reportCloudError, remoteLoadedCampaignId]);

  useEffect(() => {
    try {
      localStorage.setItem(campaignStateKeyFor(activeCampaignId), JSON.stringify(campaignState));
    } catch {
      /* storage unavailable */
    }
  }, [campaignState, activeCampaignId]);

  useEffect(() => {
    try {
      localStorage.setItem(BEGINNER_MODE_KEY, String(beginnerMode));
    } catch {
      /* storage unavailable */
    }
  }, [beginnerMode]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return undefined;
    let cancelled = false;
    supabase
      .from('campaigns')
      .select('characters, state')
      .eq('id', activeCampaignId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          reportCloudError(error);
          return;
        }
        lastCloudError.current = '';
        setSyncStatus('synced');
        setLastSyncedAt(new Date());
        setRemoteLoadedCampaignId(activeCampaignId);
        if (data) {
          if (Array.isArray(data.characters)) {
            setCharacters(data.characters.map(toMetricCharacter));
          } else {
            skipRemotePush.current = false;
          }
          if (data.state && typeof data.state === 'object') {
            const localState = loadCampaignState(activeCampaignId);
            setCampaignState({ ...localState, ...data.state });
          }
        }
      });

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
            setCampaignState((current) => ({ ...current, ...nextState }));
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
  }, [activeCampaignId, applyPartyCheckEvent, reportCloudError, setCampaignState]);

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(campaigns));
      localStorage.setItem(ACTIVE_CAMPAIGN_KEY, activeCampaignId);
    } catch {
      /* storage unavailable */
    }
  }, [campaigns, activeCampaignId]);

  const switchCampaign = useCallback((id) => {
    setCampaignStates((current) => (
      current[id] ? current : { ...current, [id]: loadCampaignState(id) }
    ));
    setActiveCampaignId(id);
    setCharacters(loadCharacters(id));
  }, []);

  const createCampaign = useCallback((name) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const id = crypto.randomUUID().slice(0, 8);
    const next = { id, name: trimmed };
    setCampaigns((list) => [...list, next]);
    setCampaignStates((current) => ({ ...current, [id]: EMPTY_CAMPAIGN_STATE }));
    setActiveCampaignId(id);
    setCharacters([]);
    return next;
  }, []);

  const joinCampaignByCode = useCallback(async (rawCode) => {
    const code = String(rawCode || '').trim().toLowerCase();
    if (!code) return null;
    if (!isSupabaseConfigured || !supabase) {
      toastRef.current?.('Configura Supabase para unirte a salas remotas', 'danger');
      return null;
    }
    const { data, error } = await supabase
      .from('campaigns')
      .select('id, name, characters')
      .eq('id', code)
      .maybeSingle();
    if (error || !data) {
      toastRef.current?.(`No se encontró la sala "${code.toUpperCase()}"`, 'danger');
      return null;
    }
    setCampaigns((list) =>
      list.some((c) => c.id === data.id) ? list : [...list, { id: data.id, name: data.name }],
    );
    setCampaignStates((current) => (
      current[data.id] ? current : { ...current, [data.id]: loadCampaignState(data.id) }
    ));
    skipRemotePush.current = !hasLegacyMeasurements(data.characters || []);
    setActiveCampaignId(data.id);
    setCharacters(
      Array.isArray(data.characters) ? data.characters.map(toMetricCharacter) : [],
    );
    toastRef.current?.(`Conectado a sala: ${data.name}`, 'heal');
    return data;
  }, []);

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

  const activeCampaign = campaigns.find((c) => c.id === activeCampaignId) || campaigns[0];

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
