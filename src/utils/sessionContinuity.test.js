import { describe, expect, it } from 'vitest';
import { buildSessionContinuityNotices, buildSessionResumeBrief } from './sessionContinuity';

describe('session continuity reminders', () => {
  it('surfaces active quests, private clues and unresolved notes from the latest archive', () => {
    const notices = buildSessionContinuityNotices({
      quests: [{ status: 'Activa' }, { status: 'Completada' }],
      session: { clues: ['Una marca bajo el puente', '   '] },
      sessionArchives: [
        { title: 'Sesión 4', pending: 'Preguntar por la llave.' },
        { title: 'Sesión 3', pending: 'No mostrar esta nota vieja.' },
      ],
    });

    expect(notices.map(({ id }) => id)).toEqual([
      'active-quests',
      'pending-clues',
      'archive-pending',
    ]);
    expect(notices[2].text).toContain('Preguntar por la llave.');
    expect(notices[2].text).not.toContain('nota vieja');
  });

  it('does not resurrect pending items from older sessions when the latest session closed them', () => {
    const notices = buildSessionContinuityNotices({
      sessionArchives: [
        { title: 'Sesión 5', pending: '   ', savedAt: '2026-12-12T22:00:00.000Z' },
        { title: 'Sesión 4', pending: 'Pendiente antiguo cerrado.', savedAt: '2026-12-05T22:00:00.000Z' },
      ],
    });

    expect(notices).toEqual([]);
  });

  it('orders archives chronologically when dates exist and builds a clean resume brief', () => {
    const brief = buildSessionResumeBrief({
      quests: [{ status: 'Activa', title: 'Rescatar al mercader' }],
      session: { objectives: ['Cruzar el bosque'], clues: ['El mapa es falso'] },
      sessionArchives: [
        {
          id: 'a1',
          title: 'Sesión 1',
          pending: 'Buscar el anillo.',
          decisions: 'No hablar con el alcalde.',
          savedAt: '2026-12-01T22:00:00.000Z',
        },
        {
          id: 'a2',
          title: 'Sesión 2',
          pending: 'Entrar al torreón.',
          decisions: 'Confiar en Mara.',
          savedAt: '2026-12-08T22:00:00.000Z',
        },
      ],
      playerRecap: { objective: 'Entrar al torreón antes del alba' },
    });

    expect(brief.lastTitle).toBe('Sesión 2');
    expect(brief.lastObjective).toBe('Cruzar el bosque');
    expect(brief.lastDecisions).toBe('Confiar en Mara.');
    expect(brief.pendingItems).toEqual(['Entrar al torreón.']);
    expect(brief.chronologicalArchives.map((a) => a.id)).toEqual(['a1', 'a2']);
  });

  it('returns no reminders for empty campaign topics', () => {
    expect(buildSessionContinuityNotices(null)).toEqual([]);
  });
});
