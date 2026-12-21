export function campaignStats(results, rolls, heroId) {
  const seen = new Set();
  const encounters = (Array.isArray(results) ? results : []).filter(item => {
    if (!item?.id || !Array.isArray(item.rows) || seen.has(item.id)) return false;
    seen.add(item.id);
    return !heroId || item.rows.some(r => r?.id === heroId);
  });
  const rows = encounters.flatMap(item => item.rows.filter(r => r && (!heroId || r.id === heroId)));
  const total = key => rows.reduce((sum, r) => sum + (Number(r[key]) || 0), 0);
  const recent = (rolls || []).filter(r => !heroId || r.characterId === heroId);
  const wins = encounters.filter(item => item.outcome === 'Victoria').length;
  const peace = encounters.some(item => item.outcome === 'Resolución pacífica');
  const milestones = total('milestone');
  const badges = [
    [encounters.length, 'Primera aventura', 'Completa un encuentro'],
    [peace, 'Diplomacia', 'Resuelve un encuentro por la vía pacífica'],
    [wins >= 5, 'Veteranía', 'Consigue cinco victorias'],
    [milestones, 'Un nuevo capítulo', 'Recibe un hito'],
  ];
  return { count: encounters.length, wins, milestones, xp: total('xp'), gold: total('po'),
    // Las fichas anteriores también marcaban como crítico el daño del mismo ataque.
    latest: encounters[0], rolls: recent.length, critical: recent.filter(r =>
      r.kind === 'crit' && !/^Daño \(CRÍTICO\):/i.test(r.label || '')).length,
    badges: badges.filter(([earned]) => earned).map(([, name, description]) => ({ name, description })),
  };
}

export function campaignRecap(stats) {
  const item = stats.latest;
  const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
  return [
    item && [item.title || 'Último encuentro', item.outcome, count(item.round, 'ronda')].join(' · '),
    item?.note, item?.items?.length && 'Botín ofrecido · ' + item.items.join(', '),
    ['Total', count(stats.count, 'encuentro'), count(stats.wins, 'victoria'), stats.xp + ' PX', stats.gold + ' PO', count(stats.milestones, 'hito')].join(' · '),
  ].filter(Boolean).join('\n');
}
