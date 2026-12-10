import { describe, expect, it } from 'vitest';
import {
  countPlayerPollVotes,
  createLiveTableSnapshot,
  normalizePlayerPoll,
  recordPlayerVote,
} from './sessionBoard';

describe('createLiveTableSnapshot', () => {
  it('publishes the next turns without leaking enemy names', () => {
    const snapshot = createLiveTableSnapshot({
      entries: [
        { id: 'hero-1', kind: 'hero', charId: '1', init: 18 },
        { id: 'enemy-1', kind: 'npc', name: 'Asesino oculto', init: 12 },
      ],
      activeId: 'enemy-1',
      round: 2,
      nameOf: () => 'Aventurero',
    });

    expect(snapshot.activeName).toBe('Enemigo 1');
    expect(snapshot.turns[1].name).toBe('Aventurero');
    expect(JSON.stringify(snapshot)).not.toContain('Asesino oculto');
  });

  it('omits initiative when the DM hides it and rejects inactive encounters', () => {
    const hidden = createLiveTableSnapshot({
      entries: [{ id: 'hero-1', kind: 'hero', charId: '1', init: 18 }],
      activeId: 'hero-1',
      round: 1,
      nameOf: () => 'Aventurero',
      showInitiative: false,
    });

    expect(hidden.turns[0].initiative).toBeNull();
    expect(createLiveTableSnapshot({ entries: [], activeId: null })).toBeNull();
  });
});

describe('player polls', () => {
  const poll = {
    question: '¿Qué camino tomamos?',
    options: [{ id: 'north', label: 'Norte' }, { id: 'south', label: 'Sur' }],
    votes: {},
  };

  it('accepts and updates one vote per character while rejecting unknown choices', () => {
    const first = recordPlayerVote(poll, 'hero-1', 'north');
    const changed = recordPlayerVote(first, 'hero-1', 'south');
    const rejected = recordPlayerVote(changed, 'hero-2', 'unknown');

    expect(changed.votes['hero-1']).toBe('south');
    expect(rejected.votes['hero-2']).toBeUndefined();
    expect(countPlayerPollVotes(changed)).toEqual({ north: 0, south: 1 });
  });

  it('drops votes for options that no longer exist', () => {
    const normalized = normalizePlayerPoll({
      ...poll,
      votes: { 'hero-1': 'missing' },
    });

    expect(normalized.votes).toEqual({});
  });
});
