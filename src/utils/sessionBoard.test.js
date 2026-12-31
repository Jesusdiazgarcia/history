import { describe, expect, it } from 'vitest';
import {
  countPlayerPollVotes,
  createLiveTableSnapshot,
  normalizePlayerPoll,
  recordPlayerVote,
  revealPendingClue,
} from './sessionBoard';

describe('createLiveTableSnapshot', () => {
  it('saltan los enemigos caídos al volver al inicio de la ronda, incluso con salud oculta', () => {
    const entries = [
      {id:'fallen',kind:'npc',hp:0},
      {id:'alive',kind:'npc',hp:3},
      {id:'hero',kind:'hero',charId:'a',hp:0},
    ];
    const snapshot = createLiveTableSnapshot({entries,activeId:'hero',showHealth:false,nameOf:()=>'Elia'});
    expect(snapshot.turns.map(t=>t.name)).toEqual(['Elia','Enemigo 2']);
    expect(snapshot.combatants[0]).toMatchObject({name:'Enemigo 1',healthStatus:null});
    expect(snapshot.combatants).toHaveLength(3);
  });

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
    expect(snapshot.combatants.map((entry) => entry.name)).toEqual(['Aventurero', 'Enemigo 1']);
    expect(JSON.stringify(snapshot)).not.toContain('Asesino oculto');
  });

  it('shares the names of enemies visible on the public tactical map', () => {
    const snapshot = createLiveTableSnapshot({
      entries: [
        { id: 'hero-1', kind: 'hero', charId: '1', tile: 0, init: 18 },
        { id: 'enemy-1', kind: 'npc', name: 'Capitán de la guardia', tile: 1, init: 12 },
      ],
      activeId: 'enemy-1',
      round: 1,
      terrain: { shared: true },
      nameOf: () => 'Aventurero',
    });

    expect(snapshot.turns[0].name).toBe('Capitán de la guardia');
    expect(snapshot.combatants[1].name).toBe('Capitán de la guardia');
  });

  it('keeps the real name of an enemy hidden while its token is under fog', () => {
    const snapshot = createLiveTableSnapshot({
      entries: [
        { id: 'hero-1', kind: 'hero', charId: '1', tile: 0, init: 18 },
        { id: 'enemy-1', kind: 'npc', name: 'Asesino tras la puerta', tile: 1, init: 12 },
      ],
      activeId: 'enemy-1',
      round: 1,
      terrain: { shared: true, fog: [1] },
      nameOf: () => 'Aventurero',
    });

    expect(snapshot.turns[0].name).toBe('Enemigo 1');
    expect(JSON.stringify(snapshot)).not.toContain('Asesino tras la puerta');
  });

  it('omits initiative when hidden and publishes a roster before the first turn', () => {
    const hidden = createLiveTableSnapshot({
      entries: [{ id: 'hero-1', kind: 'hero', charId: '1', init: 18 }],
      activeId: 'hero-1',
      round: 1,
      nameOf: () => 'Aventurero',
      showInitiative: false,
    });

    expect(hidden.turns[0].initiative).toBeNull();
    const prepared = createLiveTableSnapshot({
      entries: [
        { id: 'hero-1', kind: 'hero', charId: '1', init: 18 },
        { id: 'enemy-1', kind: 'npc', name: 'Goblin', init: 12, hp: 7, maxHp: 7 },
      ],
      activeId: null,
      round: 1,
      nameOf: () => 'Aventurero',
    });

    expect(prepared.turns).toEqual([]);
    expect(prepared.combatants.map((entry) => entry.name)).toEqual(['Aventurero', 'Enemigo 1']);
    expect(createLiveTableSnapshot({ entries: [], activeId: null })).toBeNull();
  });

  it('shares only coarse enemy health status when health is visible', () => {
    const visible = createLiveTableSnapshot({
      entries: [
        { id: 'enemy-1', kind: 'npc', name: 'Goblin', init: 12, hp: 4, maxHp: 10 },
      ],
      activeId: 'enemy-1',
      round: 1,
      nameOf: () => 'Aventurero',
    });
    const hidden = createLiveTableSnapshot({
      entries: [
        { id: 'enemy-1', kind: 'npc', name: 'Goblin', init: 12, hp: 4, maxHp: 10 },
      ],
      activeId: 'enemy-1',
      round: 1,
      nameOf: () => 'Aventurero',
      showHealth: false,
    });

    expect(visible.combatants[0].healthStatus).toBe('Malherido');
    expect(JSON.stringify(visible)).not.toContain('"hp"');
    expect(hidden.combatants[0].healthStatus).toBeNull();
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
