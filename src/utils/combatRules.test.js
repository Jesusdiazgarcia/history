import { describe, expect, it } from 'vitest';
import { resolveAttackRoll } from './combatRules';

describe('resolveAttackRoll', () => {
  it('hits when the attack total meets the target armor class', () => {
    expect(resolveAttackRoll(12, 4, 16)).toEqual({
      total: 16,
      hit: true,
      critical: false,
    });
  });

  it('misses on a natural one even when the total meets the armor class', () => {
    expect(resolveAttackRoll(1, 20, 10)).toEqual({
      total: 21,
      hit: false,
      critical: false,
    });
  });

  it('hits critically on a natural twenty regardless of armor class', () => {
    expect(resolveAttackRoll(20, 1, 30)).toEqual({
      total: 21,
      hit: true,
      critical: true,
    });
  });
});
