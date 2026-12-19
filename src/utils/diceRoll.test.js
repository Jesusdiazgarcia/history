import { describe, expect, it } from 'vitest';
import { parsePhysicalDiceResults } from './diceRoll';

describe('parsePhysicalDiceResults', () => {
  it.each(['0x14', '0b10100', '0o24', '2e1', '1.0', '+12', '-2', '', '20,'])(
    'rechaza una cara que no sea un entero decimal escrito con dígitos (%s)',
    input => expect(parsePhysicalDiceResults(input, [20])).toBeNull(),
  );

  it('conserva el orden con separadores válidos y rechaza caras vacías', () => {
    expect(parsePhysicalDiceResults('  20, 1 ; 4  03 ', [20, 4, 6, 8])).toEqual([20, 1, 4, 3]);
    expect(parsePhysicalDiceResults('1,,20', [20, 20])).toBeNull();
    expect(parsePhysicalDiceResults('1, ; 20', [20, 20])).toBeNull();
  });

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
