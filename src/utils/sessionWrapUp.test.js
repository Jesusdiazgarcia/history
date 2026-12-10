import { describe, expect, it } from 'vitest';
import { buildSessionArchiveDraft } from './sessionWrapUp';

describe('session archive draft', () => {
  it('collects shared recap, recent journal, loot, pending notes, and attendance', () => {
    const draft = buildSessionArchiveDraft({
      topics: {
        playerRecap: { sessionTitle: 'La torre', summary: 'El grupo llegó al puerto.', rewards: '' },
        session: { objectives: ['Encontrar al capitán'], clues: ['La llave está rota'] },
        attendance: { lyra: true, brom: false },
      },
      characters: [
        { id: 'lyra', name: 'Lyra' },
        { id: 'brom', name: 'Brom' },
      ],
      campaignState: {
        sharedJournal: [{ text: 'El farero oyó campanas bajo el agua.' }],
        sharedPartyLoot: { po: 12, pp: 0, pc: 3, items: ['Mapa sellado'] },
      },
      sessionNumber: 4,
    });

    expect(draft).toEqual({
      title: 'La torre',
      summary: 'El grupo llegó al puerto.\n\n• El farero oyó campanas bajo el agua.',
      decisions: '',
      rewards: 'Botín compartido: 12 PO, 3 PC, Mapa sellado',
      pending: 'Encontrar al capitán\nLa llave está rota',
      attendance: 'Presentes: Lyra\nAusentes: Brom',
    });
  });

  it('uses a session number when no recap title exists', () => {
    const draft = buildSessionArchiveDraft({
      topics: {},
      characters: [],
      campaignState: {},
      sessionNumber: 0,
    });

    expect(draft.title).toBe('Sesión 1');
  });
});
