import { describe, expect, it } from 'vitest';
import { SRD_MONSTERS } from './dndData';
import { getMonsterArtwork } from './monsterArtwork';

describe('getMonsterArtwork', () => {
  it.each(SRD_MONSTERS)('provides art for the SRD creature %s', ({ name }) => {
    expect(getMonsterArtwork(name)).not.toBeNull();
  });

  it('uses the same artwork for numbered encounter copies', () => {
    expect(getMonsterArtwork('Goblin #2')).toEqual(getMonsterArtwork('Goblin'));
  });

  it('does not assign SRD art to custom creatures', () => {
    expect(getMonsterArtwork('Bestia del pantano')).toBeNull();
  });
});
