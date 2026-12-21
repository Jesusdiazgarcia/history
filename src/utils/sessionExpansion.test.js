import { expect, it } from 'vitest';
import { campaignRecap, campaignStats } from './campaignStats';
import { combatSnapshot, reverseCombatOperation } from './combatIntegrity';
import { evaluateProposal, newSession, spend, turnId } from './combatSession';
import { applyReward, combineRewards, pendingXp, trackParticipation } from './encounterRewards';
import { buildAdventureDmGuide } from './pdfText';
import { mentionsCreature, readCreature } from './sceneGuide';
import { openMailbox, readLetter, seal, blindRoll } from './whispers';

it('sugiere fichas por nombre sin confundir palabras ni tildes', () => {
  expect(mentionsCreature('Los lobos aúllan', 'Lobo (gris)')).toBe(true);
  expect(mentionsCreature('Aparecen Guz y Noke.', 'Level 1 Guz')).toBe(true);
  expect(mentionsCreature('Aparecen Guz y Noke.', 'Noke Nivel 1')).toBe(true);
  expect(mentionsCreature('Los lobos huyen.', 'Lobo Polimorfizado (Modificado lvl 1)')).toBe(true);
  expect(mentionsCreature('Un logro', 'Ogro')).toBe(false);
  expect(mentionsCreature('El dragon', 'Dragón')).toBe(true);
});

it('separa fragmentos para narrar y notas privadas en escenas numeradas', () => {
  const { scenes } = buildAdventureDmGuide('Escena 1:\nLa entrada.\n\nLeer en voz alta: Escuchas pasos. Para el DM: Trampa.\nNOTAS DEL DM\nHay un cofre.\nSala 2:\nLa salida.', '');
  expect(scenes).toHaveLength(2);
  expect(scenes[0].passages).toEqual(['La entrada.', 'Escuchas pasos.']);
  expect(scenes[0].notes).toEqual(['Para el DM: Trampa.', 'Hay un cofre.']);
});

it('lee estadísticas en español o inglés dejando ausencias para el DM', () => {
  expect(readCreature({ title: 'Araña', details: ['CA 12', 'Puntos de golpe 20', '450 PX', '+4 a impactar. Impacto: 6 (1d8 + 2)'] }))
    .toMatchObject({ ac:'12', hp:'20', xp:'450', atkBonus:'4', atkDmg:'1d8+2' });
  expect(readCreature({ title: 'Lobo', details: ['+3 para golpear. Golpea 4 (1d6 + 1)'] }))
    .toMatchObject({ atkBonus:'3', atkDmg:'1d6+1' });
  expect(readCreature({ title: 'Ogre', details: ['Armor Class 11', 'Hit Points 59', '(1,200 XP)'] }))
    .toMatchObject({ ac:'11', hp:'59', xp:'1200', atkDmg:'' });
});

it('separa notas de interpretación y usa el ataque de arma en vez del bono del conjuro', () => {
  const { scenes } = buildAdventureDmGuide('Escena 1\nAnte la torre.\nROLEPLAY NOKE\nOculta un dragón.', '');
  expect(scenes[0].passages).toEqual(['Ante la torre.']);
  expect(scenes[0].notes).toContain('Oculta un dragón.');
  const npc = readCreature({ title:'Mago', details:['Conjuros +5 para golpear', 'Acciones', 'Daga +4 al golpear. Golpea: 4 (1d4 + 2)'] });
  expect(npc).toMatchObject({ atkBonus:'4', atkDmg:'1d4+2' });
});

it('preserva asistentes y recompensas previas sin incluir aliados o decorado', () => {
  const tracked = trackParticipation({ encounterId:'e', participants:['a'] }, new Set(['a','b']), 'ignored');
  expect(tracked).toEqual({ encounterId:'e', participants:['a','b'] });
  expect(pendingXp(['enemy','ally','neutral','scenery','summon'].map(side => ({ kind:'npc', hp:0, side, xp:25 })))).toBe(25);
  const [row] = combineRewards([{ id:'a', xp:25 }], [{ id:'a', xp:0, po:3, milestone:true }]);
  expect(applyReward({ exp:2, coins:{po:1} }, row)).toMatchObject({ exp:27, coins:{po:4}, milestones:1 });
});

it('deshace el reparto y recupera los metadatos de participación', () => {
  const initial = { entries:[], activeId:null, round:1, log:[] };
  const granted = { ...initial, encounterId:'e', participants:['a'], granted:[{ id:'a', xp:5 }] };
  const before = combatSnapshot(initial, [{ id:'a', exp:0 }]);
  const after = combatSnapshot(granted, [{ id:'a', exp:5 }]);
  const reversed = reverseCombatOperation({ before, after }, granted, after.characters);
  expect(reversed.encounter.granted).toBeUndefined();
  expect(reversed.updates[0].exp).toBe(0);
  expect(reverseCombatOperation({ before:after, after:before }, initial, before.characters).encounter).toMatchObject(granted);
});

it('conserva las tiradas de daño sin contar dos críticos por impacto, incluso en historiales anteriores', () => {
  const attack = { characterId: 'a', kind: 'crit', label: 'Espada' };
  const damage = { ...attack, label: 'Daño (CRÍTICO): Espada' };
  expect(campaignStats([], [attack, damage, attack, { ...damage, kind: 'damage' }], 'a'))
    .toMatchObject({ rolls: 4, critical: 2 });
});

it('filtra crónica, premios y logros por ficha y descarta duplicados', () => {
  const event = { id:'1', rows:[{ id:'a', po:3 }, { id:'b', po:8 }], outcome:'Resolución pacífica', round:2 };
  const stats = campaignStats([event,event], [{characterId:'b', kind:'crit'}], 'a');
  expect(stats).toMatchObject({ count:1, wins:0, gold:3, rolls:0 });
  expect(stats.badges.map(b => b.name)).toContain('Diplomacia');
  expect(campaignRecap(stats)).toContain('3 PO');
  expect(campaignStats([event], []).gold).toBe(11);
});

it('cifra susurros fuera del registro y vincula la lectura al contexto', async () => {
  const box = await openMailbox();
  const cipher = await seal(box.address, 'Pista secreta', 's/a');
  expect(await readLetter(box.privateKey, cipher, 's/a')).toBe('Pista secreta');
  await expect(readLetter(box.privateKey, cipher, 's/b')).rejects.toThrow();
  expect(box.privateKey.extractable).toBe(false);
  expect(blindRoll()).toBeGreaterThanOrEqual(1);
  expect(blindRoll()).toBeLessThanOrEqual(20);
});

const table = { turnId:'t', activeCharacterId:'a', turns:[] };
const heroes = { a:{ id:'a', hp:{current:5}, coins:{po:4}, preparedSpells:['x'], slots:{1:[false],2:[true]} }, b:{id:'b'} };
const review = (p, roster = heroes) => evaluateProposal({ ...newSession(), claims:{a:'d'} }, table,
  { hero:'a', device:'d', turn:turnId(table), ...p }, [{charId:'a'},{charId:'b'}], roster, [{id:'x', level:1, name:'Luz'}]);
it('impide transferencias sin fondos y descuenta el oro aprobado', () => {
  const p = { kind:'trade', ally:'b', gold:3, name:'3 PO' };
  expect(spend(heroes.a, p, review(p)).coins.po).toBe(1);
  expect(review({ ...p, gold:5, name:'5 PO' }).error).toBeTruthy();
  expect(review({ ...p, gold:-1, name:'-1 PO' }).error).toBeTruthy();
});
it('solo gasta un espacio superior si coincide con la propuesta', () => {
  const p = { kind:'spell', spell:'x', level:2 };
  expect(spend(heroes.a, p, review(p)).slots[2]).toEqual([false]);
  expect(review({ ...p, level:1 }).error).toBeTruthy();
  const pact = { ...heroes.a, slots:{}, pactSlots:[true], pactLevel:2 };
  expect(spend(pact, p, review(p))).toBe(pact);
  expect(spend(pact, p, review(p, { ...heroes, a:pact }))).toMatchObject({ slots:{}, pactSlots:[false] });
});
