import { expect, it } from 'vitest';
import { buildAdventureDmGuide, formatCampaignSections, groupStatBlocks } from './pdfText';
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

it('excluye borradores y notas del tablero compartido', () => {
  const director = { drafts: { scene: { text: 'Borrador', note: 'Secreto' } } };
  const { publicTopics, privateTopics } = splitDmTopics({ director, playerBoard: { sceneText: 'Leído' } });
  expect(privateTopics.director).toEqual(director);
  expect(publicTopics.director).toBeUndefined();
  expect(publicTopics.playerBoard.sceneText).toBe('Leído');
});
