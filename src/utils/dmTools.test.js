import { describe, expect, it } from 'vitest';
import { decrementActorEffects } from './dmTools';

describe('decrementActorEffects', () => {
  it('decrements only the ending actor and reports effects that expire', () => {
    const entries = [
      { id: 'hero-1', name: 'Alda', effects: [{ name: 'Bendición', remainingTurns: 1 }] },
      { id: 'npc-1', name: 'Goblin', effects: [{ name: 'Lento', remainingTurns: 2 }] },
    ];

    const result = decrementActorEffects(entries, 'hero-1');

    expect(result.entries[0].effects).toEqual([]);
    expect(result.entries[1].effects[0].remainingTurns).toBe(2);
    expect(result.expired).toEqual(['Bendición en Alda']);
    expect(entries[0].effects[0].remainingTurns).toBe(1);
  });

  it('does not change entries without effects or a matching actor', () => {
    const entries = [{ id: 'hero-1' }, { id: 'npc-1', effects: [{ name: 'Marca', remainingTurns: 3 }] }];

    expect(decrementActorEffects(entries, 'hero-1').entries).toEqual(entries);
    expect(decrementActorEffects(entries, 'missing').expired).toEqual([]);
  });
});
