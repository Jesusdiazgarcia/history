import { expect, it, vi } from 'vitest';
import { newSession, turnId, answer, propose, evaluateProposal, spend, rollCheck, logEvent, closeRequest, reactionOpen, resolveDamage, releaseHero, undoReaction, actionCostLabel } from './combatSession';
const table = { turnId:'t', round:1, activeCharacterId:'a', turns:[{ id:'hero-a' }] };
const entries = [{id:'hero-a', charId:'a'}, {id:'hero-b', charId:'b'}, {kind:'npc',id:'enemy',hp:10,ac:12}];
const heroes = {
  a: {id:'a',hp:{current:10},stats:{des:14},attacks:[{name:'Golpe',bonus:3,dmg:'1d6+2'}],
    preparedSpells:['x'],slots:{1:[true,false]},inventory:[{name:'Poción',quantity:2}],resources:[{name:'Inspiración',current:1}]},
  b: {id:'b',hp:{current:8}},
};
const spells = [{id:'x',level:1,time:'1 acción',conc:true,name:'Luz'}];
const s = { ...newSession(), claims:{a:'phone'} };
const attack = { id:'p',hero:'a',device:'phone',turn:turnId(table),kind:'attack',target:'enemy',index:0,name:'Golpe',natural:12,rolls:[4] };
const review = (p, session=s, actors=entries) => evaluateProposal(session,table,p,actors,heroes,spells,'cerca');
it('aplica las mismas defensas en Mesa y en una tirada rápida con Envenenador', () => {
  const target = { ...entries[2], profile: { resist: ['Veneno'] } };
  const result = { ...review(attack), target, damageType: 'Veneno' };
  expect(resolveDamage(result).damage).toBe(3);
  const hero = { ...heroes.a, traits: [{ featId: 'envenenador' }] };
  expect(resolveDamage({ ...result, hero }).damage).toBe(6);
  expect(resolveDamage({ ...result, hero }, {damage:'8'}).damage).toBe(8);
});
it('reconoce los dados que faltan por condición sin aceptar caras inválidas o un crítico natural incompleto', () => {
  const actors = [entries[0], {...entries[2], distance:'cerca', conditions:['Paralizado']}];
  expect(review(attack,s,actors).missingCriticalDice).toEqual([6]);
  expect(review({...attack,rolls:[7]},s,actors).missingCriticalDice).toBeFalsy();
  expect(review({...attack,natural:20},s,actors).missingCriticalDice).toBeFalsy();
  expect(review({...attack,natural:2},s,actors).critical).toBe(false);
});
it('muestra el coste de acción que corresponde al tiempo de cada conjuro', () => {
  expect(actionCostLabel('spell', { time: '1 acción' })).toBe('Acción principal');
  expect(actionCostLabel('spell', { time: '1 acción adicional' })).toBe('Acción adicional');
  expect(actionCostLabel('spell', { time: '1 bonus action' })).toBe('Acción adicional');
});
it('al liberar una ficha cancela sus pendientes y permite actuar al nuevo jugador', () => {
  const session = { ...s, proposals: {
    p:attack, r:{...attack,id:'r',kind:'reaction'}, b:{...attack,id:'b',hero:'b'},
    done:{...attack,id:'done',status:'aprobada'},
  }, reservations:{ p:{}, r:{}, b:{} } };
  const next = releaseHero(session,'a');
  expect(next.claims.a).toBe('');
  expect(next.reservations).toEqual({b:{}});
  expect(next.proposals.r.status).toBe('anulada');
  expect(next.proposals.done.status).toBe('aprobada');
  expect(next.proposals.b).toBe(session.proposals.b);
  const retry = {...attack,id:'retry',device:'new'};
  expect(propose({...next,claims:{a:'new'}},table,retry).proposals.retry).toEqual(retry);
});

it('deshacer una reacción permite responder otra vez sin cambiar otras respuestas ni reabrir solicitudes cerradas', () => {
  const req = {id:'r',kind:'reaction',turn:attack.turn,heroes:['a','b'],
    answers:{a:{proposalId:'p'},b:{proposalId:'other'}}};
  const p = {...attack,kind:'reaction',request:'r',status:'aprobada'};
  const session = {...s,requests:{r:req},proposals:{p},reservations:{r:{token:'close'}}};
  const next = undoReaction(session,'p');
  expect(next.requests.r.answers).toEqual({b:req.answers.b});
  expect(next.reservations.r).toBeUndefined();
  expect(next.proposals.p.status).toBe('deshecha');
  const retry = {...attack,id:'retry',kind:'reaction',request:'r'};
  expect(propose(next,table,retry).proposals.retry).toEqual(retry);
  const closed = closeRequest(session,req);
  expect(undoReaction(closed,'p')).toBe(closed);
});
it('acepta una única propuesta de la ficha vinculada por turno pendiente', () => {
  const next = propose(s,table,attack);
  expect(next.proposals.p).toEqual(attack);
  expect(propose(next,table,{...attack,id:'reintento'})).toBe(next);
  expect(propose(s,table,{...attack,device:'otra'})).toBe(s);
  expect(propose(s,{...table,turnId:'next'},attack)).toBe(s);
  expect(propose({...s,mode:'manual'},table,attack).proposals).toEqual({});
});
it('revalida objetivo, acción, turno, dados y cobertura en la mesa del DM', () => {
  expect(review(attack)).toMatchObject({total:15,hit:true,damage:6});
  expect(review(attack,s,entries.map(e=>({...e,cover:5}))).hit).toBe(false);
  expect(review(attack,s,entries.map(e=>({...e,actionUsed:true}))).error).toBeTruthy();
  expect(review({...attack,turn:'prev'}).error).toBeTruthy();
  expect(review({...attack,status:'aprobada'}).error).toBeTruthy();
  expect(review({...attack,target:'missing'}).error).toBeTruthy();
  expect(review({...attack,rolls:[100]})).toMatchObject({manual:true,damage:0});
  expect(review({...attack,natural:20,rolls:[5,6]}).damage).toBe(13);
});
it('conserva una sola respuesta y rechaza tiradas ajenas o cerradas', () => {
  const a = {...s, requests:{r:{heroes:['a'],answers:{}}}};
  const b = answer(a,'r','a',{total:15});
  expect(b.requests.r.answers.a.total).toBe(15);
  expect(answer(b,'r','a',{total:12})).toBe(b);
  expect(answer(a,'r','b',{})).toBe(a);
  expect(answer(a,'cerrada','a',{})).toBe(a);
});
it('aplica ventaja de iniciativa y permite dados personalizados',async () => {
  const roll = vi.fn().mockResolvedValueOnce({rolls:[3,17]}).mockResolvedValueOnce({rolls:[5]});
  expect(await rollCheck({kind:'initiative',advantage:['a']},heroes.a,roll)).toMatchObject({total:19});
  expect(await rollCheck({kind:'custom',sides:6,bonus:1},heroes.a,roll)).toMatchObject({total:6});
  expect(roll.mock.calls[1][0].dice).toEqual([6]);
});
it('aplica agotamiento al total del d20 y conserva los críticos naturales', async () => {
  const exhausted={...heroes.a,exhaustion:2,stats:{...heroes.a.stats,con:10}};
  const roll=vi.fn().mockResolvedValue({rolls:[14]});
  expect(await rollCheck({kind:'save',ability:'con'},exhausted,roll)).toMatchObject({natural:14,total:10});
  const attackResult=evaluateProposal(s,table,{...attack,natural:12},entries,{...heroes,a:exhausted},spells,'cerca');
  expect(attackResult).toMatchObject({total:11,hit:false,critical:false});
  const critical=evaluateProposal(s,table,{...attack,natural:20},entries,{...heroes,a:exhausted},spells,'cerca');
  expect(critical).toMatchObject({total:19,hit:true,critical:true});
});
it('las reacciones requieren una invitación vigente', () => {
  const p={...attack,kind:'reaction',request:'r'};
  expect(review(p).error).toBeTruthy();
  const req={kind:'reaction',turn:attack.turn,heroes:['a'],answers:{}};
  const session={...s,requests:{r:req}};
  expect(review(p,session).field).toBe('reactionUsed');
  expect(review(p,answer(session,'r','a',{})).error).toBeTruthy();
});
it('consume espacio y mantiene la concentración solo al aplicar', () => {
  const p={...attack,kind:'spell',spell:'x'};
  const result=review(p);
  expect(result.manual).toBe(true);
  expect(spend(heroes.a,p,result)).toMatchObject({slots:{1:[false,false]},concentration:'Luz'});
  expect(heroes.a.slots[1][0]).toBe(true);
});
it('muestra y consume la misma ranura superior y respeta las de pacto', () => {
  const p = { ...attack, kind: 'spell', spell: 'x', level: 3 };
  const hero = { ...heroes.a, slots: { 1: [false], 3: [true] }, pactLevel: 3, pactSlots: [true] };
  const check = h => evaluateProposal(s, table, p, entries, { a: h }, spells, 'cerca');
  const ordinary = check(hero);
  expect(ordinary.cost).toEqual({ level: 3, pact: false, label: '1 ranura de nivel 3' });
  const cast = spend(hero, p, ordinary);
  expect(cast).toMatchObject({ slots: { 3: [false] }, pactSlots: [true] });
  expect(spend(cast, p, ordinary)).toBe(cast);
  const pact = check(cast);
  expect(pact.cost).toEqual({ level: 3, pact: true, label: '1 ranura de pacto de nivel 3' });
  expect(spend(cast, p, pact).pactSlots).toEqual([false]);
  expect(check(heroes.a).error).toMatch(/Cambió/);
});

it('un truco muestra el coste cero y deja las ranuras intactas', () => {
  const p = { ...attack, kind: 'spell', spell: 'x', level: 0 };
  const result = evaluateProposal(s, table, p, entries, heroes, [{ ...spells[0], level: 0 }], 'cerca');
  expect(result.cost.label).toContain('sin coste');
  expect(spend(heroes.a, p, result).slots).toEqual(heroes.a.slots);
});
it('entrega una unidad y descuenta una inspiración', () => {
  const p={...attack,kind:'trade',ally:'b',name:'Poción'};
  expect(spend(heroes.a,p,review(p)).inventory[0].quantity).toBe(1);
  const inspire={...p,kind:'inspire'};
  expect(spend(heroes.a,inspire,review(inspire)).resources[0].current).toBe(0);
});
it('la crónica no repite eventos', () => {
  const event={id:'a',text:'Turno'};
  expect(logEvent(logEvent(s,event),event).log).toEqual([event]);
});

it('permite responder mientras se revisa una acción y bloquea finalizar hasta cerrar', () => {
  const req = { id:'r', kind:'reaction', heroes:['a'], turn:attack.turn, answers:{} };
  const session = { ...s, requests:{r:req} };
  const end = { ...attack, kind:'end' };
  expect(reactionOpen(session,table)).toBe(true);
  expect(propose(session,table,end)).toBe(session);
  expect(review(end,session).error).toBeTruthy();
  const pending = propose(session,table,attack);
  const pass = { ...attack, id:'pass', kind:'pass', request:'r' };
  const both = propose(pending,table,pass);
  expect(both.proposals.pass).toEqual(pass);
  expect(propose(both,table,{...pass,id:'again'})).toBe(both);
  const closed = closeRequest({...both,reservations:{pass:{token:'t'}}},req);
  expect(closed.reservations).toEqual({});
  expect(closed.proposals.pass.status).toBe('anulada');
  expect(closed.proposals.p).toEqual(attack);
  expect(reactionOpen(closed,table)).toBe(false);
  expect(review(end,closed).error).toBeUndefined();
});

it('recupera el daño real al corregir un fallo y descarta el daño al marcar fallo', () => {
  const miss = review({...attack,natural:2});
  expect(resolveDamage(miss)).toEqual({hit:false,damage:0});
  expect(resolveDamage(miss,{hit:true})).toEqual({hit:true,damage:6});
  expect(resolveDamage(review(attack),{hit:false,damage:100}).damage).toBe(0);
  expect(resolveDamage(miss,{hit:true,damage:''}).error).toBeTruthy();
});

it('exige confirmación de daño cuando la condición del objetivo convierte el impacto en crítico', () => {
  const actors = entries.map(e => ({...e,distance:'cerca',conditions:e.id===attack.target ? ['Paralizado'] : []}));
  expect(review(attack,s,entries.map(e=>({...e,conditions:['Paralizado']}))).error).toBe('No puede actuar');
  const critical = review(attack,s,actors);
  expect(critical).toMatchObject({critical:true,needsDamage:true,manual:true});
  expect(resolveDamage(critical).error).toBeTruthy();
  expect(resolveDamage(critical,{damage:'11'}).damage).toBe(11);
  expect(resolveDamage(critical,{damage:'0'}).damage).toBe(0);
});
