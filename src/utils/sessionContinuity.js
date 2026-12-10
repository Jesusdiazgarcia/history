export function buildSessionContinuityNotices(topics) {
  const source = topics && typeof topics === 'object' ? topics : {};
  const notices = [];
  const activeQuests = Array.isArray(source.quests)
    ? source.quests.filter((quest) => quest?.status === 'Activa')
    : [];
  const pendingClues = Array.isArray(source.session?.clues)
    ? source.session.clues.filter((clue) => typeof clue === 'string' && clue.trim())
    : [];
  const latestArchive = Array.isArray(source.sessionArchives)
    ? source.sessionArchives.find((archive) => typeof archive?.pending === 'string' && archive.pending.trim())
    : null;

  if (activeQuests.length) {
    notices.push({
      id: 'active-quests',
      text: `${activeQuests.length} misión${activeQuests.length === 1 ? '' : 'es'} activa${activeQuests.length === 1 ? '' : 's'} por continuar`,
      tab: 'quests',
    });
  }
  if (pendingClues.length) {
    notices.push({
      id: 'pending-clues',
      text: `${pendingClues.length} pista${pendingClues.length === 1 ? '' : 's'} privada${pendingClues.length === 1 ? '' : 's'} por revelar o revisar`,
      tab: 'session',
    });
  }
  if (latestArchive) {
    notices.push({
      id: 'archive-pending',
      text: `Pendientes de «${latestArchive.title || 'la última sesión'}»: ${latestArchive.pending.trim()}`,
      tab: 'session',
    });
  }
  return notices;
}
