import { RARITIES } from './inventoryVisual.js';
import { toMetricCharacter } from './character';
import { normalizePortraitFocus } from './portraitFocus';

const isNumber = (value) => typeof value === 'number' && Number.isFinite(value);

const ATTR_KEYS = ['fue', 'des', 'con', 'int', 'sab', 'car'];

/**
 * Valida los campos mínimos de una ficha y completa los opcionales.
 * Lanza un Error con un mensaje en español si falta algo necesario.
 */
export function normalizeCharacter(raw, index = 0) {
  const where = `Ficha ${index + 1}`;
  if (!raw || typeof raw !== 'object') throw new Error(`${where}: no es un objeto válido`);

  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  if (!id) throw new Error(`${where}: falta el campo "id"`);

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) throw new Error(`${where}: falta el campo "name" (nombre)`);

  if (!isNumber(raw.level) || raw.level < 1 || raw.level > 20) {
    throw new Error(`${where}: "level" debe ser un número entre 1 y 20`);
  }

  if (!raw.stats || typeof raw.stats !== 'object') {
    throw new Error(`${where}: faltan los atributos`);
  }
  ATTR_KEYS.forEach((key) => {
    if (!isNumber(raw.stats[key])) {
      throw new Error(`${where}: falta el atributo "${key}" o no es un número`);
    }
  });

  if (!raw.hp || !isNumber(raw.hp.current) || !isNumber(raw.hp.max) || raw.hp.max < 1) {
    throw new Error(`${where}: "hp" necesita "current" y "max" numéricos`);
  }

  if (!isNumber(raw.ac)) throw new Error(`${where}: falta "ac" (CA) numérica`);
  if (!isNumber(raw.speed)) throw new Error(`${where}: falta "speed" (velocidad) numérica`);

  return toMetricCharacter({
    ...raw,
    id,
    name,
    level: raw.level,
    classLine: typeof raw.classLine === 'string' ? raw.classLine : '',
    alignment: typeof raw.alignment === 'string' ? raw.alignment : '',
    stats: {
      fue: raw.stats.fue,
      des: raw.stats.des,
      con: raw.stats.con,
      int: raw.stats.int,
      sab: raw.stats.sab,
      car: raw.stats.car,
    },
    hp: {
      current: raw.hp.current,
      max: raw.hp.max,
      temp: isNumber(raw.hp.temp) ? raw.hp.temp : 0,
    },
    ac: raw.ac,
    speed: raw.speed,
    measurementSystem: raw.measurementSystem,
    hitDice:
      typeof raw.hitDice === 'string' && raw.hitDice.trim() ? raw.hitDice : `${raw.level}d8`,
    exp: isNumber(raw.exp) ? Math.max(0, raw.exp) : isNumber(raw.xp) ? Math.max(0, raw.xp) : 0,
    inspiration: Boolean(raw.inspiration),
    skills: raw.skills && typeof raw.skills === 'object' ? raw.skills : {},
    savesProf: raw.savesProf && typeof raw.savesProf === 'object' ? raw.savesProf : {},
    attacks: Array.isArray(raw.attacks)
      ? raw.attacks
          .filter((atk) => atk && typeof atk.name === 'string')
          .map((atk) => ({
            name: atk.name,
            ...Object.fromEntries(['heavy','ranged','finesse'].filter(key => typeof atk[key] === 'boolean').map(key => [key, atk[key]])),
            ...(ATTR_KEYS.includes(atk.ability) ? {ability:atk.ability} : {}),
            bonus: isNumber(atk.bonus) ? atk.bonus : 0,
            ...(atk.bonusSource === 'spell' ? { bonusSource: 'spell' } : {}),
            dmg: typeof atk.dmg === 'string' && atk.dmg ? atk.dmg : '1d6',
            type: typeof atk.type === 'string' ? atk.type : '—',
          }))
      : [],
    slots: raw.slots && typeof raw.slots === 'object' ? raw.slots : {},
    coins: {
      pc: Number(raw.coins?.pc) || 0,
      pp: Number(raw.coins?.pp) || 0,
      pe: Number(raw.coins?.pe) || 0,
      po: Number(raw.coins?.po) || 0,
      ppt: Number(raw.coins?.ppt) || 0,
    },
    inventory: Array.isArray(raw.inventory)
      ? raw.inventory
          .filter((item) => item && typeof item.name === 'string')
          .map((item) => {
            const nameLower = item.name.toLowerCase();
            const autoEquipped = typeof item.equipped === 'boolean'
              ? item.equipped : /equipada|equipado|equipar/.test(nameLower);
            const charged = Number.isSafeInteger(item.maxUses) && item.maxUses > 0;
            return {
              name: item.name,
              weight: isNumber(item.weight) ? item.weight : 0,
              ...(Number.isSafeInteger(item.quantity) && item.quantity >= 0 ? {quantity:item.quantity} : {}),
              ...(charged ? {maxUses:item.maxUses, uses:Number.isSafeInteger(item.uses)
                ? Math.max(0, Math.min(item.maxUses, item.uses)) : item.maxUses} : {}),
              ...(typeof item.category === 'string' ? {category:item.category} : {}),
              ...(typeof item.slot === 'string' ? {slot:item.slot} : {}),
              ...(typeof item.consumable === 'boolean' ? {consumable:item.consumable} : {}),
              ...(typeof item.attuned === 'boolean' ? {attuned:item.attuned} : {}),
              ...(autoEquipped || item.equipped === false ? { equipped: autoEquipped } : {}),
              ...(RARITIES[item.rarity] ? { rarity: item.rarity } : {}),
              ...(typeof item.effect === 'string' && item.effect ? { effect: item.effect.slice(0, 160) } : {}),
              ...(typeof item.notes === 'string' && item.notes ? { notes: item.notes.slice(0, 240) } : {}),
            };
          })
      : [],
    traits: Array.isArray(raw.traits)
      ? raw.traits.filter((trait) => trait && typeof trait.name === 'string')
      : [],
    portrait: typeof raw.portrait === 'string' ? raw.portrait : null,
    portraitFocus: normalizePortraitFocus(raw.portraitFocus),
    icon: typeof raw.icon === 'string' ? raw.icon : 'shield_person',
    notes: typeof raw.notes === 'string' ? raw.notes : '',
    backstory: typeof raw.backstory === 'string' ? raw.backstory : '',
    sex: typeof raw.sex === 'string' ? raw.sex.trim().slice(0,48) : '',
    goals: Array.isArray(raw.goals)
      ? raw.goals
          .filter((goal) => goal && typeof goal.text === 'string')
          .map((goal, index) => ({
            id: typeof goal.id === 'string' ? goal.id : `goal-${index + 1}`,
            text: goal.text.trim(),
            completed: Boolean(goal.completed),
          }))
          .filter((goal) => goal.text)
      : [],
    concentration: typeof raw.concentration === 'string' ? raw.concentration : null,
  });
}

export const encodeCharacterCode = (char) => {
  const json = JSON.stringify(char);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  return btoa(bin);
};

export const decodeCharacterCode = (code) => {
  const bin = atob(String(code || '').trim());
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  const json = new TextDecoder().decode(bytes);
  return normalizeCharacter(JSON.parse(json));
};
