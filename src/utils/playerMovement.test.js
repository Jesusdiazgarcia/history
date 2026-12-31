import { describe,it,expect } from 'vitest';
import { previewMove,reviewMove,applyPlayerMove } from './playerMovement';

const terrain={enabled:true,shared:true,cols:4,rows:4,fog:[],walls:[],difficult:[],traps:[],tileTypes:{},objects:[]};
const actor={id:'hero',charId:'lara',kind:'hero',tile:0,movedMeters:0};
const target=destination=>previewMove({...terrain,tokens:[{id:'hero',tile:0}]},0,destination);

describe('movement proposals',()=>{
  it('previews and recomputes a valid route against the public map',()=>{
    const intent=target(3);
    expect(intent).toMatchObject({cost:4.5,path:[1,2,3]});
    expect(reviewMove(actor,intent,terrain,[actor],9).move).toMatchObject({tile:3,cost:4.5});
  });
  it('rejects stale, over budget, hidden and blocked destinations',()=>{
    const intent=target(3);
    expect(reviewMove({...actor,tile:1},intent,terrain,[actor],9).error).toMatch(/cambió/);
    expect(reviewMove(actor,intent,terrain,[actor],3).error).toMatch(/supera/);
    expect(previewMove({...terrain,tokens:[{id:'hero',tile:0}],fog:[1]},0,3).path).not.toContain(1);
    expect(previewMove({...terrain,tokens:[{id:'hero',tile:0},{id:'foe',tile:3}]},0,3)).toBeNull();
  });
  it('stops on the hidden trap only when approved and spends the traveled distance',()=>{
    const result=reviewMove(actor,target(3),{...terrain,traps:[2]},[actor],9);
    expect(result.move).toMatchObject({tile:2,cost:3,trap:true,path:[1,2]});
    const next=applyPlayerMove({terrain:{...terrain,traps:[2]},entries:[actor]},actor.id,result.move);
    expect(next.entries[0]).toMatchObject({tile:2,movedMeters:3});
    expect(next.terrain.traps).toEqual([]);
  });
});
