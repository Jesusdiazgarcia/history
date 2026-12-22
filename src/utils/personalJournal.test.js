import { describe, expect, it } from 'vitest';
import {
  buildJournalKnownReferences,
  filterJournalEntries,
  matchJournalEntryReferences,
} from './personalJournal';

describe('personalJournal search and public references', () => {
  it('extracts only public known references and matches entries without reading private DM fields', () => {
    const state = {
      playerInfo: {
        playerRecap: { sessionTitle: 'Sesión 2 · El puerto' },
        playerQuests: [{ title: 'Rescatar al capitán' }],
        playerNpcs: [{ name: 'Capitana Mara' }],
        playerBoard: { sceneTitle: 'Muelle del Alba' },
        privateNotes: 'Secreto del DM',
      },
      sharedJournal: [{ session: 'Sesión 1', tag: 'Lugar', text: 'Taberna del Ancla. Punto de reunión.' }],
    };

    const refs = buildJournalKnownReferences(state);
    expect(refs.sessions).toContain('Sesión 2 · El puerto');
    expect(refs.quests).toEqual(['Rescatar al capitán']);
    expect(refs.characters).toEqual(['Capitana Mara']);
    expect(refs.places).toContain('Muelle del Alba');
    expect(JSON.stringify(refs)).not.toContain('Secreto del DM');

    const entries = [
      { id: '1', category: 'relationship', title: 'Encuentro', text: 'La Capitana Mara espera en el Muelle del Alba.' },
      { id: '2', category: 'discovery', title: 'Nota', text: 'Un ruido bajo el puente.' },
    ];
    expect(filterJournalEntries(entries, { query: 'muelle' }).map((e) => e.id)).toEqual(['1']);
    expect(filterJournalEntries(entries, { query: 'capitana', category: 'discovery' })).toEqual([]);
    expect(filterJournalEntries(entries, { reference: 'Muelle del Alba' }).map((e) => e.id)).toEqual(['1']);
    expect(matchJournalEntryReferences(entries[0], refs).map((m) => m.value)).toEqual(
      expect.arrayContaining(['Capitana Mara', 'Muelle del Alba']),
    );
  });
});
