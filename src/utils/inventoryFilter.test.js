import { describe, expect, it } from 'vitest';
import { EQUIPMENT_CATALOG } from '../data/equipmentCatalog';
import { filterInventory, needsRemovalConfirm } from './inventoryFilter';
import { validateInventoryDraft } from './economy';
import { classifyItem, CATEGORY_OPTIONS, RARITY_OPTIONS } from './inventoryVisual';
import { armorRuleEffects } from './character';

const entries = [
  { item: { name: 'Poción de curación', notes: 'Regalo del clérigo' } },
  { item: { name: 'Espada larga', equipped: true } },
  { item: { name: 'Daga', category: 'weapon', attuned: true } },
];
const names = (filters) => filterInventory(entries, filters).map((entry) => entry.item.name);

describe('filterInventory', () => {
  it('busca sin tildes ni mayúsculas en nombre y notas', () => {
    expect(names({ query: 'POCION' })).toEqual(['Poción de curación']);
    expect(names({ query: 'clerigo' })).toEqual(['Poción de curación']);
  });
  it('combina categoría, estado y texto', () => {
    expect(names({ category: 'weapon', status: 'equipped', query: 'espada' })).toEqual(['Espada larga']);
    expect(names({ category: 'weapon', status: 'attuned', query: 'espada' })).toEqual([]);
  });
});

describe('needsRemovalConfirm', () => {
  it('solo protege equipados, sintonizados o mágicos', () => {
    expect(needsRemovalConfirm({ name: 'Cuerda' })).toBe(false);
    expect(needsRemovalConfirm({ name: 'Anillo', rarity: 'pocoComun' })).toBe(true);
    expect(needsRemovalConfirm({ name: 'Daga', equipped: true })).toBe(true);
    expect(needsRemovalConfirm({ name: 'Daga', attuned: true })).toBe(true);
  });
});

describe('EQUIPMENT_CATALOG', () => {
  it('mantiene disponibles todos los niveles de rareza en los selectores', () => {
    expect(RARITY_OPTIONS.map((option) => option.value)).toEqual([
      'comun', 'pocoComun', 'raro', 'muyRaro', 'legendario', 'artefacto',
    ]);
  });
  it.each(EQUIPMENT_CATALOG)('$name es un borrador válido', (entry) => {
    expect(validateInventoryDraft({ ...entry, quantity: 1 }).valid).toBe(true);
    expect(CATEGORY_OPTIONS.map((o) => o.value)).toContain(entry.category);
    expect(RARITY_OPTIONS.map((o) => o.value)).toContain(entry.rarity);
    expect(classifyItem({ name: entry.name })).toBeTruthy();
    expect(entry.notes.length).toBeLessThanOrEqual(240);
  });
  it('las armaduras pesadas activan las reglas de CA existentes', () => {
    const plate = EQUIPMENT_CATALOG.find((entry) => entry.name === 'Armadura de placas');
    expect(armorRuleEffects({ inventory: [{ ...plate, equipped: true }] }).stealthDisadvantage).toBe(true);
  });
});
