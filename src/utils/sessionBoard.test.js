import { describe, expect, it } from 'vitest';
import {
  countPlayerPollVotes,
  createLiveTableSnapshot,
  normalizePlayerPoll,
  recordPlayerVote,
  revealPendingClue,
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

  it('shares hero effects only when enabled and never publishes enemy effects', () => {
    const snapshot = createLiveTableSnapshot({
      entries: [
        {
          id: 'hero-1',
          kind: 'hero',
          charId: '1',
          init: 18,
          effects: [{ id: 'effect-1', name: 'Bendición', remainingTurns: 2 }],
        },
        {
          id: 'enemy-1',
          kind: 'npc',
          name: 'Enemigo secreto',
          init: 12,
          effects: [{ id: 'effect-2', name: 'Debilidad oculta', remainingTurns: 1 }],
        },
      ],
      activeId: 'hero-1',
      round: 1,
      nameOf: () => 'Aventurero',
      showHeroEffects: true,
    });

    expect(snapshot.turns[0].effects).toEqual([
      { id: 'effect-1', name: 'Bendición', remainingTurns: 2 },
    ]);
    expect(snapshot.turns[1].effects).toEqual([]);
    expect(JSON.stringify(snapshot)).not.toContain('Debilidad oculta');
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

describe('staged clue reveal', () => {
  it('moves one private clue to the public board without revealing the others', () => {
    const result = revealPendingClue(
      { clues: ['La puerta está marcada', 'El guardia miente'] },
      { clues: ['La torre está al norte'] },
      0,
    );

    expect(result).toEqual({
      session: { clues: ['El guardia miente'] },
      playerBoard: { clues: ['La torre está al norte', 'La puerta está marcada'] },
    });
  });

  it('does not duplicate a clue already on the public board', () => {
    const result = revealPendingClue(
      { clues: ['La puerta está marcada'] },
      { clues: ['La puerta está marcada'] },
      0,
    );

    expect(result.playerBoard.clues).toEqual(['La puerta está marcada']);
  });
});
