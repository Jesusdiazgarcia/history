import { describe, expect, it } from 'vitest';
import { appendRollHistory, normalizeRollHistory } from './rollHistory';

const roll = (id, total = 17) => ({
  id,
  player: 'Lyra',
  characterId: 'lyra',
  label: 'Percepción',
  total,
  detail: '14+3',
  createdAt: '2026-03-19T12:00:00.000Z',
});

describe('roll history', () => {
  it('keeps new rolls first and ignores duplicate event ids', () => {
    const history = appendRollHistory([roll('older')], roll('newer', 20));

    expect(appendRollHistory(history, roll('newer', 20))).toEqual(history);
    expect(history.map((entry) => entry.id)).toEqual(['newer', 'older']);
  });

  it('normalizes malformed entries and caps stored history', () => {
    const oversizedHistory = Array.from({ length: 85 }, (_, index) => roll(`roll-${index}`));

    expect(normalizeRollHistory([null, { label: 'invalid' }, ...oversizedHistory])).toHaveLength(80);
    expect(normalizeRollHistory(oversizedHistory)[0].id).toBe('roll-0');
    expect(appendRollHistory([], { player: 'Lyra', label: 'Percepción', total: 'nope' })).toEqual([]);
  });
});
