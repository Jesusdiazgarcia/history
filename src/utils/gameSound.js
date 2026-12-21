const settingsKey = 'dd5e-atmosphere-v1';
const enabledKey = 'dd5e-sound-v1';
const defaultVolume = 35;
export const soundLabels = {
  sword: 'Espada', bite: 'Mordisco', claws: 'Garras', impact: 'Golpe', projectile: 'Proyectil',
  magic: 'Magia', heal: 'Curación', coins: 'Monedas', turn: 'Turno',
  explore: 'Exploración', combat: 'Combate', danger: 'Peligro', victory: 'Victoria', rest: 'Descanso',
};

export function readSoundSettings() {
  let saved;
  let muted = false;
  try {
    muted = localStorage.getItem(enabledKey) === 'false';
    saved = JSON.parse(localStorage.getItem(settingsKey));
  } catch { /* Se puede jugar sin almacenamiento local. */ }
  const volume = Number.isFinite(saved?.volume)
    ? Math.min(100, Math.max(0, saved.volume)) : defaultVolume;
  const lastVolume = saved?.lastVolume > 0 && saved.lastVolume <= 100 ? Number(saved.lastVolume) : defaultVolume;
  return { volume: muted ? 0 : volume, lastVolume: volume || lastVolume, effects: saved?.effects !== false };
}

export function saveSoundSettings(settings) {
  try {
    localStorage.setItem(settingsKey, JSON.stringify(settings));
    localStorage.setItem(enabledKey, String(settings.volume > 0));
  } catch { /* Las preferencias siguen vigentes durante esta visita. */ }
}

export function subscribeSoundSettings(onChange) {
  function receive(event) {
    if (event.key !== settingsKey && event.key !== enabledKey && event.key !== null) return;
    if (event.storageArea !== window.localStorage) return;
    // Lee ambos valores actuales incluso si llegaron varios cambios antes del evento.
    onChange(readSoundSettings());
  }
  window.addEventListener('storage', receive);
  return () => window.removeEventListener('storage', receive);
}

export function playSound(cue) {
  if (cue) window.dispatchEvent(new CustomEvent('game-sound', { detail: cue }));
}

export function attackSound(attack) {
  const name = attack?.name || '';
  if (attack?.bonusSource === 'spell' || /conjuro|descarga|rayo|llama|hechizo|mágic[ao]/i.test(name)) return 'magic';
  if (/mordis|mordedura|dentellada|colmillo/i.test(name)) return 'bite';
  if (/garra|zarpazo|arañazo/i.test(name)) return 'claws';
  if (/arco|ballesta|flecha|jabalina|honda|dardo/i.test(name)) return 'projectile';
  if (/garrote|maza|martillo|bast[oó]n|puñ[oet]|patada|desarmado|golpe/i.test(name)) return 'impact';
  if (/espada|sable|cimitarra|daga|hacha|estoque|cuchill|lanza|alabarda/i.test(name)) return 'sword';
  return /cortante/i.test(attack?.type) ? 'sword' : 'impact';
}

// La crónica llega de más reciente a más antigua. Una sincronización puede
// traer varias acciones o repetir entradas ya recibidas en otro orden.
export function createCombatEventReader(initialLog) {
  const seen = new Set(initialLog.map(event => event.id));
  return log => {
    const fresh = [];
    for (let i = log.length - 1; i >= 0; i--) {
      const event = log[i];
      if (seen.has(event.id)) continue;
      seen.add(event.id);
      fresh.push(event);
    }
    return fresh;
  };
}

export function proposalSound(proposal, result) {
  if (proposal.kind === 'attack') return attackSound(result.hero.attacks[proposal.index]);
  if (result.spell) return 'magic';
  if (result.gold > 0) return 'coins';
  return null;
}

export function hasCoinReward(rows) {
  return rows.some(row => row.po > 0 || row.pp > 0 || row.pc > 0);
}
