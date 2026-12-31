import { describe, expect, it } from 'vitest';
import { closeAttack, measure, obstructed, positionTokens, publicMap, inArea, settleTokens, movementPath, squareName } from './tactics';
import { adjustedDamage, enraged, monsterHint, startMonsterTurn } from './monsterRules';
import { resolveDamage } from './combatSession';
import { campStats, restSummary, spendCampDie } from './camp';
import { explainCheck } from './guide';
import { pendingConcentration, resolveConcentration } from './combatRules';
import { createLiveTableSnapshot } from './sessionBoard';

const hero={id:'a',name:'Ada',hp:{current:4,max:15},stats:{con:14},hitDice:'1d10 + 1d6',
  slots:{1:[false,true]},resources:[{current:1,max:2,resetOn:'short'}]};
const enemy={id:'b',kind:'npc',name:'Esqueleto (2)',tile:0,ac:15,hp:5,maxHp:10};

describe('Mesa táctica',()=>{
  it('distingue el borde circular del cuadrado',()=>{
    expect(inArea(26,0,3,'circle')).toBe(false);
    expect(inArea(26,0,3,'square')).toBe(true);
    expect(inArea(24,0,3,'circle')).toBe(true);
  });
  it('asigna una casilla a los refuerzos solo con mapa activo',()=>{
    const state={entries:[enemy,{...enemy,id:'c',tile:undefined}]};
    expect(settleTokens(state)).toBe(state);
    const next=settleTokens({...state,terrain:{enabled:true,walls:[]}});
    expect(next.entries[1].tile).toBeGreaterThan(0);
    expect(settleTokens(next)).toBe(next);
  });
  it('mide diagonales y conserva el criterio manual sin mapa',()=>{
    expect(measure(0,26)).toBe(3);
    expect(measure(null,0)).toBeNull();
    expect(closeAttack(enemy,{tile:13},false)).toBe(true);
    expect(closeAttack(enemy,{tile:15},true)).toBe(false);
    expect(closeAttack(enemy,{},true)).toBe(true);
  });
  it('admite tableros grandes manteniendo escala y coordenadas correctas',()=>{
    const terrain={cols:20,rows:15};
    expect(measure(0,20,terrain)).toBe(1.5);
    expect(squareName(26,terrain)).toBe('G2');
    expect(movementPath(0,20,terrain).cost).toBe(1.5);
    const map=publicMap([{...enemy,tile:299}],{...terrain,shared:true,walls:[]});
    expect(map).toMatchObject({cols:20,rows:15,tokens:[{tile:299}]});
  });
  it('mantiene fondos y decoración fuera del mapa público cuando la niebla los oculta',()=>{
    const terrain={cols:20,rows:15,shared:true,mapImageUrl:'https://example.org/map.webp',
      fog:[1],objects:[{id:'secret',cell:1,kind:'chest'},{id:'seen',cell:2,kind:'rock'}],
      tileTypes:{1:'water',2:'mud'}};
    const map=publicMap([{...enemy,tile:2}],terrain);
    expect(map).not.toHaveProperty('mapImageUrl');
    expect(map.objects).toEqual([{id:'seen',cell:2,kind:'rock'}]);
    expect(map.tileTypes).toEqual({2:'mud'});
  });
  it('comparte solo los puntos indicados sobre una imagen sin resolver movimiento',()=>{
    const terrain={shared:true,cols:40,rows:30,mapImageUrl:'https://example.org/map.webp',walls:[2],traps:[1]};
    const actor={...enemy,movedMeters:3};
    const options={terrain,entries:[actor],activeId:actor.id};
    const before=createLiveTableSnapshot(options);
    const marked=createLiveTableSnapshot({...options,mapSignal:[0,1,2,1199]});
    expect(marked.map).toEqual({...before.map,signal:[0,1,2,1199]});
    expect(marked.combatants).toEqual(before.combatants);
    expect(marked.map).not.toHaveProperty('traps');
    expect(terrain.traps).toEqual([1]);
    expect(actor).toMatchObject({tile:0,movedMeters:3});
    expect(createLiveTableSnapshot(options).map).not.toHaveProperty('signal');
  });
  it('omite toda la señal si hay niebla, falta el fondo o hay puntos inválidos',()=>{
    const terrain={shared:true,mapImageUrl:'https://example.org/map.webp'};
    expect(publicMap([enemy],terrain,[0]).signal).toEqual([0]);
    expect(publicMap([enemy],{...terrain,shared:false},[0])).toBeNull();
    expect(publicMap([enemy],{...terrain,fog:[7]},[0,1])).not.toHaveProperty('signal');
    expect(publicMap([enemy],{shared:true},[0])).not.toHaveProperty('signal');
    for (const signal of [[],[0,96],['3'],[null],{},Array(97).fill(0)]) {
      expect(publicMap([enemy],terrain,signal)).not.toHaveProperty('signal');
    }
  });
  it('marca obstáculos entre los extremos',()=>{
    expect(obstructed(0,39,[13])).toBe(true);
    expect(obstructed(0,39,[14])).toBe(false);
    expect(obstructed(null,39,[13])).toBe(false);
  });
  it('evita colisiones, paredes y miniaturas de guarida',()=>{
    const entries=[enemy,{id:'a',tile:0,kind:'hero'},{id:'c',lair:true}];
    const positions=positionTokens(entries,[0,1]);
    expect(positions.size).toBe(2);
    expect(new Set([...positions.values(),0,1]).size).toBe(4);
    expect(positionTokens(entries.reverse(),[0,1])).toEqual(positions);
  });
  it('oculta el mapa por defecto y comparte únicamente información pública',()=>{
    expect(publicMap([enemy],{})).toBeNull();
    const live=createLiveTableSnapshot({entries:[enemy],nameOf:e=>e.name,terrain:{shared:true,walls:[36,-1,96]}});
    expect(live.map).toEqual({walls:[36],tokens:[{id:'b',cover:0,tile:0}]});
    expect(JSON.stringify(live)).not.toContain('Esqueleto');
  });
});

describe('Monstruos',()=>{
  it('aplica defensas también en las propuestas de Mesa',()=>{
    expect(adjustedDamage(enemy,5,'veneno')).toBe(0);
    expect(adjustedDamage(enemy,5,'Contundente')).toBe(10);
    const result={target:{...enemy,profile:{resist:['Fuego']}},hit:true,damage:7,damageType:'Fuego'};
    expect(resolveDamage(result).damage).toBe(3);
    expect(resolveDamage(result,{damage:12}).damage).toBe(6);
    expect(adjustedDamage(hero,7,'Fuego')).toBe(7);
    expect(adjustedDamage(enemy,7,null)).toBe(7);
  });
  it('reinicia los usos de acción, sin regalar una recarga',()=>{
    const next=startMonsterTurn({...enemy,spentSkill:true,skillUsed:true,legendaryUsed:2,strikesUsed:2,rechargeRolled:true});
    expect(next).toMatchObject({spentSkill:true,skillUsed:false,legendaryUsed:0,strikesUsed:0,rechargeRolled:false});
  });
  it('recomienda la fase 2 solo si está viva y bajo el umbral',()=>{
    const boss={...enemy,profile:{phase:50,phaseName:'Cólera'}};
    expect(monsterHint(boss)).toContain('Cólera');
    expect(enraged({...boss,hp:6})).toBe(false);
    expect(enraged({...boss,hp:0})).toBe(false);
  });
});

it('vincula cada respuesta al golpe correcto y descarta respuestas repetidas',()=>{
  const h={...hero,concentration:'Luz'};
  const entry={conditions:['Concentración','Cegado'],pendingSaves:[
    {id:'a',spell:'Otro',dc:10},{id:'b',spell:'Luz',dc:10},{id:'c',spell:'Luz',dc:10},
  ]};
  const check=pendingConcentration(entry,h,10);
  expect(check.id).toBe('b');
  expect(pendingConcentration(entry,h,12)).toBeUndefined();
  const next=resolveConcentration(entry,check.id,true);
  expect(pendingConcentration(next,h,10).id).toBe('c');
  expect(resolveConcentration(next,check.id,false)).toBe(next);
  expect(resolveConcentration(next,'c',false)).toMatchObject({conditions:['Cegado'],pendingSaves:[]});
});

describe('Campamento',()=>{
  it('gasta el dado correcto una sola vez y aplica Constitución',()=>{
    const h=spendCampDie(hero,6,4);
    expect(h.hp.current).toBe(10);
    expect(h.hitDiceSpentByType).toEqual({6:1,10:0});
    expect(spendCampDie(h,6,4)).toBe(h);
    expect(spendCampDie(hero,6,9)).toBe(hero);
    expect(spendCampDie(h,10,10).hp.current).toBe(15);
  });
  it('suma las curaciones previas y respeta el tipo de descanso y los asistentes',()=>{
    const camp={type:'short',members:['a'],start:{a:campStats(hero)}};
    const heroes=[spendCampDie(hero,6,3),{...hero,id:'b'}];
    expect(restSummary(camp,heroes)).toEqual([{id:'a',name:'Ada',hp:5,slots:0,resources:1,dice:-1}]);
    expect(restSummary({...camp,type:'long'},heroes)[0]).toMatchObject({hp:11,slots:1,resources:1});
    expect(restSummary(camp,[{...hero,dead:true}])).toEqual([]);
  });
});

it('explica la diferencia entre un ataque y una prueba',()=>{
  expect(explainCheck({natural:1,attack:true})).toContain('1 natural');
  expect(explainCheck({natural:1,attack:false,success:true})).toContain('alcanza la CD');
  expect(explainCheck({natural:20,attack:true,critical:true,mode:'adv'})).toContain('mayor dado (20)');
});
