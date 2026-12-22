import { coinTotalPc, spendCoins } from './character.js';
import { currencies, splitRewards } from './encounterRewards.js';

export const COIN_VALUE_PC = { ppt: 1000, po: 100, pe: 50, pp: 10, pc: 1 };

export const COIN_OPTIONS = [
  { value: 'ppt', label: 'PPT' },
  { value: 'po', label: 'PO' },
  { value: 'pe', label: 'PE' },
  { value: 'pp', label: 'PP' },
  { value: 'pc', label: 'PC' },
];

const DENOMINATIONS = ['ppt', 'po', 'pe', 'pp', 'pc'];

export function formatCoinsBreakdown(coins = {}) {
  const parts = DENOMINATIONS
    .map((key) => [key, Number(coins?.[key] ?? 0)])
    .filter(([, count]) => Number.isSafeInteger(count) && count > 0)
    .map(([key, count]) => `${count} ${key.toUpperCase()}`);
  return parts.length ? parts.join(', ') : '0 PC';
}

export function formatPcValue(pc) {
  if (!Number.isSafeInteger(pc) || pc < 0) return 'Saldo inválido';
  return `${(pc / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} PO`;
}

export function previewCoinTransaction({ coins, amount, unit = 'po' }) {
  const currentPc = coinTotalPc(coins);
  if (currentPc === null) {
    return {
      valid: false,
      error: 'Revisa las cantidades de la bolsa: hay un valor negativo o decimal.',
      currentPc: null,
      costPc: null,
      nextCoins: null,
      nextPc: null,
      changeSummary: '',
      spentSummary: '',
    };
  }

  const normalizedUnit = String(unit || 'po').toLowerCase();
  if (!DENOMINATIONS.includes(normalizedUnit)) {
    return {
      valid: false,
      error: 'Elige una moneda válida (PPT, PO, PE, PP o PC).',
      currentPc,
      costPc: null,
      nextCoins: null,
      nextPc: null,
      changeSummary: '',
      spentSummary: '',
    };
  }

  const rawText = String(amount ?? '').trim();
  const parsedAmount = rawText === '' ? NaN : Number(rawText);
  if (!Number.isSafeInteger(parsedAmount) || parsedAmount <= 0) {
    return {
      valid: false,
      error: 'Introduce una cantidad entera mayor que cero.',
      currentPc,
      costPc: null,
      nextCoins: null,
      nextPc: null,
      changeSummary: '',
      spentSummary: '',
    };
  }

  const costPc = parsedAmount * COIN_VALUE_PC[normalizedUnit];
  if (!Number.isSafeInteger(costPc)) {
    return {
      valid: false,
      error: 'La cantidad es demasiado grande para calcularla con precisión.',
      currentPc,
      costPc: null,
      nextCoins: null,
      nextPc: null,
      changeSummary: '',
      spentSummary: '',
    };
  }

  const nextCoins = spendCoins(coins, parsedAmount, normalizedUnit);
  if (!nextCoins) {
    const missingPc = costPc - currentPc;
    return {
      valid: false,
      error: `Saldo insuficiente. Te faltan ${formatPcValue(Math.max(0, missingPc))} (${Math.max(0, missingPc)} PC).`,
      currentPc,
      costPc,
      nextCoins: null,
      nextPc: null,
      changeSummary: '',
      spentSummary: '',
    };
  }

  const nextPc = coinTotalPc(nextCoins);
  const spentParts = [];
  const changeParts = [];
  for (const key of DENOMINATIONS) {
    const before = Number(coins?.[key] ?? 0);
    const after = Number(nextCoins?.[key] ?? 0);
    const diff = after - before;
    if (diff < 0) spentParts.push(`${Math.abs(diff)} ${key.toUpperCase()}`);
    if (diff > 0) changeParts.push(`${diff} ${key.toUpperCase()}`);
  }

  return {
    valid: true,
    error: '',
    amount: parsedAmount,
    unit: normalizedUnit,
    currentPc,
    costPc,
    currentFormatted: formatCoinsBreakdown(coins),
    costFormatted: `${parsedAmount} ${normalizedUnit.toUpperCase()} (${formatPcValue(costPc)})`,
    nextCoins,
    nextPc,
    nextFormatted: formatCoinsBreakdown(nextCoins),
    spentSummary: spentParts.join(', '),
    changeSummary: changeParts.join(', '),
  };
}

export function previewLootSplit({ heroes = [], amounts = {} }) {
  const rows = splitRewards(heroes, amounts);
  const keys = ['xp', ...currencies];
  const remainders = {};
  let hasRemainder = false;
  for (const key of keys) {
    const total = Number(amounts?.[key] || 0);
    const validInt = Number.isSafeInteger(total) && total >= 0 && heroes.length > 0;
    const rem = validInt ? total % heroes.length : 0;
    remainders[key] = rem;
    if (rem > 0) hasRemainder = true;
  }
  return {
    rows,
    remainders,
    hasRemainder,
  };
}

export function validateInventoryDraft({ name, quantity, weight }) {
  const cleanName = String(name ?? '').trim();
  if (!cleanName) return { valid: false, error: 'Escribe el nombre del objeto.' };
  const parsedQty = Number(quantity ?? 1);
  if (!Number.isSafeInteger(parsedQty) || parsedQty < 1) {
    return { valid: false, error: 'La cantidad debe ser un número entero mayor o igual a 1.' };
  }
  const parsedWeight = Number(weight ?? 0);
  if (!Number.isFinite(parsedWeight) || parsedWeight < 0) {
    return { valid: false, error: 'El peso no puede ser negativo.' };
  }
  return { valid: true, name: cleanName, quantity: parsedQty, weight: parsedWeight, error: '' };
}
