export function consumeInventoryItem(inventory, index) {
  const items = Array.isArray(inventory) ? inventory : [];
  const item = items[index];
  if (!item) return { status: 'missing' };

  if (Number(item.maxUses) > 0) {
    const maxUses = Math.max(1, Number(item.maxUses));
    const previousUses = Number.isFinite(Number(item.uses)) ? Number(item.uses) : maxUses;
    if (previousUses <= 0) return { status: 'depleted', name: item.name };
    return {
      status: 'used',
      name: item.name,
      remaining: previousUses - 1,
      nextInventory: items.map((entry, itemIndex) => itemIndex === index
        ? { ...entry, uses: previousUses - 1 }
        : entry),
      undo: { kind: 'charges', index, name: item.name, previousUses },
    };
  }

  if (!item.consumable) return { status: 'not-consumable', name: item.name };

  const previousQuantity = Math.max(1, Math.floor(Number(item.quantity) || 1));
  const nextInventory = [...items];
  if (previousQuantity > 1) {
    nextInventory[index] = { ...item, quantity: previousQuantity - 1 };
    return {
      status: 'used',
      name: item.name,
      remaining: previousQuantity - 1,
      nextInventory,
      undo: { kind: 'quantity', index, name: item.name, previousQuantity },
    };
  }

  nextInventory.splice(index, 1);
  return {
    status: 'used',
    name: item.name,
    remaining: 0,
    nextInventory,
    undo: { kind: 'removed', index, item },
  };
}

export function undoInventoryItemUse(inventory, undo) {
  const items = Array.isArray(inventory) ? [...inventory] : [];
  if (!undo) return items;

  if (undo.kind === 'removed') {
    items.splice(Math.min(undo.index, items.length), 0, undo.item);
    return items;
  }

  const item = items[undo.index];
  if (!item || item.name !== undo.name) return items;
  if (undo.kind === 'charges') {
    items[undo.index] = { ...item, uses: undo.previousUses };
  } else if (undo.kind === 'quantity') {
    items[undo.index] = { ...item, quantity: undo.previousQuantity };
  }
  return items;
}
