export const RARITIES = {
  comun: { id: 'comun', label: 'Común', color: 'var(--rarity-comun)', icon: 'circle', rank: 0 },
  pocoComun: { id: 'pocoComun', label: 'Poco común', color: 'var(--rarity-pocoComun)', icon: 'auto_awesome', rank: 1 },
  raro: { id: 'raro', label: 'Raro', color: 'var(--rarity-raro)', icon: 'diamond', rank: 2 },
  muyRaro: { id: 'muyRaro', label: 'Muy raro', color: 'var(--rarity-muyRaro)', icon: 'stars', rank: 3 },
  legendario: { id: 'legendario', label: 'Legendario', color: 'var(--rarity-legendario)', icon: 'workspace_premium', rank: 4 },
  artefacto: { id: 'artefacto', label: 'Artefacto', color: 'var(--rarity-artefacto)', icon: 'local_fire_department', rank: 5 },
};

export const EQUIPMENT_SLOTS = [
  { id: 'main', label: 'Mano principal', icon: 'swords' },
  { id: 'off', label: 'Mano secundaria', icon: 'shield' },
  { id: 'head', label: 'Cabeza', icon: 'sports_motorsports' },
  { id: 'body', label: 'Cuerpo', icon: 'checkroom' },
  { id: 'hands', label: 'Manos', icon: 'back_hand' },
  { id: 'feet', label: 'Pies', icon: 'directions_walk' },
  { id: 'accessory', label: 'Accesorio', icon: 'diamond' },
];

export const ITEM_CATEGORIES = [
  { id: 'weapon', label: 'Arma', defaultSlot: 'main' },
  { id: 'armor', label: 'Armadura', defaultSlot: 'body' },
  { id: 'shield', label: 'Escudo', defaultSlot: 'off' },
  { id: 'wearable', label: 'Accesorio / Vestimenta', defaultSlot: 'accessory' },
  { id: 'magic', label: 'Objeto mágico', defaultSlot: 'accessory' },
  { id: 'consumable', label: 'Consumible', defaultSlot: 'consumable' },
  { id: 'gear', label: 'Equipo / Herramienta', defaultSlot: 'misc' },
  { id: 'treasure', label: 'Tesoro / Botín', defaultSlot: 'misc' },
];

const CATEGORY_MAP = Object.fromEntries(ITEM_CATEGORIES.map((entry) => [entry.id, entry]));

export const SLOT_OPTIONS = [
  { value: '', label: 'Ranura automática' },
  ...EQUIPMENT_SLOTS.map((slot) => ({ value: slot.id, label: slot.label })),
  { value: 'consumable', label: 'Consumible (sin ranura)' },
  { value: 'misc', label: 'Ninguna (objeto suelto)' },
];

export const RARITY_OPTIONS = Object.values(RARITIES).map((rarity) => ({
  value: rarity.id,
  label: rarity.label,
  color: rarity.color,
}));

export const CATEGORY_OPTIONS = [
  { value: '', label: 'Categoría automática' },
  ...ITEM_CATEGORIES.map((cat) => ({ value: cat.id, label: cat.label })),
];

const SLOT_PATTERNS = [
  ['off', /escudo|broquel|rodela/i],
  ['head', /casco|yelmo|capucha|corona|diadema|tiara|sombrero|m[áa]scara|antifaz|gafas|velo|turbante/i],
  ['hands', /guantes|manoplas|guantaletes|guanteletes|brazales/i],
  ['feet', /botas|sandalias|calzado|grebas|zapatos/i],
  ['body', /armadura|cota(?: de)?|coraza|placas|robe|t[úu]nica|toga|vestiduras|cuero|peto|malla|escamas|abrigo|manto|camisa de malla|semiplacas|media armadura|pieles|acolchada|anillas|anillada|l[áa]minas/i],
  ['main', /espada|gran espada|daga|hacha|gran hacha|hoja|maza|martillo|lanza|arco|ballesta|bast[óo]n|vara|varita|cetro|orbe|estoque|cimitarra|alabarda|mangual|tridente|l[áa]tigo|garrote|pica|guja|jabalina|dardo|honda|pu[ñn]al|desarmado/i],
  ['accessory', /capa|anillo|amuleto|collar|gargantilla|broche|sello|insignia|colmillo|reliquia|t[óo]tem|cinto|cintur[óo]n|pendiente|medall[óo]n|brazalete|foco/i],
].map(([slot, pattern]) => [slot, new RegExp('^(?:' + pattern.source + ')(?!\\p{L})', 'iu')]);

const CONSUMABLE_RE = /poci[oó]n|ant[ií]doto|elixir|venda|raciones|kit de|consumible|tomo|pergamino/i;
const TREASURE_RE = /gema|joya|diamante|rub[íi]|zafiro|esmeralda|perla|lingote|c[áa]liz|corona de oro|estatuilla/i;

export function classifyItem(item) {
  const explicit = item?.slot;
  if ([...EQUIPMENT_SLOTS.map((slot) => slot.id), 'consumable', 'misc'].includes(explicit)) {
    return explicit;
  }
  if (item?.category && CATEGORY_MAP[item.category]) {
    if (item.category === 'consumable') return 'consumable';
    if (item.category === 'weapon') return 'main';
    if (item.category === 'armor') return 'body';
    if (item.category === 'shield') return 'off';
    if (item.category === 'treasure' || item.category === 'gear') return 'misc';
  }
  const name = String(item?.name || '').trim();
  if (item?.consumable || CONSUMABLE_RE.test(name)) return 'consumable';
  for (const [slot, pattern] of SLOT_PATTERNS) {
    if (pattern.test(name)) return slot;
  }
  return 'misc';
}

export function inferItemCategory(item) {
  if (item?.category && CATEGORY_MAP[item.category]) return item.category;
  const name = String(item?.name || '').trim();
  if (item?.consumable || CONSUMABLE_RE.test(name)) return 'consumable';
  if (TREASURE_RE.test(name)) return 'treasure';
  const slot = classifyItem(item);
  if (slot === 'main') return 'weapon';
  if (slot === 'off') return 'shield';
  if (slot === 'body') return 'armor';
  if (['head', 'hands', 'feet', 'accessory'].includes(slot)) {
    return itemRarity(item).rank >= 1 ? 'magic' : 'wearable';
  }
  return itemRarity(item).rank >= 1 ? 'magic' : 'gear';
}

export function getCategoryMeta(id) {
  return CATEGORY_MAP[id] || CATEGORY_MAP.gear;
}

export function canEquipItem(item) {
  const slot = classifyItem(item);
  if (slot === 'consumable') return false;
  const category = inferItemCategory(item);
  if (category === 'consumable' && !EQUIPMENT_SLOTS.some((entry) => entry.id === item?.slot)) return false;
  return true;
}

export function equipmentChange(inventory, index) {
  const item = inventory[index];
  if (!item) return null;
  const slot = classifyItem(item);
  const exclusive = !item.equipped && ['head', 'off', 'body', 'hands', 'feet'].includes(slot);
  const replaced = [];
  const next = inventory.map((other, i) => {
    if (index === i) return { ...item, equipped: !item.equipped };
    if (!exclusive || !other.equipped || classifyItem(other) !== slot) return other;
    replaced.push(other.name);
    return { ...other, equipped: false };
  });
  return { next, replaced };
}

export function getRarity(id) {
  return RARITIES[id] || RARITIES.comun;
}

export function itemRarity(item) {
  if (item?.rarity && RARITIES[item.rarity]) return getRarity(item.rarity);
  if (item?.rarity && typeof item.rarity === 'string') {
    const key = Object.keys(RARITIES).find(
      (id) => RARITIES[id].label.toLowerCase() === item.rarity.toLowerCase(),
    );
    if (key) return getRarity(key);
  }
  const name = String(item?.name || '');
  if (/\bartefacto\b/i.test(name)) return RARITIES.artefacto;
  if (/\blegendari[oa]\b/i.test(name)) return RARITIES.legendario;
  if (/\bmuy rar[oa]\b|\+3\b/i.test(name)) return RARITIES.muyRaro;
  if (/\brar[oa]\b|\+2\b/i.test(name)) return RARITIES.raro;
  if (/\bpoco com[uú]n\b|\+1\b/i.test(name)) {
    return RARITIES.pocoComun;
  }
  return RARITIES.comun;
}

export function itemVisual(item) {
  const slot = classifyItem(item);
  const rarity = itemRarity(item);
  return { slot, rarity };
}

export function equipmentBySlot(inventory = []) {
  const slots = Object.fromEntries(EQUIPMENT_SLOTS.map((slot) => [slot.id, []]));
  (Array.isArray(inventory) ? inventory : []).forEach((item, index) => {
    if (!item || !item.equipped) return;
    const { slot, rarity } = itemVisual(item);
    if (!slots[slot]) return;
    slots[slot].push({ item, index, rarity });
  });
  return slots;
}
