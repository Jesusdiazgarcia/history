import { describe, expect, it } from 'vitest';
import { createRehearsalEntries, nextRehearsalTurn } from './rehearsal';

describe('isolated rehearsal helpers', () => {
  it('creates a temporary initiative order from a party and encounter draft', () => {
    const entries = createRehearsalEntries(
      [{ id: 'hero-1', name: 'Iria', stats: { des: 14 }, hp: { current: 8, max: 10 } }],
      [{ id: 'enemy-1', name: 'Goblin', bonus: 2, hp: 7 }],
      (() => {
        const values = [0.9, 0.5];
        return () => values.shift() ?? 0;
      })(),
    );

    expect(entries).toEqual([
      expect.objectContaining({ id: 'hero-hero-1', initiative: 21, hp: 8, maxHp: 10 }),
      expect.objectContaining({ id: 'enemy-enemy-1', initiative: 13, hp: 7, maxHp: 7 }),
    ]);
  });

  it('advances temporary turns and increases the round only when wrapping', () => {
    expect(nextRehearsalTurn(1, -1, 2)).toEqual({ round: 1, activeIndex: 0 });
    expect(nextRehearsalTurn(1, 0, 2)).toEqual({ round: 1, activeIndex: 1 });
    expect(nextRehearsalTurn(1, 1, 2)).toEqual({ round: 2, activeIndex: 0 });
    expect(nextRehearsalTurn(1, -1, 0)).toEqual({ round: 1, activeIndex: -1 });
  });
});
