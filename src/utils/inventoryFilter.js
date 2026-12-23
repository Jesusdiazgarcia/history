import { itemRarity, inferItemCategory } from './inventoryVisual';

export const normalizeText = (value) =>
  String(value ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function filterInventory(entries, { category = 'all', status = 'all', query = '' } = {}) {
  const needle = normalizeText(query);
  return entries.filter(({ item, category: entryCategory = inferItemCategory(item) }) => {
    if (category !== 'all' && entryCategory !== category) return false;
    if (status !== 'all' && !item[status]) return false;
    return !needle || [item.name, item.notes].some((text) => normalizeText(text).includes(needle));
  });
}

/** Equipado, sintonizado o Poco común o superior: pide confirmación antes de borrar. */
export const needsRemovalConfirm = (item) =>
  Boolean(item.equipped || item.attuned || itemRarity(item).rank >= 1);

export function removalMessage(item) {
  const states = [item.equipped && 'equipado', item.attuned && 'sintonizado'].filter(Boolean);
  const effects = [];
  if (item.equipped) {
    const armor = ['armor', 'shield'].includes(inferItemCategory(item));
    effects.push(armor ? 'se liberará la ranura y se recalculará la CA' : 'se liberará la ranura');
  }
  if (item.attuned) effects.push('quedará libre una sintonización');
  const what = states.length
    ? `es un objeto ${states.join(' y ')}`
    : `tiene rareza ${itemRarity(item).label.toLowerCase()}`;
  return `«${item.name}» ${what}. Si lo borras${effects.length ? `, ${effects.join(' y ')}` : ', lo perderás de tu inventario'}.`;
}
