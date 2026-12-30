import { it, expect } from 'vitest';
import { SPELLS, SRD_MONSTERS } from '../data/dndData';
import { evaluateProposal, newSession, reactionCandidates, spellCosts, spend, turnId, turnSpells, undoCombatRequests } from './combatSession';
import { spellRequests } from './combatRequests';
import { attackDamage, opportunityTargets, remainingMovement, turnActions } from './turnOptions';
import { BOARD_SURFACES, movementPath, publicMap, settleTokens, withBoardSurface, visibleOnMap, planMove } from './tactics';
import { phaseTransition, monsterProfile } from './monsterRules';
import { resetEncounterEntries } from './combatRules';
import { createLiveTableSnapshot } from './sessionBoard';
import { damagePool } from './character';
import { resetTurnActions } from '../pages/combat/combatData';

const table = { activeCharacterId:'h',turnId:'t',turns:[{id:'caster'}],round:1 };
const caster = { kind:'hero',id:'caster',charId:'h',tile:0 };
const enemy = { kind:'npc',id:'foe',name:'Ogro',hp:60,maxHp:60,ac:11,init:10,tile:1 };
const hero = { id:'h',level:7,hp:{current:20},stats:{int:16},casting:'int',speed:9,
  classLine:'Mago 7',preparedSpells:[8,10,9],slots:{1:[true],3:[true],4:[true]},pactSlots:[true],pactLevel:4 };
const session = {...newSession(), claims:{h:'d'}};
const proposal = {kind:'spell',hero:'h',device:'d',id:'p',turn:turnId(table),spell:10,level:4,target:{ids:['caster','foe'],pact:true}};
const review = (p,character=hero,actor=caster) => evaluateProposal(session,table,p,[actor,enemy],{h:character},SPELLS);

it('usa el coste de la ruta y su destino real al arrastrar, incluso con trampas',()=>{
  const terrain = { difficult:[1], traps:[1] };
  expect(planMove(0,1,terrain,[0])).toMatchObject({tile:1,cost:3,trap:1});
  expect(planMove(0,1,terrain,[0],true)).toEqual({tile:1,cost:0});
  expect(planMove(0,1,terrain,[0,1])).toBeNull();
  expect(planMove(0,1,{doors:[1]},[0],true)).toBeNull();
  expect(planMove(0,null,terrain,[0],true)).toBeNull();
});

it('impide resolver ataques y conjuros contra un enemigo que acaba de quedar en la niebla',()=>{
  const map = publicMap([caster,enemy],{shared:true,fog:[1]});
  const check = p => evaluateProposal(session,{...table,map},p,[caster,enemy],{h:hero},SPELLS);
  expect(visibleOnMap(map,'caster')).toBe(true);
  expect(visibleOnMap(map,'foe')).toBe(false);
  expect(visibleOnMap(undefined,'foe')).toBe(true);
  expect(visibleOnMap({...map,tokens:[{id:'foe',tile:1}]},'foe')).toBe(false);
  expect(check(proposal).error).toMatch(/visible/);
  expect(check({...proposal,kind:'attack',target:'foe'}).error).toMatch(/visible/);
  expect(check({...proposal,kind:'attack',target:{id:'foe'}}).error).toMatch(/visible/);
  expect(review(proposal).error).toBeUndefined();
});

it('ofrece solo opciones que aún se pueden utilizar',()=>{
  const actor = {...caster, actionUsed:true,conditions:['Agarrado']};
  const spells = turnSpells(hero,actor,SPELLS);
  expect(spells.some(sp=>sp.id===10)).toBe(false);
  expect(spells.some(sp=>sp.id===8)).toBe(true);
  const context = {allies:0,enemies:1,spells:[],tradable:[]};
  expect(turnActions(hero,actor,context)).toEqual(['bonus']);
  expect(turnActions(hero,{...actor,conditions:['Inconsciente']},context)).toEqual([]);
  expect(turnSpells({...hero,hp:{current:0}},caster,SPELLS)).toEqual([]);
  expect(review({...proposal,kind:'move'},hero,actor).error).toMatch(/movimiento/);
});

it('elige ranura ordinaria o de pacto al potenciar y reparte las salvaciones por destinatario',()=>{
  const spell = SPELLS.find(s=>s.id===10);
  expect(spellCosts(hero,spell).map(c=>c.level)).toEqual([3,4,4]);
  const result=review(proposal);
  expect(result.cost).toMatchObject({level:4,pact:true});
  expect(spend(hero,proposal,result)).toMatchObject({slots:hero.slots,pactSlots:[false]});
  const other = review({...proposal,target:{...proposal.target,pact:false}});
  expect(spend(hero,proposal,other)).toMatchObject({slots:{3:[true],4:[false]},pactSlots:[true]});
  const {request,npcChecks} = spellRequests(result,proposal);
  expect(request).toMatchObject({heroes:['h'],kind:'save',sides:20,ability:'des',dc:14});
  expect(JSON.stringify(request)).not.toContain('foe');
  expect(npcChecks).toMatchObject([{target:'foe',ability:'des',dc:14}]);
  expect(review(proposal,{...hero,pactSlots:[false]}).error).toBeTruthy();
  expect(review({...proposal,level:1}).error).toBeTruthy();
  for (const ids of [[],['foe','foe'],['missing']]) expect(review({...proposal,target:{ids}}).error).toBeTruthy();
});

it('el jugador y el DM suman los mismos dados, el crítico solo duplica dados',()=>{
  const weapon = {name:'Daga',dmg:'1d4+3',bonus:5};
  const rogue = {...hero,classLine:'Pícara (Asesina) 7',attacks:[weapon]};
  const actor = {...caster,weaponBonuses:{Daga:'2'},effects:[{name:'Filo',damage:'1d6'}]};
  const live = createLiveTableSnapshot({entries:[actor],round:1,nameOf:()=> 'Luna'}).combatants[0];
  const pool = attackDamage(rogue,actor,weapon,true);
  expect(attackDamage(rogue,live,weapon,true)).toEqual(pool);
  expect(pool.formula).toBe('1d4+3+2+1d6+4d6');
  const rolls = damagePool(pool.formula,true).dice.map(()=>1);
  const attack = {...proposal,kind:'attack',index:0,name:'Daga',natural:20,target:{id:'foe',sneak:true},rolls};
  expect(review(attack,rogue,actor)).toMatchObject({damage:17,critical:true,manual:true});
  expect(review(attack,rogue,{...actor,sneakUsed:true}).error).toBeTruthy();
  expect(review(attack,rogue,{...actor,conditions:['Cegado']}).error).toBeTruthy();
  expect(attackDamage({...hero,classLine:'Bárbaro 9'},{effects:[{name:'Furia'}]},{name:'Gran hacha',dmg:'1d12'}).formula).toBe('1d12+3');
});

it('avisa al salir del alcance, sin repetir la petición ni ofrecer reacciones gastadas',()=>{
  const nearby=opportunityTargets([caster,enemy],{id:'foe',positions:new Map([['caster',0],['foe',1]]),route:{path:[2,3]}});
  const eligible = (state,entries)=>reactionCandidates(state,turnId(table),entries,{h:hero});
  expect(eligible(session,nearby)).toEqual(['h']);
  expect(eligible(session,[{...caster,reactionUsed:true}])).toEqual([]);
  expect(eligible(session,[{...caster,conditions:['Aturdido']}])).toEqual([]);
  expect(eligible({...session,requests:{q:{kind:'reaction',turn:turnId(table),heroes:['h']}}},nearby)).toEqual([]);
  expect(eligible({...session,mode:'manual'},nearby)).toEqual([]);
});

it('deshacer un ataque o un conjuro retira sus solicitudes y conserva las de otros turnos',()=>{
  const requests = {
    'save-p':{id:'save-p',kind:'save'}, 'reaction-r':{id:'reaction-r',kind:'reaction'}, other:{id:'other',kind:'save'},
  };
  const state={...session,requests,reservations:{'save-p':{}},proposals:{q:{id:'q',kind:'pass',request:'reaction-r'}}};
  const next=undoCombatRequests(undoCombatRequests(state,'p'),'r');
  expect(next.requests['save-p'].closed).toBe(true);
  expect(next.requests['reaction-r'].closed).toBe(true);
  expect(next.reservations).toEqual({});
  expect(next.proposals.q.status).toBe('anulada');
  expect(next.requests.other).toEqual(requests.other);
});

it('la propuesta de movimiento en el mapa no gasta todos los metros antes del recorrido',()=>{
  expect(review({...proposal,kind:'move'})).toMatchObject({manual:true,field:null});
  expect(review({...proposal,kind:'move'},hero,{...caster,tile:undefined}).field).toBe('movementUsed');
});

it('cuenta terreno difícil, respeta esquinas y detiene el movimiento en la primera trampa',()=>{
  expect(movementPath(0,13,{doors:[1],walls:[12]})).toBeNull();
  expect(movementPath(0,1,{doors:[1]})).toBeNull();
  expect(movementPath(0,1,{openDoors:[1],difficult:[1]}).cost).toBe(3);
  expect(movementPath(0,2,{walls:[12,13,14],traps:[1]})).toMatchObject({tile:1,trap:1,cost:1.5});
  expect(movementPath(0,2,{},[2])).toBeNull();
  const actor={...caster,movedMeters:3,shieldActive:true,sneakUsed:true};
  expect(remainingMovement(hero,actor)).toBe(6);
  expect(remainingMovement(hero,resetTurnActions(actor))).toBe(9);
  expect(resetTurnActions(actor)).toMatchObject({shieldActive:false,sneakUsed:false});
});

it('el mapa público oculta fichas, puertas, terreno y trampas, sin mover los originales',()=>{
  const terrain={shared:true,enabled:true,fog:[1,2,3],doors:[2],difficult:[3,4],traps:[0,4],walls:[5]};
  const entries=[caster,enemy];
  expect(publicMap(entries,terrain)).toEqual({walls:[5],doors:[],fog:[1,2,3],difficult:[4],tokens:[{id:'caster',tile:0,cover:0}]});
  expect(settleTokens({entries,terrain}).entries).toEqual(entries);
});

it('mantiene los acabados permitidos sin activar ni alterar las tácticas',()=>{
  const terrain={shared:false,enabled:false,walls:[8],doors:[9],fog:[12],traps:[13],difficult:[14]};
  expect(BOARD_SURFACES.map(surface=>surface.value)).toEqual(['stone','forest','dungeon','wood']);
  for (const surface of BOARD_SURFACES.map(option=>option.value)) {
    const next=withBoardSurface(terrain,surface);
    expect(next).toMatchObject({...terrain,surface});
    expect(next.enabled).toBe(false);
    expect(next.walls).toEqual(terrain.walls);
    expect(next.fog).toEqual(terrain.fog);
  }
  expect(withBoardSurface(terrain,'<script>')).toBe(terrain);
  expect(withBoardSurface(undefined,'forest')).toEqual({walls:[],surface:'forest'});
});

it('publica el acabado solo si está permitido y no reubica piezas usando obstáculos ocultos',()=>{
  const hiddenWall={shared:true,walls:[1],fog:[1],surface:'forest'};
  const visibleToken={...caster,tile:4};
  const invalidToken={id:'invalid',kind:'npc',tile:999};
  const shared=publicMap([visibleToken,invalidToken],hiddenWall);
  expect(shared).toEqual({walls:[],fog:[1],surface:'forest',tokens:[{id:'caster',tile:4,cover:0}]});
  expect(publicMap([visibleToken],{...hiddenWall,surface:'neon'})).not.toHaveProperty('surface');
  expect(JSON.stringify(shared)).not.toContain('traps');
});

it('envía el acabado permitido en el snapshot compartido',()=>{
  const snapshot=createLiveTableSnapshot({entries:[caster],activeId:'caster',nameOf:()=> 'Aventurera',
    terrain:{shared:true,surface:'wood',walls:[],fog:[]}});
  expect(snapshot.map.surface).toBe('wood');
  const legacy=createLiveTableSnapshot({entries:[caster],activeId:'caster',nameOf:()=> 'Aventurera',
    terrain:{shared:true,surface:'neon',walls:[],fog:[]}});
  expect(legacy.map).not.toHaveProperty('surface');
});

it('la fase se activa una sola vez, respeta derrotas y se revierte al reiniciar',()=>{
  const boss={...enemy,profile:{phase:50,behavior:'guard',form:'Lobo',reinforcement:'Goblin',reinforcementCount:2}};
  expect(phaseTransition(boss,31,SRD_MONSTERS)).toBeNull();
  expect(phaseTransition(boss,0,SRD_MONSTERS)).toBeNull();
  const {changes,reinforcements}=phaseTransition(boss,30,SRD_MONSTERS);
  expect(reinforcements).toHaveLength(2);
  expect(new Set(reinforcements.map(e=>e.id)).size).toBe(2);
  const changed={...boss,...changes,hp:30};
  expect(changed).toMatchObject({ac:15,atkName:'Mordisco',hp:30});
  expect(phaseTransition({...changed,hp:55},15,SRD_MONSTERS)).toBeNull();
  expect(monsterProfile({...changed,profile:{behavior:'assault'}}).strikes).toBe(2);
  const reset=resetEncounterEntries([changed,...reinforcements]);
  expect(reset).toHaveLength(1);
  expect(reset[0]).toMatchObject({name:'Ogro',ac:11,hp:60});
  expect(reset[0].phaseStarted).toBeUndefined();
});
