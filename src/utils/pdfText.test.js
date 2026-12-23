import { expect, it } from 'vitest';
import {
  applySceneClassificationOverrides,
  buildAdventureDmGuide,
  formatCampaignSections,
  groupStatBlocks,
  sceneOverrideKey,
} from './pdfText';
import { reconcileDmTopics, splitDmTopics } from './dmTopicState';

it('separa fichas con títulos partidos y conserva las instrucciones del encuentro', () => {
  const stats = [
    'Primer encuentro', 'Los lobos huyen.', 'Level 1 Guz', 'Humanoide mediano, neutral', 'CA 12', 'PG 20',
    'Lobo Polimorfizado', '(Modificado lvl 1)', '', 'Bestia mediana, neutral', 'Clase de Armadura 15', 'PG 5',
    'Noke Nivel 1', 'Humanoide mediano, neutral', 'CA 12', 'PG 15',
    'Dragón-cama', 'Reducido', 'Dragón mediano, neutral', 'Clase de Armadura 16', 'PG 16',
    'Cada', 'criatura en esa área debe realizar un lanzamiento de', 'salvación.',
  ].join('\n');
  const guide = buildAdventureDmGuide('', stats);
  expect(guide.encounterNotes).toContain('Los lobos huyen.');
  expect(guide.statBlocks.map(b => b.title)).toEqual(['Level 1 Guz', 'Lobo Polimorfizado (Modificado lvl 1)', 'Noke Nivel 1', 'Dragón-cama Reducido']);
  expect(guide.statBlocks.map(b => b.details.find(d => d.startsWith('PG')))).toEqual(['PG 20', 'PG 5', 'PG 15', 'PG 16']);
  expect(guide.statBlocks.at(-1).details).toContain('criatura en esa área debe realizar un lanzamiento de');
});

it('genera identificadores estables para secciones, escenas y recompensas', () => {
  const text = '1. Entrada\nLa puerta se abre.\n\nRecompensas\nOro.';
  const first = formatCampaignSections(text);
  const second = formatCampaignSections(text);
  expect(first.sections.map(section => section.id)).toEqual(['sec-1', 'sec-2']);
  expect(second.sections.map(section => section.id)).toEqual(first.sections.map(section => section.id));

  const guide = buildAdventureDmGuide(text, '');
  expect(guide.scenes.map(scene => scene.id)).toEqual(['scene-0-sec-1']);
  expect(guide.rewards.map(reward => reward.id)).toEqual(['sec-2']);
});

it('separa instrucciones, créditos y secretos del extracto y conserva identificadores', () => {
  const text = 'INSTRUCCIONES\nPreparar la mesa.\nESCENA 1\nLa puerta se abre.\nSolo DM: trampa.\nCREDITS AND ACKNOWLEDGMENTS\nAutor.';
  const guide = buildAdventureDmGuide(text, '', { scenes: [{ title: 'ESCENA 1', id: 'original' }] });
  expect(guide.scenes).toHaveLength(1);
  expect(guide.scenes[0]).toMatchObject({ id: 'original', passages: ['La puerta se abre.'], notes: ['Solo DM: trampa.'] });
});

it('no recorta aventuras largas ni pierde frases al dividir la lectura', () => {
  const paragraph = 'Entran en el bosque. '.repeat(80).trim();
  const text = Array.from({ length: 155 }, (_, i) => 'ESCENA ' + i + '\n' + paragraph).join('\n');
  const { scenes } = buildAdventureDmGuide(text, '');
  expect(scenes).toHaveLength(155);
  expect(scenes[154].passages.join(' ')).toBe(paragraph);
  expect(scenes[154].passages.every(part => part.length <= 480)).toBe(true);
});

it('combina una publicación pendiente con notas remotas sin perder cambios', () => {
  const base = { playerBoard: { sceneText: 'Inicial' }, director: { note: 'A' } };
  const value = { ...base, playerBoard: { sceneText: 'Nueva' } };
  const remote = { ...base, director: { note: 'B' } };
  const merged = reconcileDmTopics({ status: 'pending', base, value }, remote);
  expect(merged.conflicts).toEqual([]);
  expect(merged.value).toEqual({ playerBoard: value.playerBoard, director: remote.director });
});

it('requiere elegir si dos ediciones afectan al mismo campo o falta la base', () => {
  const base = { director: { note: 'Antes' } };
  const value = { director: { note: 'Local' } };
  const remote = { director: { note: 'Remota' }, extra: 1 };
  const merged = reconcileDmTopics({ status: 'pending', base, value }, remote);
  expect(merged.conflicts).toEqual(['director.note']);
  expect(merged.value).toEqual({ ...value, extra: 1 });
  expect(merged.alternative).toEqual(remote);
  expect(reconcileDmTopics({ status: 'pending', value }, remote).conflicts).toEqual(['legacy']);
});

it('conserva los párrafos y distingue escenas, notas y recompensas', () => {
  const guide = buildAdventureDmGuide('EL BOSQUE\n\n1. Entrada\nUna som-\nbra.\n\nSecreto.\n2. Salida\nUna luz.\nRecompensas\nOro.', '');
  expect(guide.scenes.map(s => s.title)).toEqual(['1. Entrada', '2. Salida']);
  expect(guide.scenes[0]).toMatchObject({ narration: 'Una sombra.', notes: ['Secreto.'] });
  expect(guide.rewards).toHaveLength(1);
});

it('mantiene atributos y acciones con su criatura', () => {
  const guide = buildAdventureDmGuide('', 'LOBO\nCA 12\nFUE DES CON INT SAB CAR\n12 13 14 8 9 7\nACCIONES\nMordisco.\nOGRO\nCA 11');
  expect(guide.statBlocks.map(b => b.title)).toEqual(['LOBO', 'OGRO']);
  expect(guide.statBlocks[0].details).toContain('Mordisco.');
  expect(groupStatBlocks(guide.statBlocks)).toEqual(guide.statBlocks);
});

it('mantiene privado un bloque SOLO DM aunque haya líneas en blanco o un encabezado inferido', () => {
  const text = 'ESCENA 1\nLeer en voz alta: Luces.\n\nSOLO DM\n\nEl alcalde es el traidor\n\nAbrirá la puerta mañana.';
  const { sections } = formatCampaignSections(text, [text]);
  expect(sections.some(section => section.heading === 'El alcalde es el traidor')).toBe(false);
  const guide = buildAdventureDmGuide(text, '', null, [text]);
  expect(guide.scenes.map(scene => scene.title)).toEqual(['ESCENA 1']);
  expect(guide.scenes[0].passages).toEqual(['Luces.']);
  expect(guide.scenes[0].passages.join(' ')).not.toMatch(/alcalde|Abrirá/);
  expect(guide.scenes[0].notes.join(' ')).toMatch(/El alcalde es el traidor/);
  expect(guide.scenes[0].notes.join(' ')).toMatch(/Abrirá la puerta mañana/);
  const secretParts = guide.scenes[0].reading.filter(part => /alcalde|Abrirá/.test(part.text));
  expect(secretParts.length).toBeGreaterThan(0);
  expect(secretParts.every(part => part.kind === 'Solo DM')).toBe(true);
});

it('conserva la privacidad tras un salto de página y vuelve a leer en una escena pública explícita', () => {
  const pages = [
    'ESCENA 1\nLeer en voz alta: Luces.\n\nSOLO DM\n\nEl alcalde es el traidor',
    'Abrirá la puerta mañana.\n\nESCENA 2\nLa plaza amanece tranquila.',
  ];
  const guide = buildAdventureDmGuide(pages.join('\n\n'), '', null, pages);
  expect(guide.scenes.map(scene => scene.title)).toEqual(['ESCENA 1', 'ESCENA 2']);
  expect(guide.scenes[0].passages).toEqual(['Luces.']);
  expect(guide.scenes[0].notes.join(' ')).toMatch(/traidor[\s\S]*Abrirá/);
  expect(guide.scenes[1].passages).toEqual(['La plaza amanece tranquila.']);
  expect(guide.scenes[1].notes.join(' ')).not.toMatch(/alcalde|Abrirá|traidor/);
});

it('usa un título neutro cuando todo el bloque inicial es privado y conserva el título privado para el DM', () => {
  const text = 'SOLO DM\n\nEl alcalde es el traidor\n\nAbrirá la puerta mañana.';
  const guide = buildAdventureDmGuide(text, '', null, [text]);
  expect(guide.scenes).toHaveLength(1);
  expect(guide.scenes[0].title).not.toMatch(/alcalde|traidor/);
  expect(guide.scenes[0].passages).toEqual([]);
  expect(guide.scenes[0].privateTitle).toContain('El alcalde es el traidor');
  expect(guide.scenes[0].notes.join(' ')).toMatch(/Abrirá la puerta mañana/);
});

it('conserva encabezados y frases cortas del texto real sin perder secciones', () => {
  const text = 'Grandes opciones\n\nSi los jugadores recuperan la varita, se vuelve inmediatamente\nobvio que está dañada.\n\nAsí no...\n\nUna party sigilosa puede robar la varita.';
  const { sections } = formatCampaignSections(text);
  expect(sections.map(section => section.heading)).toContain('Grandes opciones');
  expect(sections.flatMap(section => section.paragraphs).join(' ')).toMatch(/Si los jugadores recuperan la varita/);
  expect(sections.flatMap(section => section.paragraphs).join(' ')).toMatch(/Así no\.\.\./);
  expect(sections.every(section => Number.isInteger(section.order))).toBe(true);
});

it('no convierte un documento cualquiera en ficha de monstruo', () => {
  const guide = buildAdventureDmGuide('Escena 1\nUna mañana cualquiera.', 'Mis recetas de cocina\nPrepara una tarta.');
  expect(guide.statBlocks).toEqual([]);
  expect(guide.encounterNotes).toBe('');
  expect(guide.unclassifiedNotes).toMatch(/Mis recetas de cocina/);
});

it('conserva apuntes de encuentro sin contarlos como monstruos', () => {
  const guide = buildAdventureDmGuide('Escena 1\nTexto.', 'Primer encuentro\nLos lobos huyen si uno cae.');
  expect(guide.statBlocks).toEqual([]);
  expect(guide.encounterNotes).toMatch(/Los lobos huyen/);
});

it('reconoce señales de ficha en inglés y conserva seis criaturas con títulos partidos', () => {
  const english = buildAdventureDmGuide('', [
    'Goblin', 'Small humanoid (goblinoid), neutral evil', 'Armor Class 15', 'Hit Points 7',
    'STR DEX CON INT WIS CHA', 'Actions', 'Scimitar melee weapon attack: +4 to hit.',
  ].join('\n'));
  expect(english.statBlocks.map(block => block.title)).toEqual(['Goblin']);
  expect(english.statBlocks[0].details).toEqual(expect.arrayContaining(['Armor Class 15', 'Hit Points 7', 'Actions']));

  const stats = [
    'Encuentros para 3 nivel 1', 'Primer encuentro', 'Los lobos huyen.',
    'Level 1 Guz', 'Humanoide mediano, neutral', 'Clase de Armadura 12', 'Puntos de Golpe 20',
    'FUE DES CON INT SAB CAR', 'Acciones', 'Vieja Hacha +3 para golpear.',
    'Lobo Polimorfizado', '(Modificado lvl 1)', 'Bestia mediana, neutral', 'Clase de Armadura 15',
    'Puntos de Golpe 5', 'FUE DES CON INT SAB CAR', 'Acciones', 'Mordedura +3 para golpear.',
    'Oso Negro', 'Polimorfizado', 'Bestia mediana, neutral', 'Clase de Armadura 11',
    'Puntos de Golpe 22', 'FUE DES CON INT SAB CAR', 'Acciones', 'Mordisco +3 para golpear.',
    'Simio Polimorfizado', 'Bestia mediana, neutral', 'Clase de Armadura 12', 'Puntos de Golpe 10',
    'FUE DES CON INT SAB CAR', 'Acciones', 'Espada corta +4 para golpear.',
    'Noke Nivel 1', 'Humanoide mediano, neutral', 'Clase de Armadura 12', 'Puntos de Golpe 15',
    'FUE DES CON INT SAB CAR', 'Acciones', 'Daga +4 para golpear.',
    'Dragón-cama', 'Reducido', 'Dragón mediano, neutral', 'Clase de Armadura 16', 'Puntos de Golpe 16',
    'FUE DES CON INT SAB CAR', 'Actions', 'Mordisco +4 para golpear.',
  ].join('\n');
  const guide = buildAdventureDmGuide('', stats);
  expect(guide.statBlocks.map(block => block.title)).toEqual([
    'Level 1 Guz', 'Lobo Polimorfizado (Modificado lvl 1)', 'Oso Negro Polimorfizado',
    'Simio Polimorfizado', 'Noke Nivel 1', 'Dragón-cama Reducido',
  ]);
  expect(guide.encounterNotes).toContain('Los lobos huyen.');
  expect(guide.statBlocks[5].details).toContain('Mordisco +4 para golpear.');
});

it('no copia un encabezado de aviso privado en privateTitle cuando el bloque inicial es solo para el DM', () => {
  const text = 'Notas del DM\n\nEl alcalde es el traidor.';
  const guide = buildAdventureDmGuide(text, '', null, [text]);
  expect(guide.scenes).toHaveLength(1);
  expect(guide.scenes[0]).toMatchObject({
    title: 'Notas privadas del DM',
    privateOnly: true,
    passages: [],
  });
  expect(guide.scenes[0].privateTitle).toBeUndefined();
  expect(guide.scenes[0].notes.join(' ')).toMatch(/El alcalde es el traidor/);
});

it('no reutiliza el id de otra escena cuando ambas carecen de privateTitle', () => {
  const text = 'ESCENA 1\nEntrada.\n\nESCENA 2\nPlaza.';
  const previous = {
    scenes: [
      { id: 'id-uno', title: 'ESCENA 1' },
      { id: 'id-otra', title: 'OTRA ESCENA' },
    ],
  };
  const guide = buildAdventureDmGuide(text, '', previous, [text]);
  expect(guide.scenes.map(scene => scene.id)).toEqual(['id-uno', 'scene-1-sec-2']);
});

it('excluye borradores y notas del tablero compartido', () => {
  const director = { drafts: { scene: { text: 'Borrador', note: 'Secreto' } } };
  const { publicTopics, privateTopics } = splitDmTopics({ director, playerBoard: { sceneText: 'Leído' } });
  expect(privateTopics.director).toEqual(director);
  expect(publicTopics.director).toBeUndefined();
  expect(publicTopics.playerBoard.sceneText).toBe('Leído');
});

it('conserva la clasificación manual de escenas con una clave estable independiente del orden', () => {
  const scene = {
    id: 'scene-2-sec-3',
    sectionId: 'sec-3',
    title: 'La biblioteca',
    narration: 'Polvo y tomos antiguos.',
    passages: ['Polvo y tomos antiguos.'],
    notes: [],
  };
  const key = sceneOverrideKey(scene);
  const moved = { ...scene, id: 'scene-5-sec-8', sectionId: 'sec-8' };
  expect(sceneOverrideKey(moved)).toBe(key);

  const [asPrivate] = applySceneClassificationOverrides([moved], { [key]: 'private' });
  expect(asPrivate).toMatchObject({
    title: 'Notas privadas del DM',
    privateTitle: 'La biblioteca',
    privateOnly: true,
    passages: [],
    classificationOverride: 'private',
  });
  expect(asPrivate.notes).toContain('Polvo y tomos antiguos.');

  const [asIgnored] = applySceneClassificationOverrides([moved], { [key]: 'ignore' });
  expect(asIgnored.ignored).toBe(true);
});
