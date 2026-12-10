import { describe, expect, it } from 'vitest';
import { splitDmTopics } from './dmTopicState';

describe('DM topic visibility', () => {
  it('keeps prep and secrets private while exposing only explicit player-facing fields', () => {
    const result = splitDmTopics({
      quests: [{ id: 'q1', secret: 'The duke is a spy' }],
      npcs: [{ id: 'n1', motivation: 'Steal the relic' }],
      session: { clues: ['A private clue'] },
      playerNpcs: [{ id: 'n1', name: 'Duke', description: 'Known patron' }],
      playerQuests: [{ id: 'q1', title: 'Find the map' }],
    });

    expect(result.privateTopics).toMatchObject({
      quests: [{ secret: 'The duke is a spy' }],
      npcs: [{ motivation: 'Steal the relic' }],
      session: { clues: ['A private clue'] },
    });
    expect(result.privateTopics).not.toHaveProperty('playerNpcs');
    expect(result.privateTopics).not.toHaveProperty('playerQuests');
    expect(result.publicTopics.playerNpcs).toEqual([{ id: 'n1', name: 'Duke', description: 'Known patron' }]);
  });
});
