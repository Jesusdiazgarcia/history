import { describe, expect, it } from 'vitest';
import {
  analyzeSessionWrapUp,
  buildSessionArchiveDraft,
  formatPublicSharePreview,
  formatPublicShareText,
} from './sessionWrapUp';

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

  it('delimits two consecutive sessions, keeps all 6 entries of session 2 chronologically without duplicates, includes decisions, respects captured attendance, and separates confirmed rewards from accumulated pool', () => {
    const characters = [
      { id: 'lyra', name: 'Lyra' },
      { id: 'brom', name: 'Brom' },
    ];
    const topics = {
      session: {
        id: 'sess-2',
        status: 'active',
        title: 'Sesión 2 · El puerto',
        startedAt: '2026-12-10T18:00:00.000Z',
        endedAt: '2026-12-10T22:00:00.000Z',
        attendees: [
          { id: 'lyra', name: 'Lyra', present: true },
          { id: 'brom', name: 'Brom', present: false },
        ],
        objectives: ['Interrogar al capitán'],
        clues: ['Pista privada del DM'],
      },
      attendance: { lyra: false, brom: true },
      playerRecap: {
        sessionTitle: 'Sesión 2 · El puerto',
        summary: 'Llegaron al muelle al anochecer.',
        rewards: '',
      },
      publishedRecaps: [
        {
          id: 'arch-1',
          sessionTitle: 'Sesión 1 · La posada',
          summary: 'El grupo aceptó el encargo.',
          publishedAt: '2026-12-03T22:00:00.000Z',
        },
      ],
      sessionArchives: [
        {
          id: 'arch-1',
          title: 'Sesión 1 · La posada',
          summary: 'El grupo aceptó el encargo.',
          startedAt: '2026-12-03T18:00:00.000Z',
          savedAt: '2026-12-03T22:00:00.000Z',
        },
      ],
      campaignDecisions: [
        { id: 'd2', sessionId: 'sess-2', text: 'Perdonar al guardia', createdAt: '2026-12-10T20:00:00.000Z' },
        { id: 'd2-dup', sessionId: 'sess-2', text: 'Perdonar al guardia', createdAt: '2026-12-10T20:00:00.000Z' },
        { id: 'd1', sessionId: 'sess-1', text: 'Decisión vieja de sesión 1', createdAt: '2026-12-03T20:00:00.000Z' },
        { id: 'd-undated', text: 'Decisión antigua sin fecha' },
      ],
    };
    const campaignState = {
      sharedJournal: [
        { id: 'j6', text: 'Entrada 6: Abrieron el almacén', createdAt: '2026-12-10T21:40:00.000Z' },
        { id: 'j5', text: 'Entrada 5: Desactivaron la alarma', createdAt: '2026-12-10T21:10:00.000Z' },
        { id: 'j4', text: 'Entrada 4: Hablaron con la vigilante', createdAt: '2026-12-10T20:30:00.000Z' },
        { id: 'j3', text: 'Entrada 3: Hallaron el sello', createdAt: '2026-12-10T19:45:00.000Z' },
        { id: 'j3-dup', text: 'Entrada 3: Hallaron el sello', createdAt: '2026-12-10T19:45:00.000Z' },
        { id: 'j2', text: 'Entrada 2: Entraron al muelle', createdAt: '2026-12-10T19:00:00.000Z' },
        { id: 'j1', text: 'Entrada 1: Embarcaron en secreto', createdAt: '2026-12-10T18:15:00.000Z' },
        { id: 'j-old', text: 'Hecho de sesión 1', createdAt: '2026-12-03T19:00:00.000Z' },
        { id: 'j-no-date', text: 'Nota antigua sin fecha' },
      ],
      encounterResults: [
        {
          id: 'enc-2',
          createdAt: '2026-12-10T20:45:00.000Z',
          rows: [{ id: 'lyra', xp: 150, po: 20, items: ['Anillo de latón'] }],
        },
        {
          id: 'enc-1',
          createdAt: '2026-12-03T20:45:00.000Z',
          rows: [{ id: 'lyra', xp: 100, po: 500 }],
        },
      ],
      sharedPartyLoot: { po: 950, pp: 12, pc: 0, items: ['Cofre común'] },
    };

    const draft = buildSessionArchiveDraft({ topics, characters, campaignState, sessionNumber: 2 });
    const analysis = analyzeSessionWrapUp({ topics, characters, campaignState, sessionNumber: 2 });

    expect(draft.title).toBe('Sesión 2 · El puerto');
    // All 6 entries of session 2 must appear in chronological order, once each.
    for (let i = 1; i <= 6; i += 1) {
      expect(draft.summary).toContain(`Entrada ${i}:`);
    }
    expect(draft.summary.indexOf('Entrada 1:')).toBeLessThan(draft.summary.indexOf('Entrada 6:'));
    expect(draft.summary.match(/Entrada 3:/g)).toHaveLength(1);
    expect(draft.summary).not.toContain('Hecho de sesión 1');
    expect(draft.summary).not.toContain('Nota antigua sin fecha');

    // Decisions must contain session 2's decision only (deduped), never session 1 or undated.
    expect(draft.decisions).toBe('• Perdonar al guardia');

    // Captured attendance overrides live attendance.
    expect(draft.attendance).toBe('Presentes: Lyra\nAusentes: Brom');

    // Rewards clearly separate session confirmed rewards from accumulated party loot.
    expect(draft.rewards).toContain('150 PX');
    expect(draft.rewards).toContain('20 PO');
    expect(draft.rewards).toContain('Anillo de latón');
    expect(draft.rewards).not.toContain('500 PO');
    expect(draft.rewards).toMatch(/acumulado/i);
    expect(draft.rewards).toContain('950 PO');

    // Undated entries are preserved for manual review, not silently dropped or auto-attributed.
    expect(analysis.reviewItems.undatedJournal.map((item) => item.text)).toEqual(['Nota antigua sin fecha']);
    expect(analysis.reviewItems.undatedDecisions.map((item) => item.text)).toEqual(['Decisión antigua sin fecha']);

    // Public preview must NEVER leak private decisions, pending notes, or DM clues.
    expect(analysis.privatePreview.privateClues).toEqual(['Pista privada del DM']);
    const publicText = formatPublicSharePreview(analysis.publicPreview);
    expect(publicText).not.toContain('Perdonar al guardia');
    expect(publicText).not.toContain('Pista privada del DM');
    expect(publicText).not.toContain('Interrogar al capitán');
    expect(publicText).not.toContain('Nota antigua sin fecha');
    expect(publicText).not.toContain('950 PO');
  });

  it('flags missing dates and accumulated loot without inventing session earnings', () => {
    const analysis = analyzeSessionWrapUp({
      topics: {
        session: { status: 'active', title: 'Sesión antigua', objectives: ['Revisar el sótano'] },
        sessionArchives: [{ id: 'old-1', title: 'Sesión 0', summary: 'Inicio.' }],
      },
      characters: [{ id: 'lyra', name: 'Lyra' }],
      campaignState: {
        sharedJournal: [{ id: 'u1', text: 'Entrada sin fecha' }],
        sharedPartyLoot: { po: 200, pp: 0, pc: 0, items: [] },
      },
      sessionNumber: 2,
    });

    expect(analysis.journal.sessionEntries).toEqual([]);
    expect(analysis.reviewItems.undatedJournal).toHaveLength(1);
    expect(analysis.rewards.confirmedText).toBe('');
    expect(analysis.rewards.reliableMovements).toBe(false);
    expect(analysis.rewards.accumulatedText).toMatch(/acumulado/i);
    expect(analysis.rewards.accumulatedText).toContain('200 PO');
  });

  it('formats public share text for WhatsApp plain text and Discord Markdown without leaking private fields', () => {
    const publicPreview = {
      sessionTitle: 'Sesión 3 · Las criptas',
      summary: 'Resumen general.\n\n• Hallaron la puerta\n• Derrotaron al guardián',
      rewards: '200 PX, 45 PO',
      decisions: 'SECRETO DEL DM',
      pending: 'PENDIENTE PRIVADO',
      clues: 'PISTA OCULTA',
    };
    const plain = formatPublicShareText(publicPreview, 'plain');
    const discord = formatPublicShareText(publicPreview, 'discord');
    expect(plain).toBe(formatPublicSharePreview(publicPreview));
    expect(discord).toContain('**Sesión 3 · Las criptas**');
    expect(discord).toContain('- Hallaron la puerta');
    expect(discord).toContain('**Recompensas confirmadas:** 200 PX, 45 PO');
    for (const secret of ['SECRETO DEL DM', 'PENDIENTE PRIVADO', 'PISTA OCULTA']) {
      expect(plain).not.toContain(secret);
      expect(discord).not.toContain(secret);
    }
  });
});
