import { describe,it,expect } from 'vitest';
import { abilityStatus, attackBonus,monsterCheck,monsterCheckMode,monsterWeapons,selectedWeapon,spendAbility,validMonsterAbility,validMonsterDamage,weaponPatch } from './monsterOptions';
import { resetTurnActions } from '../pages/combat/combatData';

const entry={id:'ogre',kind:'npc',name:'Ogro',hp:20,maxHp:30,atkName:'Garrote',atkBonus:6,atkDmg:'2d8+4',profile:{strikes:2,phase:50,phaseBonus:1,stats:{sab:14},proficiency:2}};
describe('editable monster options',()=>{
  it('keeps legacy attack fields and independent extra weapons',()=>{
    const patched=weaponPatch(entry,{id:'spike',name:'Pica',bonus:5,damage:'1d10+3',range:'9/36 m'});
    expect(monsterWeapons({...entry,...patched})).toHaveLength(2);
    expect(selectedWeapon({...entry,...patched}).name).toBe('Garrote');
    expect(attackBonus({...entry,hp:12,phaseStarted:true},{bonus:5})).toBe(6);
    expect(validMonsterDamage('2d8+4')).toBe(true);
    expect(validMonsterDamage('31d8')).toBe(false);
    expect(validMonsterDamage('2d1')).toBe(false);
    expect(validMonsterDamage('1d8;alert(1)')).toBe(false);
  });
  it('calculates stats with optional proficiency and manual override',()=>{
    expect(monsterCheck(entry,'sab').bonus).toBe(2);
    expect(monsterCheck({...entry,profile:{...entry.profile,trained:{sab:true}}},'sab').bonus).toBe(4);
    expect(monsterCheck({...entry,profile:{...entry.profile,skills:{percepcion:5},trained:{sab:true}}},'sab','percepcion')).toMatchObject({bonus:5,source:'Total manual'});
    expect(monsterCheck(entry,'con').bonus).toBeNull();
  });
  it('cancels advantage and disadvantage and spends each ability on the creature',()=>{
    const skill={key:'percepcion',attr:'sab'};
    expect(monsterCheckMode(entry,skill,'dis',{id:'hear'})).toMatchObject({mode:'normal',cancelled:true});
    const ability={id:'web',name:'Telaraña',kind:'action',uses:2,recharge:5};
    const spent=spendAbility(entry,ability,entry.id);
    expect(spent.abilityState.web).toMatchObject({spent:1,waiting:true});
    expect(spendAbility({...entry,...spent},ability,entry.id)).toBeNull();
    expect(spendAbility({...entry,abilityState:{web:{spent:1,waiting:true,rolled:false}}},ability,entry.id,5).abilityState.web).toMatchObject({waiting:false,rolled:true});
  });
  it('never offers a recharge after the last encounter use, including stale waiting states',()=>{
    const ability={id:'breath',name:'Aliento',kind:'action',uses:1,recharge:5};
    const spent={...entry,abilityState:{breath:{spent:1,waiting:true,rolled:true}}};
    expect(abilityStatus(spent,ability,entry.id)).toMatchObject({remaining:0,reason:'Sin usos'});
    expect(abilityStatus({...spent,abilityState:{breath:{spent:1,waiting:true,rolled:false}}},ability,entry.id))
      .toMatchObject({remaining:0,reason:'Sin usos'});
    expect(spendAbility(spent,ability,entry.id,5)).toBeNull();
    expect(spendAbility(spent,ability,entry.id,4)).toBeNull();
  });
  it('allows the next recharge roll when one of two encounter uses remains',()=>{
    const ability={id:'breath',name:'Aliento',kind:'action',uses:2,recharge:5};
    const spent=spendAbility(entry,ability,entry.id);
    const nextTurn=resetTurnActions({...entry,...spent});
    expect(abilityStatus(nextTurn,ability,nextTurn.id)).toMatchObject({remaining:1,canRecharge:true});
    const failed=spendAbility(nextTurn,ability,nextTurn.id,4);
    expect(abilityStatus({...nextTurn,...failed},ability,nextTurn.id)).toMatchObject({remaining:1,reason:'Recarga en su próximo turno'});
    const success=spendAbility(nextTurn,ability,nextTurn.id,5);
    const usable=resetTurnActions({...nextTurn,...success});
    expect(abilityStatus(usable,ability,usable.id)).toMatchObject({remaining:1,reason:''});
    expect(spendAbility(usable,ability,usable.id)).toMatchObject({abilityState:{breath:{spent:2,waiting:true,rolled:true}}});
  });
  it('requires complete, executable custom ability effects before a use can be spent',()=>{
    expect(validMonsterAbility({id:'claws',name:'Garras',kind:'action',effect:'damage',formula:'2d6+3'})).toBe(true);
    expect(validMonsterAbility({id:'web',name:'Telaraña',kind:'action',effect:'saveDamage',formula:'2d4',save:'des',dc:13})).toBe(true);
    expect(validMonsterAbility({id:'web',name:'Telaraña',kind:'action',effect:'saveDamage',formula:'2d4',save:'des'})).toBe(false);
    expect(validMonsterAbility({id:'heal',name:'Regeneración',kind:'action',effect:'heal',formula:'2d6'})).toBe(true);
    expect(validMonsterAbility({id:'hold',name:'Inmovilizar',kind:'action',effect:'condition',condition:'Restringido',save:'fue',dc:14})).toBe(true);
    expect(validMonsterAbility({id:'hold',name:'Inmovilizar',kind:'action',effect:'condition',condition:'Restringido'})).toBe(true);
    expect(validMonsterAbility({id:'hold',name:'Inmovilizar',kind:'action',effect:'condition',condition:'Restringido',dc:14})).toBe(false);
    expect(validMonsterAbility({id:'broken',name:'Rayo',kind:'action',effect:'damage',formula:'alert(1)'})).toBe(false);
    expect(validMonsterAbility({id:'insight',name:'Oído fino',kind:'passive',effect:'damage',formula:'1d8'})).toBe(false);
  });
});
