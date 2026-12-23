import { describe, expect, it } from 'vitest';
import { itemRarity, RARITIES, RARITY_OPTIONS } from './inventoryVisual';

describe('rarezas', () => {
  it('ofrece las seis, cada una con su color', () => {
    expect(RARITY_OPTIONS).toHaveLength(6);
    expect(new Set(Object.values(RARITIES).map((r) => r.color)).size).toBe(6);
  });
  it('todo objeto tiene rareza y reconoce los artefactos', () => {
    expect(itemRarity({ name: 'Cuerda' }).id).toBe('comun');
    expect(itemRarity({ name: 'Orbe', rarity: 'artefacto' }).rank).toBe(5);
  });
});
