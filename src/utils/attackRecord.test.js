import { expect, it, vi } from 'vitest';
import { appendAttack, attackRecord, attackReview, describeDamage } from './attackRecord';
import { completeCriticalDamage, evaluateProposal, newSession, quickAttackCost, resolveDamage, turnId, undoCombatRequests } from './combatSession';
import { visibleTargets } from './turnOptions';
import { combatSnapshot, reverseCombatOperation } from './combatIntegrity';
import { loadEncounter } from '../pages/combat/combatData';

const table = { turnId:'t1', round:1, activeCharacterId:'lara', turns:[{id:'hero-lara'}] };
const session = { ...newSession(), claims:{ lara:'phone' } };
const actor = { id:'hero-lara', kind:'hero', charId:'lara' };
const enemy = { id:'o', name:'Ogro', kind:'npc', ac:11, hp:17, maxHp:30 };
const hero = { id:'lara', name:'Lara', hp:{ current:15 }, attacks:[{name:'Espada',bonus:5,dmg:'1d8+3'}] };
const p = { id:'p', kind:'attack', device:'phone', turn:turnId(table), index:0, name:'Espada',
  hero:'lara', target:'o', natural:12, rolls:[5] };
const review = (target = enemy, proposal = p, entry = actor) =>
  evaluateProposal(session,table,proposal,[entry,target],{lara:hero},[],'cerca');

it('el DM comparte el gasto de la acción del turno y respeta una propuesta en curso', () => {
  expect(quickAttackCost(session,table,actor,hero).field).toBe('actionUsed');
  expect(quickAttackCost(session,table,{...actor,actionUsed:true},hero).error).toBeTruthy();
  expect(quickAttackCost({...session,proposals:{p}},table,actor,hero).error).toBeTruthy();
  expect(quickAttackCost({...session,mode:'manual'},table,actor,hero)).toEqual({});
  expect(quickAttackCost(session,{...table,activeCharacterId:null},actor,hero)).toEqual({});
});

it('conserva en privado los dados y el saldo del caso base incluso al restaurar un encuentro largo', () => {
  const result = review();
  const resolution = resolveDamage(result);
  expect(resolution).toEqual({hit:true,damage:8});
  const record = attackRecord({id:p.id,round:1,actor:'Lara',weapon:p.name,target:enemy,
    natural:p.natural,total:result.total,...resolution,detail:describeDamage(result,{})});
  expect(record).toMatchObject({impact:'d20 (12) + 5 = 17',hp:'17 → 9 PG',detail:'1d8 + 3 · [5]+3 = 8'});
  const before = {entries:[actor,enemy],round:1,attackRecords:[]};
  const live = appendAttack({...before,entries:[{...actor,actionUsed:true},{...enemy,hp:9}],receipts:[p.id]},record);
  expect(appendAttack(live,record)).toBe(live);
  const undone = reverseCombatOperation({before:combatSnapshot(before,[]),after:combatSnapshot(live,[])},live,[]);
  expect(undone.encounter).toMatchObject({...before,receipts:[p.id]});
  const reverted = undoCombatRequests({...session,proposals:{p:{...p,status:'aprobada'}}},p.id);
  expect(reverted.proposals.p.status).toBe('deshecha');
  let long = live;
  for (let i=0;i<85;i++) long = appendAttack(long,{...record,id:String(i)});
  vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(long)});
  try {
    const restored = loadEncounter('test');
    expect(restored.attackRecords.at(-1)).toEqual(record);
    expect(restored.entries[1].hp).toBe(9);
    expect(review(enemy,p,restored.entries[0]).error).toBeTruthy();
  } finally { vi.unstubAllGlobals(); }
});

it('ofrece los mismos objetivos públicos en la ficha y la mesa', () => {
  const combatants = [
    {id:'a',kind:'enemy'}, {id:'b',kind:'enemy',protectedTarget:true},
    {id:'c',kind:'enemy',healthStatus:'Caído'}, {id:'d',kind:'hero'},
  ];
  expect(visibleTargets({combatants}).enemies).toEqual([combatants[0]]);
  expect(visibleTargets({combatants,map:{fog:[1],tokens:[]}}).enemies).toEqual([]);
});

it('invalida una aprobación obsoleta y conserva el daño original al ajustar', () => {
  expect(attackReview(review(),{})).not.toEqual(attackReview(review({...enemy,hp:11}),{}));
  expect(attackReview(review(),{})).not.toEqual(attackReview(review({...enemy,ac:19}),{}));
  expect(describeDamage(review(),{damage:6})).toContain('[5]+3 = 8 · Ajustado a 6');
});

it('completa un crítico por cercanía con dados distintos conservando el modificador una sola vez', () => {
  const target = {...enemy,conditions:['Inconsciente']};
  const result = review(target,{...p,rolls:[5,3]},{...actor,weaponBonuses:{Espada:'1d6'}});
  expect(result.missingCriticalDice).toEqual([8,6]);
  expect(completeCriticalDamage(result,[7,6])).toMatchObject({total:24,detail:'[5+7]+3+[3+6]'});
  expect(completeCriticalDamage(result,[7,7])).toBeNull();
  expect(completeCriticalDamage(result,[7])).toBeNull();
  expect(review({...target,distance:'lejos'}).critical).toBe(false);
});
