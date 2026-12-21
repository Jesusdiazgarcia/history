export const AMBIENCE_MODES = {
  auto: {
    label: 'Automático',
    icon: 'auto_awesome',
    description: 'Cambia solo según la escena, el combate y el descanso.',
  },
  exploration: {
    label: 'Exploración',
    icon: 'explore',
    cue: 'explore',
    description: 'Sonido tranquilo para descubrir lugares y hablar con personajes.',
  },
  combat: {
    label: 'Combate',
    icon: 'swords',
    cue: 'combat',
    description: 'Entrada marcial para iniciar un encuentro.',
  },
  danger: {
    label: 'Peligro',
    icon: 'warning',
    cue: 'danger',
    description: 'Tensión para cuando un héroe está al límite.',
  },
  victory: {
    label: 'Victoria',
    icon: 'emoji_events',
    cue: 'victory',
    description: 'Fanfarria breve al resolver un encuentro.',
  },
  rest: {
    label: 'Descanso',
    icon: 'camping',
    cue: 'rest',
    description: 'Ambiente suave para recuperar fuerzas.',
  },
};

export const AMBIENCE_MODE_IDS = ['exploration', 'combat', 'danger', 'victory', 'rest'];
const VICTORY_WINDOW_MS = 5 * 60 * 1000;

export function victoryExpiresAt(state) {
  const latest = state?.encounterResults?.[0];
  const created = Date.parse(latest?.createdAt || '');
  return latest?.outcome === 'Victoria' && Number.isFinite(created) ? created + VICTORY_WINDOW_MS : 0;
}

export function ambientPattern(mode, notes, baseInterval = 2600) {
  const [interval, factors] = ({
    combat: [1250, [1, .75, 1, .5]],
    danger: [950, [.5, .53, .5, .75]],
    victory: [1650, [1, 1.25, 1.5, 2]],
    rest: [3400, [.5, .75, 1, .75]],
  })[mode] || [baseInterval, null];
  return { interval, melody: factors && notes.length ? factors.map(f => notes[0] * f) : notes };
}

export function resolveAmbienceMode(campaignState, { characters = [], now = Date.now() } = {}) {
  const selected = campaignState?.ambienceMode;
  if (AMBIENCE_MODE_IDS.includes(selected)) return selected;

  const live = campaignState?.liveTable;
  const entries = Array.isArray(live?.combatants) ? live.combatants : null;
  const inCombat = entries ? entries.some(e => e.kind === 'enemy' && !e.protectedTarget &&
    !e.scenery && e.healthStatus !== 'Caído') : Number(live?.round) > 0;
  if (inCombat) {
    const danger = (Array.isArray(characters) ? characters : []).some((hero) => {
      if (!hero || campaignState?.playerInfo?.attendance?.[hero.id] === false) return false;
      const participant = entries?.find(e => e.characterId === hero.id && e.kind === 'hero');
      if (entries && !participant) return false;
      const current = Number(hero.hp?.current ?? 1);
      const max = Math.max(1, Number(hero?.hp?.max) || 1);
      const conditions = [hero.conditions, participant?.conditions].filter(Array.isArray).flat();
      return current <= 0 ||
        current / max <= 0.25 ||
        hero?.dead ||
        hero?.deathSaves?.dead ||
        conditions.some((item) => ['Inconsciente', 'Paralizado', 'Aturdido'].includes(item));
    });
    return danger ? 'danger' : 'combat';
  }
  if (campaignState?.camp) return 'rest';

  const expires = victoryExpiresAt(campaignState);
  if (expires > now && expires - now <= VICTORY_WINDOW_MS) {
    return 'victory';
  }
  return 'exploration';
}

export function ambienceModeInfo(mode) {
  return AMBIENCE_MODES[mode] || AMBIENCE_MODES.exploration;
}
