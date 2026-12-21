import { expect, it } from 'vitest';
import { buildAdventureDmGuide, formatCampaignSections, readPdfPages } from './pdfText';
import { indexSceneLinks, linkScene, encounterEnemies, sceneTemplate } from './sceneLinks';

const story = 'Escena 1\nGuz ataca junto a tres lobos. Mira el mapa 2.\n\nRoleplay Guz\nEs un guardia.\n\nRecompensas\nUna llave de plata.\n\nEscena 2\nNoke espera a Lyra con la joya. Guz huyó.';
const stats = [
  'Primer encuentro', '', 'Guz nivel 1 y dos lobos polimorfizados', '', 'Se retiran al caer Guz.',
  'Segundo encuentro', '', 'Noke nivel 1', '', 'Level 1 Guz', 'Humanoide mediano, neutral', 'CA 12', 'PG 20', '50 XP',
  'Lobo Polimorfizado', '(Modificado lvl 1)', 'Bestia mediana, neutral', 'CA 15', 'PG 5', '50 PX',
  'Noke Nivel 1', 'Humanoide mediano, neutral', 'CA 10', 'PG 12', '75 XP',
].join('\n');
const guide = buildAdventureDmGuide(story, stats, null, [story, 'Mapa 2: El refugio']);
const index = indexSceneLinks(guide, formatCampaignSections(story).sections, [{ name: 'Lobo', xp: 30 }]);

it('relaciona las escenas con sus PNJ, recompensas, páginas y encuentros sin mezclar lo narrado con las notas', () => {
  const first = linkScene(index, guide.scenes[0]);
  const second = linkScene(index, guide.scenes[1], { npcs: [{ name: 'Lyra', role: 'Exploradora' }], loot: [{ name: 'Joya' }] });
  expect(first.people.map(p => p.name)).toContain('Guz');
  expect(first.maps[0]).toMatchObject({ page: 2 });
  expect(first.items.some(item => item.name.includes('llave'))).toBe(true);
  expect(first.encounters.map(f => f.title)).toEqual(['Primer encuentro']);
  expect(second.encounters.map(f => f.title)).toEqual(['Segundo encuentro']);
  expect(second.people).toContainEqual(expect.objectContaining({ name: 'Lyra', detail: 'Exploradora' }));
  expect(second.maps).toHaveLength(0);
  expect(second.items.map(item => item.name)).toEqual(['Joya']);
  expect(guide.scenes[0].narration).not.toContain('guardia');
});

it('prefiere el número y las fichas del PDF de estadísticas, deja corregir y no cambia el original', () => {
  const [fight] = linkScene(index, guide.scenes[0]).encounters;
  const enemies = encounterEnemies(fight);
  expect(enemies.map(e => e.hp)).toEqual(['20', '5', '5']);
  const wolf = fight.members[1].block.id;
  expect(encounterEnemies(fight, { [wolf]: { count: 1, xp: 90 } }).map(e => Number(e.xp))).toEqual([50, 90]);
  expect(encounterEnemies(fight)).toEqual(enemies);
  const overridden = linkScene(index, guide.scenes[0], { draft: { creatures: { [wolf]: false } } });
  expect(encounterEnemies(overridden.encounters[0])).toHaveLength(1);
  const template = sceneTemplate(fight.title, enemies);
  expect(template.entries[2]).toMatchObject({ hp: 5, maxHp: 5, ac: 15, xp: 50, initBonus: 0 });
  expect(new Set(template.entries.map(e => e.name)).size).toBe(3);
  expect(sceneTemplate('Sin PG', [{ name: 'Oso', ac: 14 }])).toBeNull();
});

it('aprovecha el bestiario para menciones en plural sin confundir PNJ y enemigos', () => {
  const scene = { title: 'Emboscada', narration: 'PNJ: Ana. Atacan 3 x arañas gigantes. Objetos: Sello real. Plano de la torre (pág. 8).' };
  const index = indexSceneLinks({ scenes: [scene] }, [], [{ name: 'Araña Gigante', xp: 200 }]);
  const result = linkScene(index, scene);
  expect(result.maps[0].page).toBe(8);
  expect(result.items[0].name).toBe('Sello real');
  expect(result.people[0].name).toBe('Ana');
  expect(encounterEnemies(result.encounters[0])).toHaveLength(3);
});

it('conserva las páginas en el orden del PDF aunque haya una página sin texto', async () => {
  const pdf = { numPages: 2, getPage: async i => ({ getTextContent: async () => ({ items: i === 2 ? [{ str: 'Mapa 1' }] : [] }) }) };
  const extracted = await readPdfPages(pdf);
  expect(extracted.pageTexts).toEqual(['', 'Mapa 1']);
  expect(buildAdventureDmGuide(extracted.text, '', null, extracted.pageTexts).mapLines).toEqual([{ page: 2, line: 'Mapa 1' }]);
});
