import { describe, expect, it } from 'vitest';
import { buildSessionContinuityNotices } from './sessionContinuity';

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

  it('returns no reminders for empty campaign topics', () => {
    expect(buildSessionContinuityNotices(null)).toEqual([]);
  });
});
