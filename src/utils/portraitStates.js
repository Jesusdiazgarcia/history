export const PORTRAIT_STATES = {
  poisoned: { id: 'poisoned', label: 'Envenenado', icon: 'pest_control', tone: '#22c55e' },
  frozen: { id: 'frozen', label: 'Congelado', icon: 'ac_unit', tone: '#7dd3fc' },
  paralyzed: { id: 'paralyzed', label: 'Paralizado', icon: 'bolt', tone: '#facc15' },
  unconscious: { id: 'unconscious', label: 'Inconsciente', icon: 'bedtime', tone: '#94a3b8' },
  concentrating: { id: 'concentrating', label: 'Concentrado', icon: 'auto_awesome', tone: '#c084fc' },
};

export function resolvePortraitStates(hero, entry = {}) {
  const conditions = [
    ...(Array.isArray(hero?.conditions) ? hero.conditions : []),
    ...(Array.isArray(entry?.conditions) ? entry.conditions : []),
  ].map((item) => String(item || ''));
  const effects = [
    ...(Array.isArray(hero?.effects) ? hero.effects : []),
    ...(Array.isArray(entry?.effects) ? entry.effects : []),
  ].map((effect) => (typeof effect === 'string' ? effect : effect?.name || ''));
  const text = [...conditions, ...effects].join(' | ');
  const hp = Number(hero?.hp?.current ?? entry?.hp ?? 1);
  const dead = Boolean(
    hero?.dead || hero?.deathSaves?.dead || entry?.dead || entry?.deathSaves?.dead,
  );
  const found = [];

  if (/envenen/i.test(text)) found.push('poisoned');
  if (/congelad|escarcha|hielo|helad/i.test(text)) found.push('frozen');
  if (/paraliz/i.test(text)) found.push('paralyzed');
  if (/inconsciente/i.test(text) || hp <= 0 || dead) found.push('unconscious');
  if (hero?.concentration || entry?.concentration || conditions.includes('Concentración')) {
    found.push('concentrating');
  }

  return [...new Set(found)].map((id) => PORTRAIT_STATES[id]);
}
