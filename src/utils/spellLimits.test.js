import { describe, expect, it } from 'vitest';
import { spellLimits } from './spellcasting';

describe('spellLimits', () => {
  it('usa las tablas de cada clase', () => {
    expect(spellLimits({ classLine: 'Mago 1' })).toEqual({ cantrips: 3, spells: 4 });
    expect(spellLimits({ classLine: 'Paladín 5' })).toEqual({ cantrips: 0, spells: 6 });
    expect(spellLimits({ classLine: 'Bárbaro 5' })).toEqual({ cantrips: 0, spells: 0 });
  });
});
