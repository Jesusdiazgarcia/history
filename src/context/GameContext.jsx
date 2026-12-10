import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_CHARACTERS, LYRA_PORTRAIT, PORTRAIT } from '../data/dndData';
import { applyRest, toMetricCharacter } from '../utils/character';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

const STORAGE_KEY = 'dd5e-characters-v1';
const CAMPAIGNS_KEY = 'dd5e-campaigns-v1';
const ACTIVE_CAMPAIGN_KEY = 'dd5e-active-campaign-v1';
const SOUND_KEY = 'dd5e-sound-v1';
const GameContext = createContext(null);

const storageKeyForCampaign = (campaignId) =>
  !campaignId || campaignId === 'baldur' ? STORAGE_KEY : `dd5e-characters-${campaignId}`;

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
  const [campaignState, setCampaignState] = useState({});
  const [toasts, setToasts] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(() => {
    try {
      return localStorage.getItem(SOUND_KEY) !== 'false';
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
  }, [characters, campaignState, activeCampaignId, campaigns, reportCloudError]);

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
        if (data) {
          if (Array.isArray(data.characters)) {
            skipRemotePush.current = !hasLegacyMeasurements(data.characters);
            setCharacters(data.characters.map(toMetricCharacter));
          } else {
            skipRemotePush.current = true;
          }
          if (data.state && typeof data.state === 'object') setCampaignState(data.state);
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
            setCampaignState(nextState);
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
  }, [activeCampaignId, reportCloudError]);

  useEffect(() => {
    try {
      localStorage.setItem(CAMPAIGNS_KEY, JSON.stringify(campaigns));
      localStorage.setItem(ACTIVE_CAMPAIGN_KEY, activeCampaignId);
    } catch {
      /* storage unavailable */
    }
  }, [campaigns, activeCampaignId]);

  const switchCampaign = useCallback((id) => {
    setActiveCampaignId(id);
    setCharacters(loadCharacters(id));
  }, []);

  const createCampaign = useCallback((name) => {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const id = crypto.randomUUID().slice(0, 8);
    const next = { id, name: trimmed };
    setCampaigns((list) => [...list, next]);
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
      if (soundEnabled) playTone(tone);
      setToasts((list) => [...list, { id, message, tone, action }]);
      timers.current[id] = setTimeout(() => {
        setToasts((list) => list.filter((t) => t.id !== id));
        delete timers.current[id];
      }, action ? 5200 : 3200);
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
    campaigns,
    activeCampaign,
    switchCampaign,
    createCampaign,
    joinCampaignByCode,
    broadcastRoll,
    campaignState,
    updateCampaignState: setCampaignState,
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
