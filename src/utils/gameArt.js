// La clase principal determina el marco, también en fichas antiguas.
const classes = new Map([
  'Bárbaro', 'Bardo', 'Brujo', 'Clérigo', 'Druida', 'Explorador',
  'Guerrero', 'Hechicero', 'Mago', 'Monje', 'Paladín', 'Pícaro',
].map(name => [name.toLowerCase(), name]));
classes.set('exploradora', 'Explorador');
classes.set('paladina', 'Paladín');
classes.set('monja', 'Monje');

export function portraitClass(hero) {
  const line = String(hero?.classLine || hero?.shortClass || '').split(/[(/]/)[0].split('·').pop();
  for (const word of line.toLowerCase().match(/\p{L}+/gu) || []) {
    const name = classes.get(word) || classes.get(word.replace(/a$/, 'o'));
    if (name) return name;
  }
  return null;
}

const schools = {
  Abjuración: 'Paladín', Adivinación: 'Mago', Conjuración: 'Druida', Encantamiento: 'Bardo',
  Evocación: 'Hechicero', Ilusión: 'Pícaro', Nigromancia: 'Brujo', Transmutación: 'Clérigo',
};
const actions = {
  attack: 'Guerrero', spell: 'Mago', move: 'Explorador', dodge: 'Monje', item: 'Druida',
  help: 'Clérigo', other: 'Brujo', bonus: 'Hechicero', end: 'Paladín', reaction: 'Bárbaro',
  pass: 'Monje', trade: 'Pícaro', inspire: 'Bardo',
};

export function cardClass({ action, attack, spell }) {
  if (spell) return Object.hasOwn(schools, spell.school) ? schools[spell.school] : 'Mago';
  if (!attack) return actions[action] || 'Guerrero';
  const name = attack.name || '';
  if (/arco|ballesta|flecha/i.test(name)) return 'Explorador';
  if (/hacha|jabalina/i.test(name)) return 'Bárbaro';
  if (/daga|estoque/i.test(name)) return 'Pícaro';
  if (/puño|desarmado|patada/i.test(name)) return 'Monje';
  if (/sagrad|maza/i.test(name)) return 'Clérigo';
  if (/sobrenatural|maldi/i.test(name)) return 'Brujo';
  if (/llama|fuego|rayo/i.test(name)) return 'Hechicero';
  return attack.bonusSource === 'spell' ? 'Mago' : 'Guerrero';
}

export function gameStage(path, campaign) {
  if (campaign.camp) return 'Descanso';
  if (path === '/combate' || (['/mesa', '/dm'].includes(path) && campaign.liveTable)) return 'Combate';
  return 'Exploración';
}

export function announceRest(type) {
  const detail = type === 'short' ? 'Descanso corto' : 'Descanso largo';
  window.dispatchEvent(new CustomEvent('table-stage', { detail }));
}

export function announceCritical() {
  window.dispatchEvent(new CustomEvent('table-event', { detail: '¡Golpe crítico!' }));
}
