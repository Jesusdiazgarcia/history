import { startMonsterTurn } from '../../utils/monsterRules';
import { isLairAction } from '../../utils/combatRules';
export const STORAGE_KEY = (campaignId) => `dd5e-combat-${campaignId || 'baldur'}`;
export const EMPTY_ENCOUNTER = { entries: [], activeId: null, round: 1, log: [] };
export const DEFAULT_SHORTCUTS = { startCombat: 's', rollInitiative: 'i', nextTurn: 'n' };
export const DEFAULT_PLAYER_DISPLAY = {
  showInitiative: true,
  showHealth: true,
  showConditions: true,
  showHeroEffects: false,
};
export const SHORTCUT_OPTIONS = ['', 's', 'i', 'n', 'q', 'w', 'e', 'a', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'u', 'b', 'm'];
export const CONDITIONS = [
  'Cegado', 'Encantado', 'Ensordecido', 'Asustado', 'Agarrado',
  'Incapacitado', 'Invisible', 'Paralizado', 'Petrificado', 'Envenenado',
  'Derribado', 'Restringido', 'Aturdido', 'Inconsciente', 'Concentración',
];
export const CONDITION_ICONS = {
  Envenenado: 'science',
  Derribado: 'south',
  Aturdido: 'bolt',
  Concentración: 'psychology',
  Inconsciente: 'bedtime',
};
export const CONDITION_GROUPS = [
  { label: 'Percepción', conditions: ['Cegado', 'Ensordecido', 'Invisible'] },
  { label: 'Mente', conditions: ['Asustado', 'Encantado'] },
  { label: 'Movimiento', conditions: ['Agarrado', 'Derribado', 'Restringido'] },
  { label: 'Incapacitantes', conditions: ['Aturdido', 'Incapacitado', 'Inconsciente', 'Paralizado', 'Petrificado'] },
  { label: 'Otros', conditions: ['Concentración', 'Envenenado'] },
];
export const DISTANCES = ['1,5 m (CaC)', '9 m', '18+ m', 'Volando'];

export const resetTurnActions = (entry) => startMonsterTurn({
  ...entry,
  movedMeters: 0,
  lastMoveRoute: [],
  attacksUsed: 0,
  shieldActive: false,
  sneakUsed: false,
  actionUsed: false,
  bonusActionUsed: false,
  movementUsed: false,
  reactionUsed: false,
});

export const loadEncounter = (campaignId) => {
  try {
    const saved =
      localStorage.getItem(STORAGE_KEY(campaignId)) ||
      (campaignId === 'baldur' ? localStorage.getItem('dd5e-combat-v1') : null);
    return normalizeEncounter(JSON.parse(saved || 'null'));
  } catch {
    return null;
  }
};

export const normalizeEncounter = (raw) => {
    if (!raw || !Array.isArray(raw.entries)) return null;
    const entries = raw.entries
      .filter((entry) => {
        if (!entry || typeof entry.id !== 'string') return false;
        if (entry.kind === 'hero') return typeof entry.charId === 'string';
        return entry.kind === 'npc' && typeof entry.name === 'string';
      })
      .map((entry) =>
        entry.kind === 'npc'
          ? {
              ...entry,
              init: Number(entry.init) || 0,
              initBonus: Number(entry.initBonus) || 0,
              hp: Math.max(0, Number(entry.hp) || 0),
              maxHp: Math.max(1, Number(entry.maxHp) || 1),
              ac: entry.ac != null && entry.ac !== '' && Number.isFinite(Number(entry.ac)) ? Number(entry.ac) : 10,
              // Repair markers damaged by older clients. Their turn depends on the owner.
              ...(isLairAction(entry) ? {lair:true, ac:0, hp:1, maxHp:1, init:20, xp:0} : {}),
              xp: Math.max(0, Number(entry.xp) || 0),
              conditions: Array.isArray(entry.conditions) ? entry.conditions : [],
              reactionUsed: Boolean(entry.reactionUsed),
              atkName: typeof entry.atkName === 'string' ? entry.atkName : undefined,
              atkBonus: Number(entry.atkBonus) || 0,
              atkDmg: typeof entry.atkDmg === 'string' ? entry.atkDmg : undefined,
              effects: Array.isArray(entry.effects) ? entry.effects : [],
              actionUsed: Boolean(entry.actionUsed),
              bonusActionUsed: Boolean(entry.bonusActionUsed),
              movementUsed: Boolean(entry.movementUsed),
            }
          : {
              ...entry,
              init: Number(entry.init) || 0,
              conditions: Array.isArray(entry.conditions) ? entry.conditions : [],
              reactionUsed: Boolean(entry.reactionUsed),
              effects: Array.isArray(entry.effects) ? entry.effects : [],
              actionUsed: Boolean(entry.actionUsed),
              bonusActionUsed: Boolean(entry.bonusActionUsed),
              movementUsed: Boolean(entry.movementUsed),
            },
      );
    return {
      entries,
      ...(typeof raw.sceneRef?.bookId === 'string' && typeof raw.sceneRef?.sceneId === 'string'
        ? { sceneRef:raw.sceneRef } : {}),
      terrain: raw.terrain && Array.isArray(raw.terrain.walls) ? raw.terrain : undefined,
      encounterId: typeof raw.encounterId === 'string' ? raw.encounterId : undefined,
      participants: Array.isArray(raw.participants) ? raw.participants : undefined,
      granted: Array.isArray(raw.granted) ? raw.granted : undefined,
      activeId: typeof raw.activeId === 'string' ? raw.activeId : null,
      turnId: typeof raw.turnId === 'string' ? raw.turnId : '',
      receipts: Array.isArray(raw.receipts) ? raw.receipts : [],
      attackRecords: Array.isArray(raw.attackRecords) ? raw.attackRecords.filter(item =>
        item && ['id','title','impact','outcome'].every(key => typeof item[key] === 'string')) : [],
      privateDC: raw.privateDC || {},
      round: Number(raw.round) > 0 ? Number(raw.round) : 1,
      log: Array.isArray(raw.log) ? raw.log : [],
    };
};

// Los originales del DM se guardan por campaña, fuera del estado publicado.
export function restoreEncounter(campaignId, combat) {
  const key = STORAGE_KEY(campaignId);
  const sharingKey = 'dd5e-share-live-table-' + campaignId;
  const previous = localStorage.getItem(key);
  try {
    localStorage.setItem(key, JSON.stringify(combat?.encounter ?? EMPTY_ENCOUNTER));
    localStorage.setItem(sharingKey, String(Boolean(combat?.sharing)));
  } catch {
    if (previous === null) localStorage.removeItem(key);
    else localStorage.setItem(key, previous);
    throw new Error('No se pudo guardar el combate. Libera espacio y vuelve a intentarlo.');
  }
}

export const loadPlayerDisplay = (campaignId) => {
  try {
    const saved = JSON.parse(localStorage.getItem(`dd5e-dm-tools-${campaignId}`) || 'null');
    return { ...DEFAULT_PLAYER_DISPLAY, ...(saved?.playerDisplay || {}) };
  } catch {
    return DEFAULT_PLAYER_DISPLAY;
  }
};

export const loadCombatFavorites = (campaignId) => {
  try {
    const saved = JSON.parse(localStorage.getItem(`dd5e-combat-favorites-${campaignId}`) || '[]');
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

export const hpToneClass = (pct) => {
  if (pct >= 50) return 'bg-semantic-hp';
  if (pct >= 25) return 'bg-semantic-warning';
  return 'bg-semantic-danger';
};
