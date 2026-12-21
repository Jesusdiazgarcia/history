export const RARITIES = {
  comun: { id: 'comun', label: 'Común', color: '#94a3b8', icon: 'circle', rank: 0 },
  pocoComun: { id: 'pocoComun', label: 'Poco común', color: '#22c55e', icon: 'auto_awesome', rank: 1 },
  raro: { id: 'raro', label: 'Raro', color: '#60a5fa', icon: 'diamond', rank: 2 },
  muyRaro: { id: 'muyRaro', label: 'Muy raro', color: '#c084fc', icon: 'stars', rank: 3 },
  legendario: { id: 'legendario', label: 'Legendario', color: '#fbbf24', icon: 'workspace_premium', rank: 4 },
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

const SLOT_PATTERNS = [
  ['off', /escudo|broquel|rodela/i],
  ['head', /casco|yelmo|capucha|corona|diadema|sombrero|máscara/i],
  ['hands', /guantes|manoplas|guantaletes|guanteletes/i],
  ['feet', /botas|sandalias|calzado|grebas|zapatos/i],
  ['body', /armadura|cota|coraza|placas|robe|túnica|vestiduras|cuero|peto|malla|escamas|abrigo|camisa de malla|semiplacas|media armadura|pieles|acolchada|anillas|anillada|l[áa]minas/i],
  ['main', /espada|daga|hacha|maza|martillo|lanza|arco|ballesta|bastón|estoque|cimitarra|alabarda|jabalina|dardo|honda|puñal|desarmado/i],
  ['accessory', /capa|anillo|amuleto|colmillo|reliquia|tótem|cinto|cinturón|pendiente|medallón|brazalete|foco/i],
].map(([slot, pattern]) => [slot, new RegExp('^(?:' + pattern.source + ')(?!\\p{L})', 'iu')]);

const CONSUMABLE_RE = /poci[oó]n|ant[ií]doto|elixir|venda|raciones|kit de|consumible|tomo|pergamino/i;

export function classifyItem(item) {
  const explicit = item?.slot;
  if ([...EQUIPMENT_SLOTS.map((slot) => slot.id), 'consumable', 'misc'].includes(explicit)) {
    return explicit;
  }
  const name = String(item?.name || '').trim();
  if (item?.consumable || CONSUMABLE_RE.test(name)) return 'consumable';
  for (const [slot, pattern] of SLOT_PATTERNS) {
    if (pattern.test(name)) return slot;
  }
  return 'misc';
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
