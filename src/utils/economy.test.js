import { describe, expect, it } from 'vitest';
import { previewCoinTransaction, previewLootSplit, validateInventoryDraft } from './economy';
import { coinTotalPc } from './character';

describe('economy helpers', () => {
  it('computes exact change across denominations when breaking a larger coin', () => {
    const coins = { ppt: 0, po: 1, pe: 1, pp: 0, pc: 0 };
    const preview = previewCoinTransaction({ coins, amount: 6, unit: 'pp' });

    expect(preview.valid).toBe(true);
    expect(preview.currentPc).toBe(150);
    expect(preview.costPc).toBe(60);
    expect(preview.nextPc).toBe(90);
    expect(preview.nextCoins).toEqual({ ppt: 0, po: 0, pe: 1, pp: 4, pc: 0 });
    expect(preview.changeSummary).toBe('4 PP');
    expect(preview.spentSummary).toBe('1 PO');
    expect(coinTotalPc(preview.nextCoins)).toBe(preview.currentPc - preview.costPc);
  });

  it('supports spending platinum and electrum directly', () => {
    const coins = { ppt: 1, po: 0, pe: 1, pp: 0, pc: 0 };
    const spendPt = previewCoinTransaction({ coins, amount: 1, unit: 'ppt' });
    expect(spendPt.valid).toBe(true);
    expect(spendPt.nextCoins).toEqual({ ppt: 0, po: 0, pe: 1, pp: 0, pc: 0 });

    const spendPe = previewCoinTransaction({ coins, amount: 1, unit: 'pe' });
    expect(spendPe.valid).toBe(true);
    expect(spendPe.nextCoins).toEqual({ ppt: 1, po: 0, pe: 0, pp: 0, pc: 0 });
  });

  it('rejects invalid amounts, corrupted pouches, and insufficient balances with clear reasons', () => {
    const coins = { ppt: 0, po: 2, pe: 0, pp: 0, pc: 0 };
    expect(previewCoinTransaction({ coins, amount: 0, unit: 'po' }).valid).toBe(false);
    expect(previewCoinTransaction({ coins, amount: -5, unit: 'po' }).valid).toBe(false);
    expect(previewCoinTransaction({ coins, amount: 1.5, unit: 'po' }).valid).toBe(false);
    expect(previewCoinTransaction({ coins: { po: -1 }, amount: 1, unit: 'po' }).valid).toBe(false);

    const insufficient = previewCoinTransaction({ coins, amount: 5, unit: 'po' });
    expect(insufficient.valid).toBe(false);
    expect(insufficient.error).toMatch(/Saldo insuficiente/i);
    expect(insufficient.error).toContain('3 PO');
  });

  it('exposes exact loot split remainders without losing a single coin or XP', () => {
    const heroes = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const split = previewLootSplit({ heroes, amounts: { xp: 100, po: 14, pp: 5, pc: 0 } });
    expect(split.hasRemainder).toBe(true);
    expect(split.remainders).toEqual({ xp: 1, po: 2, pp: 2, pc: 0 });
    expect(split.rows.reduce((sum, row) => sum + row.po, 0)).toBe(14);
    expect(split.rows.reduce((sum, row) => sum + row.xp, 0)).toBe(100);
  });

  it('validates inventory drafts for empty name, invalid quantity, and negative weight', () => {
    expect(validateInventoryDraft({ name: '   ', quantity: 1, weight: 1 }).valid).toBe(false);
    expect(validateInventoryDraft({ name: 'Poción', quantity: 1.5, weight: 0.5 }).valid).toBe(false);
    expect(validateInventoryDraft({ name: 'Poción', quantity: 0, weight: 0.5 }).valid).toBe(false);
    expect(validateInventoryDraft({ name: 'Poción', quantity: 1, weight: -2 }).valid).toBe(false);
    expect(validateInventoryDraft({ name: 'Poción', quantity: 2, weight: 0.5 })).toMatchObject({
      valid: true,
      name: 'Poción',
      quantity: 2,
      weight: 0.5,
    });
  });
});
