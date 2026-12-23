import { describe, expect, it } from 'vitest';
import { STARTING_ITEM_PARTS } from '../data/startingItems';
import { computeArmorAc, splitGroupedItems, toMetricCharacter } from './character';

const sheet = (item) => ({ measurementSystem: 'metric', stats: { des: 10 }, inventory: [item] });

describe('objetos agrupados del equipo inicial', () => {
  it('separa armadura y escudo, y el escudo suma a la CA', () => {
    const next = toMetricCharacter(sheet({ name: 'Cota de Malla + Escudo', weight: 29.5, equipped: true }));
    expect(next.inventory.map((item) => item.name)).toEqual(['Cota de Malla', 'Escudo']);
    expect(computeArmorAc(next)).toBe(18);
  });
  it('separa las armas y conserva las cantidades', () => {
    const next = splitGroupedItems(sheet({ name: 'Espada Larga + Jabalinas (x5)', weight: 5.9 }));
    expect(next.inventory.map(({ name, quantity }) => [name, quantity]))
      .toEqual([['Espada Larga', 1], ['Jabalina', 5]]);
    expect(splitGroupedItems(next)).toBe(next);
  });
  it('ningún objeto resultante sigue agrupado', () => {
    Object.values(STARTING_ITEM_PARTS).flat().forEach(({ name }) => expect(name).not.toMatch(/\+|\(x/));
  });
});
