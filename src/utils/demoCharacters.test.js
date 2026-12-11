import { describe, expect, it } from 'vitest';
import { removeDemoCharacters } from './demoCharacters';

describe('removeDemoCharacters', () => {
  it('removes seeded demo characters while preserving user-created characters', () => {
    const demos = [{ id: 'kaelen' }, { id: 'lyra' }];
    const characters = [
      { id: 'kaelen', name: 'Kaelen Voss' },
      { id: 'player-1', name: 'Mara' },
      { id: 'lyra', name: 'Lyra Sombraviento' },
    ];

    expect(removeDemoCharacters(characters, demos)).toEqual([
      { id: 'player-1', name: 'Mara' },
    ]);
  });

  it('does not remove characters with a different id, even if names match', () => {
    expect(
      removeDemoCharacters(
        [{ id: 'player-1', name: 'Kaelen Voss' }],
        [{ id: 'kaelen', name: 'Kaelen Voss' }],
      ),
    ).toEqual([{ id: 'player-1', name: 'Kaelen Voss' }]);
  });

  it('accepts demo ids without importing the full demo character definitions', () => {
    expect(
      removeDemoCharacters([{ id: 'kaelen' }, { id: 'player-1' }], ['kaelen']),
    ).toEqual([{ id: 'player-1' }]);
  });
});
