import { describe, expect, it } from 'vitest';
import {
  ITEM_CATEGORIES,
  canEquipItem,
  classifyItem,
  inferItemCategory,
  itemVisual,
} from './inventoryVisual';

describe('inventoryVisual', () => {
  it('clasifica armas, vestimentas y focos comunes en español', () => {
    expect(classifyItem({ name: 'Gran hacha' })).toBe('main');
    expect(classifyItem({ name: 'Gran espada +1' })).toBe('main');
    expect(classifyItem({ name: 'Vara de mando' })).toBe('main');
    expect(classifyItem({ name: 'Cetro solar' })).toBe('main');
    expect(classifyItem({ name: 'Orbe arcano' })).toBe('main');
    expect(classifyItem({ name: 'Collar del alba' })).toBe('accessory');
    expect(classifyItem({ name: 'Broche protector' })).toBe('accessory');
    expect(classifyItem({ name: 'Tiara élfica' })).toBe('head');
    expect(classifyItem({ name: 'Manto de viaje' })).toBe('body');
  });

  it('respeta categoría, ranura y rareza explícitas y bloquea equipar consumibles', () => {
    expect(ITEM_CATEGORIES.length).toBeGreaterThanOrEqual(8);
    expect(classifyItem({ name: 'Garra de sombra', category: 'weapon' })).toBe('main');
    expect(classifyItem({ name: 'Daga curva', slot: 'off' })).toBe('off');
    expect(inferItemCategory({ name: 'Poción de curación' })).toBe('consumable');
    expect(canEquipItem({ name: 'Raciones' })).toBe(false);
    expect(canEquipItem({ name: 'Poción de curación', category: 'consumable' })).toBe(false);
    expect(canEquipItem({ name: 'Gran espada +2' })).toBe(true);
    expect(itemVisual({ name: 'Amuleto raro', rarity: 'muyRaro' }).rarity.id).toBe('muyRaro');
  });
});
