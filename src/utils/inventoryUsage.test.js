import { describe, expect, it } from 'vitest';
import { consumeInventoryItem, undoInventoryItemUse } from './inventoryUsage';

describe('quick inventory use', () => {
  it('spends a charge and restores its previous count on undo', () => {
    const inventory = [{ name: 'Varita', maxUses: 3, uses: 1 }];
    const result = consumeInventoryItem(inventory, 0);

    expect(result).toMatchObject({ status: 'used', remaining: 0 });
    expect(result.nextInventory[0].uses).toBe(0);
    expect(undoInventoryItemUse(result.nextInventory, result.undo)[0].uses).toBe(1);
    expect(consumeInventoryItem(result.nextInventory, 0).status).toBe('depleted');
  });

  it('consumes only marked consumables and can restore removed units', () => {
    const potion = { name: 'Poción', consumable: true, quantity: 1 };
    expect(consumeInventoryItem([{ name: 'Espada', quantity: 1 }], 0).status)
      .toBe('not-consumable');

    const result = consumeInventoryItem([potion], 0);
    expect(result.nextInventory).toEqual([]);
    expect(undoInventoryItemUse(result.nextInventory, result.undo)).toEqual([potion]);
  });

  it('reduces a stack by one and restores the original quantity', () => {
    const result = consumeInventoryItem([{ name: 'Poción', consumable: true, quantity: 2 }], 0);
    expect(result.nextInventory[0].quantity).toBe(1);
    expect(undoInventoryItemUse(result.nextInventory, result.undo)[0].quantity).toBe(2);
  });
});
