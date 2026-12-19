import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadEncounter, resetTurnActions } from '../pages/combat/combatData';
import { canChangeHp, inTurnOrder, matchesConcentration, pendingConcentration } from './combatRules';
import { canRecharge } from './monsterRules';
import { createLiveTableSnapshot } from './sessionBoard';
import { applyRest } from './character';
import { spend } from './combatSession';
import { validateCampRoll } from './camp';

afterEach(()=>vi.unstubAllGlobals());

describe('Concentración de cada lanzamiento',()=>{
  const hero={id:'a',hp:{current:4,max:10},hitDice:'1d8',slots:{1:[true,true]}};
  const cast=(h,id)=>spend(h,{id},{spell:{name:'Bendición',conc:true,level:1}});
  const check={id:'impacto',castId:'primero',spell:'Bendición',dc:10};
  const entry={pendingSaves:[check]};

  it('no vuelve a pedir la salvación después del descanso y otro lanzamiento',()=>{
    const first=cast(hero,'primero');
    expect(pendingConcentration(entry,first,10)).toBe(check);
    const rested=applyRest(first,'long');
    expect(pendingConcentration(entry,rested,10)).toBeUndefined();
    expect(pendingConcentration(entry,cast(rested,'segundo'),10)).toBeUndefined();
  });
  it('ignora una respuesta tardía si el personaje vuelve a lanzar el mismo conjuro',()=>{
    const recast=cast(cast(hero,'primero'),'segundo');
    expect(matchesConcentration(entry,recast,check)).toBe(false);
    expect(matchesConcentration(entry,recast,{...check,castId:'segundo'})).toBe(true);
  });
  it('respeta salvaciones de partidas antiguas hasta el siguiente lanzamiento',()=>{
    const legacy={...hero,concentration:'Bendición'};
    const oldCheck={spell:'Bendición',dc:10};
    expect(matchesConcentration(entry,legacy,oldCheck)).toBe(true);
    expect(matchesConcentration(entry,cast(legacy,'nuevo'),oldCheck)).toBe(false);
  });
});

describe('Dados de campamento',()=>{
  const camp={id:'campA',type:'short',members:['a'],confirmations:{}};
  const check=(current,readRemote)=>validateCampRoll(camp.id,'a',current,readRemote);
  it('permite una tirada en el mismo descanso abierto',async()=>{
    expect(await check(()=>camp)).toBe(true);
    expect(await check(()=>camp,async()=>camp)).toBe(true);
  });
  it('rechaza el resultado al cancelar, cambiar de descanso o confirmar la ficha',async()=>{
    for (const next of [null,{...camp,id:'campB'},{...camp,confirmations:{a:{ready:true}}},{...camp,members:[]}]){
      expect(await check(()=>next)).toBe(false);
      expect(await check(()=>camp,async()=>next)).toBe(false);
    }
  });
  it('comprueba de nuevo la pantalla local después de la lectura remota',async()=>{
    let current=camp;
    const pending=check(()=>current,async()=>camp);
    current=null;
    expect(await pending).toBe(false);
  });
});

it('la habilidad gastada se puede recargar a partir del próximo turno y solo una vez',()=>{
  const spider={kind:'npc',name:'Araña Gigante',spentSkill:true,skillUsed:true,rechargeRolled:false};
  expect(canRecharge(spider)).toBe(false);
  const next=resetTurnActions(spider);
  expect(canRecharge(next)).toBe(true);
  expect(canRecharge({...next,rechargeRolled:true})).toBe(false);
  expect(canRecharge({...next,spentSkill:false})).toBe(false);
});

describe('Acciones de guarida',()=>{
  const lair={id:'l',kind:'npc',name:'Guarida',lair:true,hp:0,maxHp:1,ac:0,init:20};
  const owner={id:'b',kind:'npc',name:'Ogro',hp:4,maxHp:15,ac:11};
  it('no recibe daño y su turno depende del dueño, no de sus PG ficticios',()=>{
    const linked={...lair,lairOwner:owner.id};
    expect(canChangeHp(owner)).toBe(true);
    expect(canChangeHp(linked)).toBe(false);
    expect(inTurnOrder(lair,[lair])).toBe(true);
    expect(inTurnOrder(linked,[linked,owner])).toBe(true);
    expect(inTurnOrder(linked,[linked,{...owner,hp:0}])).toBe(false);
  });
  it('repara los marcadores dañados sin convertir la CA 0 en CA 10',()=>{
    const saved={entries:[lair,{...owner,ac:0},{...owner,id:'c',ac:undefined}]};
    vi.stubGlobal('localStorage',{getItem:()=>JSON.stringify(saved)});
    const restored=loadEncounter('demo');
    expect(restored.entries[0]).toMatchObject({hp:1,ac:0,init:20,lair:true});
    expect(restored.entries[1].ac).toBe(0);
    expect(restored.entries[2].ac).toBe(10);
  });
  it('mantiene el turno público sin mostrar PG ni permitir ataques',()=>{
    const board=createLiveTableSnapshot({entries:[lair],activeId:lair.id,nameOf:e=>e.name});
    expect(board.turns[0]).toMatchObject({id:'l',active:true,healthStatus:null,protectedTarget:true});
  });
});
