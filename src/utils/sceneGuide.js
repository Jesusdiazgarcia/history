export function words(text) {
  return String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function creatureName(title) {
  return title.split('(')[0]
    .replace(/\b(?:level|lvl|nivel|nv)\s*\d+\b/gi, '')
    .trim().replace(/\b(?:polimorfizad[ao]|reducid[ao]|modificad[ao])$/i, '').trim();
}

export function creatureMatch(text, title) {
  const name = words(creatureName(title));
  if (name.length < 3) return null;
  const pattern = name.split(' ').map(word => word + '(?:s|es)?').join(' ');
  const passage = words(text).replace(/\b(?:encuentro|encounter|nivel|level|lvl|sala|room|escena|scene) \d+\b/g, ' ');
  return new RegExp('\\b(?:(\\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|two|three|four|five|six) (?:x )?)?' + pattern + '\\b').exec(passage);
}

export function mentionsCreature(text, title) {
  return !!creatureMatch(text, title);
}

export function readCreature(block) {
  const text = block.details.join(' ').normalize('NFD').replace(/\p{M}/gu, '').replace(/−/g, '-');
  const find = pattern => text.match(pattern)?.[1]?.replace(/\s/g, '') || '';
  const hp = find(/\b(?:pg|hp|puntos de golpe|hit points)\s*:?\s*(\d+)/i);
  const ac = find(/\b(?:ca|ac|clase de armadura|armor class)\s*:?\s*(\d+)/i);
  const xp = find(/\b([\d.,]+)\s*(?:px|xp|pe)\b/i) || find(/\b(?:px|xp|pe)\s*:?\s*([\d.,]+)/i);
  // Mantén juntos el impacto y el daño del primer ataque. Un lanzador puede
  // tener además un bonificador de conjuros antes del bloque de acciones.
  const actions = text.split(/\b(?:acciones|actions)\b/i).at(-1);
  const hits = [...actions.matchAll(/([+-]\s*\d+)\s+(?:al ataque|a impactar|para impactar|to hit|al impactar|(?:para|al) golpear)/gi)];
  const attack = actions.slice(hits[0]?.index ?? 0, hits[1]?.index);
  const atkBonus = hits[0]?.[1].replace(/[+\s]/g, '') || '';
  const atkDmg = attack.match(/\b(?:impacto|hit|dano|golpea)\s*:?\s*(?:\d+\s*\(\s*)?(\d+d\d+(?:\s*[+-]\s*\d+)?)/i)?.[1].replace(/\s/g, '') || '';
  return { name: block.title, hp, ac, xp: xp.replace(/\D/g, ''), atkBonus, atkDmg, bonus: '', atkName: 'Ataque', side: 'enemy' };
}
