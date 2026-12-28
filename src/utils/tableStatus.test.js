import { describe, expect, it } from 'vitest';
import { dedupePublishedRecaps, resolvePlayerTableStatus } from './tableStatus';

const hero = { id: 'lyra', name: 'Lyra', hp: { current: 18, max: 24 }, conditions: [] };
const liveTable = {
  turnId: 't1',
  round: 2,
  activeCharacterId: 'lyra',
  turns: [{ id: 'c1', kind: 'hero', characterId: 'lyra', name: 'Lyra', active: true }],
  combatants: [{ id: 'c1', kind: 'hero', characterId: 'lyra', name: 'Lyra', active: true, actionUsed: false, reactionUsed: false }],
};

describe('tableStatus', () => {
  it('prioritizes pending reaction over normal turn and handles already-used reaction', () => {
    const status = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable: {
        ...liveTable,
        combatants: [{ ...liveTable.combatants[0], reactionUsed: true }],
      },
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {
          r1: { id: 'r1', kind: 'reaction', turn: 't1/2/c1', label: 'Ataque de oportunidad', heroes: ['lyra'], answers: {}, closed: false },
        },
        proposals: {},
      },
      board: { objectives: ['Detener al capitán'] },
      recap: {},
    });

    expect(status.state).toBe('reaction_due');
    expect(status.urgent).toBe(true);
    expect(status.blockedReason).toMatch(/reacción/i);
    expect(status.nextStep).toMatch(/Dejar pasar/i);
  });

  it('never repeats an already answered request and marks pending proposal clearly as not executed', () => {
    const status = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable,
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {
          r1: { id: 'r1', kind: 'save', label: 'Salvación DES', heroes: ['lyra'], answers: { lyra: { total: 15 } }, closed: false },
        },
        proposals: {
          p1: { id: 'p1', hero: 'lyra', kind: 'attack', turn: 't1/2/c1', status: '' },
        },
      },
      board: {},
      recap: { objective: 'Cruzar el puente' },
    });

    expect(status.state).toBe('proposal_pending');
    expect(status.expected).toMatch(/no se ha ejecutado/i);
    expect(status.knownObjective).toBe('Cruzar el puente');
  });

  it('surfaces rejected and approved proposals distinctly', () => {
    const rejected = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable,
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {},
        proposals: {
          p1: { id: 'p1', hero: 'lyra', kind: 'spell', turn: 't1/2/c1', status: 'anulada', reason: 'Fuera de alcance' },
        },
      },
    });
    expect(rejected.state).toBe('proposal_rejected');
    expect(rejected.expected).toContain('anulada por el DM');
    expect(rejected.expected).toContain('Fuera de alcance');

    const tradeRejected = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable,
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {},
        proposals: {
          p2: { id: 'p2', hero: 'lyra', kind: 'trade', turn: 't1/2/c1', status: 'rechazado' },
        },
      },
    });
    expect(tradeRejected.state).toBe('proposal_rejected');

    const approved = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable: {
        ...liveTable,
        combatants: [{ ...liveTable.combatants[0], actionUsed: true }],
      },
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {},
        proposals: {
          p1: { id: 'p1', hero: 'lyra', kind: 'attack', turn: 't1/2/c1', status: 'aprobada' },
        },
      },
    });
    expect(approved.state).toBe('proposal_approved');

    const processed = resolvePlayerTableStatus({
      selectedCharacter: hero,
      liveTable: {
        ...liveTable,
        combatants: [{ ...liveTable.combatants[0], actionUsed: true }],
      },
      activeLiveTurn: liveTable.turns[0],
      combatSession: {
        requests: {},
        proposals: {
          p1: { id: 'p1', hero: 'lyra', kind: 'attack', turn: 't1/2/c1', status: 'procesada' },
        },
      },
    });
    expect(processed.state).toBe('proposal_approved');
  });

  it('deduplicates latest playerRecap from publishedRecaps so the same session is not rendered twice', () => {
    const recap = { sessionTitle: 'Sesión 2', summary: 'Llegaron al puerto.' };
    const publishedRecaps = [
      { id: 'r2', sessionTitle: 'Sesión 2', summary: 'Llegaron al puerto.' },
      { id: 'r1', sessionTitle: 'Sesión 1', summary: 'Partieron de la taberna.' },
    ];
    expect(dedupePublishedRecaps(recap, publishedRecaps).map((item) => item.id)).toEqual(['r1']);
  });

  it('does not tell players to wait for a scene when the DM has already published one', () => {
    const published = resolvePlayerTableStatus({
      selectedCharacter: hero,
      board: { sceneTitle: 'La cripta', sceneText: 'Una luz azul se mueve detrás de la puerta.' },
      recap: {},
    });
    const empty = resolvePlayerTableStatus({ selectedCharacter: hero, board: {}, recap: {} });

    expect(published.expected).toMatch(/continúa la escena compartida/i);
    expect(published.expected).not.toMatch(/espera.*publique/i);
    expect(empty.expected).toMatch(/espera.*publique/i);
  });
});
