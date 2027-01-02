import { expect, it } from 'vitest';
import { normalizeCharacter, decodeCharacterCode, encodeCharacterCode } from './importCharacter';
import { createCampaignBackup, withCampaignPdfs, normalizeCampaignBackup, preparePdfRestore } from './campaignBackup';
import { createLiveTableSnapshot } from './sessionBoard';
import { newSession, turnId, evaluateProposal, quickAttackCost, spend } from './combatSession';
import { attackDamage, turnActions, remainingAttacks, applyAttack } from './turnOptions';
import { resetTurnActions, normalizeEncounter } from '../pages/combat/combatData';
import { combatSnapshot, reverseCombatOperation } from './combatIntegrity';
import { publicActionLabel, proposalCosts } from './combatGuidance';

const hero = {
  id:'h', name:'Ariadna', level:5, classLine:'Guerrero 5', hp:{current:37,max:44},
  stats:{ fue:16, des:12, con:14, int:10, sab:10, car:10 }, ac:16, speed:9, measurementSystem:'metric',
  inventory:[
    {name:'Poción',quantity:6,weight:0.5,consumable:true,category:'consumible'},
    {name:'Varita',quantity:1,weight:1,uses:1,maxUses:5,attuned:true,slot:'mano'},
  ],
  attacks:[{name:'Mandoble',heavy:true,dmg:'2d6+3',bonus:6,type:'Cortante'}],
};
const actor = {id:'a',kind:'hero',charId:'h',tile:2,movedMeters:3,lastMoveRoute:[0,1,2]};
const target = {id:'o',name:'Ogro',kind:'npc',hp:50,ac:10,tile:3};
const encounter = {entries:[actor,target],activeId:'a',round:1,turnId:'t',
  terrain:{enabled:true,shared:true,walls:[],traps:[6]},sceneRef:{bookId:'book',sceneId:'book/s1',encounterId:'fight'}};
const table = createLiveTableSnapshot({...encounter,nameOf:()=>hero.name});
const session = {...newSession(),claims:{h:'device'}};
const attack = {id:'p',kind:'attack',hero:'h',index:0,name:'Mandoble',device:'device',turn:turnId(table),target:'o',natural:14,rolls:[4,4]};
const review = (p,actorEntry=actor,h=hero) => evaluateProposal(session,table,p,[actorEntry,target],{h},[],1.5,encounter.terrain);

it('conserva equipo, cargas, sintonización y propiedades de armas en JSON y código',()=>{
  for (const h of [normalizeCharacter(hero),decodeCharacterCode(encodeCharacterCode(hero))]) {
    expect(h.inventory).toEqual(hero.inventory);
    expect(h.attacks).toEqual(hero.attacks);
  }
});

it('restaura el encuentro privado, el libro, el último pasaje y los resultados de la escena juntos',async()=>{
  const input=createCampaignBackup({campaign:{id:'a'},characters:[hero],combat:{encounter,sharing:true},
    campaignState:{liveTable:table,combatSession:session,encounterResults:[{id:'e',sceneRef:encounter.sceneRef}]},
    privateCampaignState:{pdfLibrary:[{id:'book',name:'Libro'}],dmTopics:{director:{
      bookId:'book',lastRead:{book:{sceneId:'s1',page:3}},pages:{'book/s1':3},
    }}}});
  const saved=await withCampaignPdfs(input,async()=>({campaignId:'a',sections:[],blob:new Blob(['%PDF-1.7'])}));
  const backup=normalizeCampaignBackup(JSON.parse(JSON.stringify(saved)));
  const {records,state,privateState,combat}=preparePdfRestore(backup,'b');
  const book=records[0].id;
  expect(normalizeCharacter(backup.characters[0]).inventory).toEqual(hero.inventory);
  expect(privateState.dmTopics.director.lastRead[book]).toEqual({sceneId:'s1',page:3});
  expect(state.encounterResults[0].sceneRef).toMatchObject({bookId:book,sceneId:book+'/s1'});
  expect(combat.sharing).toBe(true);
  expect(normalizeEncounter(combat.encounter).sceneRef).toEqual(state.encounterResults[0].sceneRef);
  expect(combat.encounter.terrain.traps).toEqual([6]);
  expect(JSON.stringify(state)).not.toContain('traps');
  expect(JSON.stringify(privateState)).not.toContain('traps');
  expect(normalizeCampaignBackup({...saved,combat:{sharing:true,encounter:{}}})).toBeNull();
});

it('un fallo gasta un ataque, el segundo no libera otra acción y el tercero queda bloqueado',()=>{
  const first=review({...attack,natural:1,rolls:[]});
  const next=applyAttack(actor,first.pool,first.hit,table.turnId);
  expect(turnActions(hero,next,{enemies:1,spells:[],tradable:[]})).toContain('attack');
  expect(review({...attack,kind:'dodge'},next).error).toBeTruthy();
  expect(quickAttackCost(session,table,next,hero).error).toBeUndefined();
  const second=review({...attack,id:'second'},next);
  expect(second.damage).toBe(11);
  const last=applyAttack(next,second.pool,true,table.turnId);
  expect(review({...attack,id:'third'},last).error).toBeTruthy();
  expect(quickAttackCost(session,table,last,hero).error).toBeTruthy();
  expect(remainingAttacks(hero,resetTurnActions(last))).toBe(2);
  expect(remainingAttacks(hero,{actionUsed:true})).toBe(0);
  expect(remainingAttacks({...hero,classLine:'Guerrero 5 / Paladín 5'},actor)).toBe(2);
  expect(remainingAttacks({...hero,classLine:'Guerrero 4 / Pícaro 1'},actor)).toBe(1);
  expect(remainingAttacks({...hero,classLine:'Guerrero'},actor)).toBe(2);
  expect(remainingAttacks({...hero,classLine:'Guerrera 11'},actor)).toBe(3);
  expect(remainingAttacks({...hero,classLine:'Guerrero 20'},actor)).toBe(4);
});

it('el ataque compartido calcula las dotes del DM sin repetirlas en el segundo impacto',()=>{
  const h={...hero,traits:[{featId:'gran-maestro-armas'},{featId:'cargador'}]};
  const first=review({...attack,rolls:[4,4,4]},actor,h);
  expect(first.damage).toBe(18);
  const preview=attackDamage(h,table.combatants[0],h.attacks[0],false,table.map,table.turnId,target.id);
  expect(preview.formula).toBe(first.pool.formula);
  const next=applyAttack(actor,first.pool,true,table.turnId);
  expect(review({...attack,id:'second'},next,h).damage).toBe(11);
  const fog=createLiveTableSnapshot({...encounter,terrain:{...encounter.terrain,fog:[1]},nameOf:()=>hero.name});
  expect(fog.combatants[0].lastMoveRoute).toBeUndefined();
});

it('usar una varita descuenta una carga y nunca elimina la varita ni acepta otra activación agotada',()=>{
  const p={...attack,kind:'item',index:1,name:'Varita',consume:true};
  const result=review(p);
  expect(proposalCosts(p,result,true)).toContain('1 carga de Varita');
  const next=spend(hero,p,result);
  expect(next.inventory[1]).toEqual({...hero.inventory[1],uses:0});
  expect(review({...p,consume:false},actor,next).error).toMatch(/cargas/);
  expect(spend(next,p,result)).toBe(next);
  const potion={...p,index:0,name:'Poción'};
  expect(spend(hero,potion,review(potion)).inventory[0].quantity).toBe(5);
});

it('la crónica de un movimiento rechazado no delata la trampa ni el tramo privado',()=>{
  const label='Mover a C1 · 3 m';
  expect(publicActionLabel('move',label,false)).toBe('Mover');
  expect(publicActionLabel('move',label,true)).toBe(label);
});

it('un respaldo anterior sin encuentro del DM no deja una mesa activa huérfana',()=>{
  const old=createCampaignBackup({characters:[hero],campaignState:{
    liveTable:table,combatSession:session,combatTargets:{h:'o'},encounterResults:[{id:'previous'}],
  }});
  const {state}=preparePdfRestore(normalizeCampaignBackup(old),'copy');
  expect(state).toEqual({encounterResults:[{id:'previous'}]});
  expect(old.campaignState.liveTable).toBe(table);
});

it('deshacer el cierre devuelve también la referencia a la escena',()=>{
  const closed={entries:[],activeId:null,round:1,log:[]};
  const operation={before:combatSnapshot(encounter,[]),after:combatSnapshot(closed,[])};
  expect(reverseCombatOperation(operation,closed,[]).encounter.sceneRef).toEqual(encounter.sceneRef);
});
