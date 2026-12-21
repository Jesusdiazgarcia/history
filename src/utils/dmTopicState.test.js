import { describe, expect, it } from 'vitest';
import { reconcileDmTopics, splitDmTopics } from './dmTopicState';

describe('DM topic visibility', () => {
  it('resuelve por separado una nota privada y una escena publicada incluso en copias antiguas', () => {
    const entry = { status: 'pending', value: { director: { note: 'Secreto' }, playerBoard: { sceneText: 'Bosque' } } };
    const remote = { director: { note: 'Otra pista' }, playerBoard: { sceneText: 'Puente' } };
    const review = reconcileDmTopics(entry, remote);
    expect(review.differences.map(item => item.path)).toEqual(['director.note', 'playerBoard.sceneText']);
    const resolved = reconcileDmTopics(entry, remote, ['local', 'remote']);
    expect(resolved.conflicts).toEqual([]);
    const { privateTopics, publicTopics } = splitDmTopics(resolved.value);
    expect(privateTopics).toEqual({ director: entry.value.director });
    expect(publicTopics.playerBoard.sceneText).toBe('Puente');
    expect(publicTopics).not.toHaveProperty('director');
  });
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
