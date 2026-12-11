import { describe, expect, it } from 'vitest';
import { parsePhysicalDiceResults } from './diceRoll';

describe('parsePhysicalDiceResults', () => {
  it('accepts one face for each requested die', () => {
    expect(parsePhysicalDiceResults('18, 7', [20, 8])).toEqual([18, 7]);
  });

  it('rejects missing, extra, and out-of-range faces', () => {
    expect(parsePhysicalDiceResults('18', [20, 8])).toBeNull();
    expect(parsePhysicalDiceResults('18, 7, 2', [20, 8])).toBeNull();
    expect(parsePhysicalDiceResults('18, 9', [20, 8])).toBeNull();
    expect(parsePhysicalDiceResults('0', [20])).toBeNull();
  });
});
