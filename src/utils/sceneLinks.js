import { creatureMatch, creatureName, mentionsCreature, readCreature, words } from './sceneGuide.js';

const quantities = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, two: 2, three: 3, four: 4, five: 5, six: 6 };
const npcLabel = /^(?:pnjs?|npcs?|roleplay|personajes?|aliad[oa]s?|villan[oa]s?)\b/i;
const mapLabel = /^(?:mapas?|planos?|maps?)\b/i;
const fightLabel = /^(?:(?:primer|segundo|tercer|cuarto|quinto|sexto|first|second|third|\d+[.)º]?)\s+)?(?:encuentro|encounter|combate|combat)\b/i;
const combatCue = /\b(?:encuentro|combate|emboscada|enemigos|ataca[nr]?|atacaran|luchar|iniciativa|encounter|ambush|combat|attacks?)\b/i;
const itemPattern = /\b(?:varitas?|pergaminos?|llaves?|poci[oó]n(?:es)?|amuletos?|anillos?|cofres?|gemas?|espadas?|reliquias?|artefactos?|cristales?|coronas?|dagas?|escudos?|wand|scroll|potion|key|chest|sword|ring)\b(?:\s+(?:modificad[ao]\s+)?(?:de|del|of)\s+(?:la\s+|el\s+)?[\p{L}-]+(?:\s+(?:con\s+[\p{L}-]+|verdader[ao]|mayor|menor|superior))?)?|\b\d+(?:[.,]\d{3})*\s*(?:po|pp|pc|gp|monedas? de (?:oro|plata|cobre))\b/giu;
const mapPattern = /\b(?:mapa|plano|map)\b(?:\s+(?:n[º°.]?\s*)?[A-Z]?\d+|\s+(?:de|del|of)\s+(?:la\s+|el\s+)?[\p{L}-]+)?/giu;

const sceneText = scene => [scene.title, ...(scene.passages || [scene.narration]), ...(scene.notes || [])].join('\n');
const pageNumber = text => Number(text.match(/\b(?:p[aá]g(?:ina)?|p|page)\.?\s*(\d+)/i)?.[1]) || null;
const matches = (text, name) => (' ' + words(text) + ' ').includes(' ' + words(name) + ' ');

function roster(text, catalog) {
  const found = [];
  for (const block of catalog) {
    const match = creatureMatch(text, block.title);
    if (!match) continue;
    const amount = quantities[match[1]] || Number(match[1]) || 1;
    found.push({ block, amount });
  }
  return found;
}

function statEncounters(notes, catalog) {
  const encounters = [];
  for (const line of notes.split(/\r?\n/)) {
    if (fightLabel.test(line.trim()) && line.length < 90) {
      encounters.push({ title: line.trim(), lines: [] });
    } else encounters.at(-1)?.lines.push(line);
  }
  return encounters.map((item, i) => {
    const detail = item.lines.join('\n').trim();
    const lineup = [item.title, detail.split(/\n\s*\n/)[0]].join('\n');
    const members = roster(lineup, catalog);
    return { id: 'stats-' + i, title: item.title, detail, members: members.length ? members : roster(detail, catalog) };
  });
}

function addNamed(list, name, detail = '', page = null) {
  name = name.trim().replace(/\s+/g, ' ').replace(/^[•·:\s–—-]+|[.,;\s]+$/g, '');
  const key = words(name);
  if (!key || name.length > 85) return;
  if (!list.has(key) || page || (!list.get(key).detail && detail)) list.set(key, { name, detail, page });
}

function labels(text, people, items) {
  for (const role of text.matchAll(/\b(mercader|taberner[ao]|capit[aá]na?|mag[ao]|sacerdote|sacerdotisa|rey|reina|alcalde(?:sa)?|guardia|merchant|captain|wizard)\s+([\p{L}'’-]{3,})/giu)) {
    if (/^\p{Lu}\p{Ll}/u.test(role[2])) addNamed(people, role[2], role[1]);
  }
  const tagged = text.replace(/\bRoleplay\s+/gi, 'PNJ: ');
  for (const match of tagged.matchAll(/\b(pnjs?|npcs?|personajes?|objetos?|items?|bot[ií]n|tesoro|recompensas?)\s*[:–—-]\s*([^.;\n]{2,100})/gi)) {
    for (const name of match[2].split(/,|\s+(?:y|and)\s+/i)) {
      const label = name.split(/\s+[-–—(]/)[0].trim();
      if (npcLabel.test(match[1])) addNamed(people, label);
      else addNamed(items, label.replace(/^un[ao]?\s+/i, ''));
    }
  }
}

// El índice se construye una vez al abrir el libro. No se envía al tablero público.
export function indexSceneLinks(guide, sections = [], bestiary = []) {
  const stats = guide.statBlocks || [];
  const catalog = [...stats, ...bestiary.filter(npc => !stats.some(b => mentionsCreature(npc.name, b.title)))
    .map(npc => ({ id: 'srd-' + npc.name, title: npc.name, npc, details: [] }))];
  const people = new Map(), items = new Map(), maps = new Map(), extras = new Map();
  const bySection = new Map(guide.scenes.map(scene => [scene.sectionId || String(scene.id).match(/sec-\d+$/)?.[0], scene]));
  let owner;
  for (const section of sections) {
    const heading = section.heading;
    const current = section.id && bySection.get(section.id);
    const detail = (section.paragraphs || []).join('\n');
    const related = npcLabel.test(heading) || mapLabel.test(heading) || section.type === 'recompensa' || fightLabel.test(heading);
    if (owner && related && !(current && fightLabel.test(heading))) {
      extras.set(owner.id, [...(extras.get(owner.id) || []), heading, detail]);
    }
    if (npcLabel.test(heading)) {
      const name = heading.replace(npcLabel, '').replace(/^[\s:–—-]+/, '');
      if (name && !/,|\s+(?:y|and)\s+/i.test(name)) addNamed(people, name, detail);
      else labels(name ? heading : 'PNJ: ' + detail, people, items);
    }
    if (section.type === 'recompensa') {
      const named = heading.replace(/^(?:objetos?|items?|bot[ií]n|tesoro|recompensas?)\b[\s:–—-]*/i, '');
      if (named) addNamed(items, named, detail);
      else labels(heading + ': ' + detail, people, items);
    }
    if (current && (!related || fightLabel.test(heading) || !owner)) owner = current;
  }
  for (const { page, line } of guide.mapLines || []) {
    for (const match of line.matchAll(mapPattern)) {
      const key = words(match[0]);
      const explicit = pageNumber(line);
      if (!maps.has(key) || mapLabel.test(line) || explicit) {
        maps.set(key, { name: match[0], page: explicit || page, line });
      }
    }
  }
  const indexed = guide.scenes.map(scene => {
    const text = [sceneText(scene), ...(extras.get(scene.id) || [])].join('\n');
    labels(text, people, items);
    return text;
  });
  const encounters = statEncounters(guide.encounterNotes || '', catalog);
  for (const fight of encounters) {
    // Una mención aislada a un villano no debe traer todos sus encuentros.
    const scores = indexed.map(text => encounterScore(text, fight));
    fight.best = scores.reduce((max, score) => Math.max(max, score), 0);
  }
  return { catalog, people, items, maps, extras, encounters };
}

function encounterScore(text, fight) {
  if (matches(text, fight.title)) return fight.members.length + 2;
  const hits = fight.members.map(({ block }) => creatureMatch(text, block.title)).filter(Boolean);
  if (!hits.length) return 0;
  const locations = hits.map(match => match.index);
  const together = hits.length > 1 && Math.max(...locations) - Math.min(...locations) < 400;
  return hits.length + (combatCue.test(words(text)) ? 0.5 : 0) + (together ? 0.25 : 0);
}

export function linkScene(index, scene, { text = sceneText(scene), draft = {}, npcs = [], loot = [] } = {}) {
  const content = [text, ...(index.extras.get(scene.id) || [])].join('\n');
  const people = new Map(), items = new Map(), maps = new Map();
  for (const { name, detail } of [...index.people.values(), ...npcs.map(n => ({ name: n.name, detail: [n.role, n.motivation].filter(Boolean).join(' · ') }))]) {
    if (name && matches(content, name)) addNamed(people, name, detail);
  }
  for (const { name, detail } of [...index.items.values(), ...loot]) {
    if (name && matches(content, name)) addNamed(items, name, detail);
  }
  labels(content, people, items);
  for (const match of content.matchAll(itemPattern)) addNamed(items, match[0]);
  for (const key of items.keys()) {
    if ([...items.keys()].some(other => other.startsWith(key + ' de') || other.startsWith(key + ' modificad'))) items.delete(key);
  }
  for (const match of content.matchAll(mapPattern)) {
    const map = index.maps.get(words(match[0]));
    const after = content.slice(match.index, match.index + 65).split(/[\n;]/)[0];
    addNamed(maps, match[0], map?.line, pageNumber(after) || map?.page);
  }
  for (const map of index.maps.values()) {
    const location = map.line.replace(/^(?:mapa|plano|map)\b\s*(?:[A-Z]?\d+|de la|del|de|of)?[\s:–—.-]*/i, '');
    if (location.length >= 4 && matches(scene.title, location)) addNamed(maps, map.name, map.line, map.page);
  }
  const linked = index.encounters.filter(fight => {
    const score = encounterScore(content, fight);
    return score > 0 && score >= fight.best;
  });
  const selected = new Set(linked.flatMap(fight => fight.members.map(({ block }) => block.id)));
  const blocks = index.catalog.filter(block => draft.creatures?.[block.id] ??
    (selected.has(block.id) || mentionsCreature(content, block.title)));
  for (const block of blocks) {
    if (/humanoid/i.test(block.details[0])) addNamed(people, creatureName(block.title), block.details[0]);
  }
  const encounters = linked.map(fight => ({ ...fight, members: fight.members.filter(({ block }) => blocks.includes(block)) }));
  if (!encounters.length && (fightLabel.test(scene.title) || (!index.encounters.length && combatCue.test(words(content))))) {
    const members = roster(content, blocks).filter(({ block }) => !people.has(words(creatureName(block.title))) ||
      draft.creatures?.[block.id] || content.split(/[.!?;\n]/).some(sentence =>
        mentionsCreature(sentence, block.title) && combatCue.test(words(sentence))));
    encounters.push({ id: 'scene', title: scene.title, detail: '', members });
  }
  return { blocks, people: [...people.values()], items: [...items.values()], maps: [...maps.values()], encounters };
}

export function encounterEnemies(fight, adjustments = {}) {
  return fight.members.flatMap(({ block, amount }) => {
    const npc = block.npc || readCreature(block);
    const count = Number(adjustments[block.id]?.count ?? amount);
    if (!Number.isInteger(count) || count < 1 || count > 100) return [];
    return Array.from({ length: count }, () => ({ ...npc, xp: adjustments[block.id]?.xp ?? npc.xp }));
  });
}

export function sceneTemplate(title, enemies) {
  if (!enemies.length || enemies.length > 20 || enemies.some(npc => !(npc.hp > 0 && npc.ac > 0))) return null;
  const seen = new Map();
  return {
    name: title,
    entries: enemies.map(npc => {
      const number = (seen.get(npc.name) || 0) + 1;
      seen.set(npc.name, number);
      return {
        name: npc.name + (number > 1 ? ' ' + number : ''),
        hp: Number(npc.hp), maxHp: Number(npc.hp), ac: Number(npc.ac), xp: Number(npc.xp) || 0,
        initBonus: Number(npc.bonus) || 0, atkName: npc.atkName || 'Ataque',
        atkBonus: Number(npc.atkBonus) || 0, atkDmg: npc.atkDmg || '1d6',
      };
    }),
  };
}
