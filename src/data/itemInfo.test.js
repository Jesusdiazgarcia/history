import { describe, expect, it } from 'vitest';
import { describeItem } from './itemInfo';
import { EQUIPMENT_CATALOG } from './equipmentCatalog';
import { STARTING_ITEM_PARTS } from './startingItems';

describe('describeItem', () => {
  it('cubre el catálogo y el equipo inicial', () => {
    [...EQUIPMENT_CATALOG, ...Object.values(STARTING_ITEM_PARTS).flat()].forEach((item) => {
      const info = describeItem(item);
      expect(info.description, item.name).not.toMatch(/^(Un arma|Una protección|Se gasta|Equipo \/)/);
      expect(info.effect).toBeTruthy();
    });
  });
  it('suma el bono mágico y respeta lo escrito por el usuario', () => {
    expect(describeItem({ name: 'Espada Larga +1' }).effect).toContain('+1 mágico');
    expect(describeItem({ name: 'Anillo', effect: '+1 a salvaciones' }).effect).toBe('+1 a salvaciones');
  });
});
