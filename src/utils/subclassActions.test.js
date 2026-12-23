import { describe, expect, it } from 'vitest';
import { SPELLS, SUBCLASSES } from '../data/dndData';
import { applyCharacterDamage, applyRest, attackCriticalMinimum, computeArmorAc, effectiveRollMode, initiativeProfile, skillTotal, undoHpChange } from './character';
import { actionPlan, subclassKits, resolveSubclassAction, advanceFeatures, endFeature } from './subclassActions';
import { getAttackBonus, jumpDistances } from './character';
import { afterSpellCast, grantedSpells, preparedIdsFor } from './subclassSpells';
import { getSpellAccess, spellCastBlockReason } from './spellcasting';
import { checkInfo, evaluateProposal, newSession, turnId, turnSpells, rollCheck, spend } from './combatSession';
import { levelForm, previewLevel } from './levelUp';
import { withLevelChoices } from './levelChoiceTestHelper';

const hero = (branch, level = 3) => ({ id:'a', name:'A', level, classLine:branch + ' ' + level,
  stats:{ fue:12, des:14, con:12, int:16, sab:14, car:16 }, hp:{current:5, max:30, temp:0},
  slots:{1:[true],2:[true]}, attacks:[{name:'Espada',bonus:4}], ac:13, inventory:[], resources:[], traits:[] });
const enemies = [{ id:'ogre', name:'Ogro', kind:'npc', hp:20 }];
const actionFor = (c, title) => subclassKits(c).flatMap(k => k.actions).find(a => a.title === title);
const resolve = (c, title, input = {}, allies = []) => resolveSubclassAction([c,...allies], c.id, {
  id:'op', key:actionFor(c, title)?.key, ...input,
}, enemies);
const ally = { ...hero('Mago'), id:'b', name:'B' };

describe('Rasgos de subclase', () => {
  it.each(Object.entries(SUBCLASSES).flatMap(([name, list]) => list.map(sub => [name, sub])))('%s · %s respeta niveles, estado y costes', (name, sub) => {
    const line = name + ' (' + sub + ')';
    expect(subclassKits(hero(line, 2))).toEqual([]);
    for (const level of [3, 6, 10, 14, 17, 20]) {
      const c = hero(line, level);
      const [kit] = subclassKits(c);
      expect(kit.sub).toBe(sub);
      expect(kit.passive.length + kit.actions.length).toBeGreaterThan(0);
      for (const a of kit.actions) {
        if (a.needsRage) expect(actionPlan(c, a).error, a.title).toBeTruthy();
        const state = a.needsRage ? { ...c, conditions: ['Furia'] } : c;
        const plan = actionPlan(state, a);
        expect(plan.error, a.title).toBeUndefined();
        const payload = { rolls:plan.dice.map(() => 1), targets:['b'], link:'B', weapon:'Espada',
          enemy:'ogre', failed:['ogre'], value:8, shares:{b:1} };
        const result = resolve(state, a.title, payload, [ally]);
        expect(result.error, a.title).toBeUndefined();
        expect(result.message).not.toMatch(/NaN|undefined/);
        if (a.pool) expect(result.characters[0].resources.find(r => r.name === a.pool)?.current).toBe(a.balance.max - plan.cost);
        expect(c.resources).toEqual([]);
        expect(resolveSubclassAction(result.characters, c.id, { ...payload, key:a.key, id:'op' }).error).toBeTruthy();
      }
    }
  });

  it('la curación no gasta con dados inválidos ni un objetivo lleno y se recupera con descanso largo', () => {
    const c = hero('Brujo (El Celestial)');
    const input = { count:2, rolls:[4,5], targets:['b'] };
    expect(resolve(c,'Luz curativa',input,[{ ...ally,hp:{current:30,max:30} }]).error).toBeTruthy();
    expect(resolve(c,'Luz curativa',{...input,rolls:[4,7]},[ally]).error).toBeTruthy();
    expect(resolve(c,'Luz curativa',{...input,count:4},[ally]).error).toBeTruthy();
    const [next, healed] = resolve(c,'Luz curativa',input,[ally]).characters;
    expect(healed.hp.current).toBe(14);
    expect(next.resources[0].current).toBe(2);
    expect(applyRest(next,'short').resources[0].current).toBe(2);
    expect(applyRest(next,'long').resources[0].current).toBe(4);
    expect(ally.hp.current).toBe(5);
  });

  it('mantiene PG temporales mayores, limita la reserva de vida y conserva el orden elegido', () => {
    const c = hero('Clérigo (Dominio de la Vida)');
    const next = resolve(c,'Preservar la vida',{targets:['b','a']},[ally]).characters;
    expect(next.map(h=>h.hp.current)).toEqual([10,15]);
    const bard = hero('Bardo (Colegio del Glamour)');
    const inspired = resolve(bard,'Manto de inspiración',{targets:['b','c'],rolls:[5]},[ally,{...ally,id:'c',hp:{...ally.hp,temp:12}}]);
    expect(inspired.characters.map(h=>h.hp.temp)).toEqual([0,10,12]);
    expect(inspired.characters[0].resources[0].current).toBe(2);
  });

  it('respeta el turno y la separación de los dados psiónicos entre clases', () => {
    const c = {...hero('Pícaro (Cuchillo del Alma) 3 / Guerrero (Guerrero Psiónico)',9),level:12};
    const hit = resolve(c,'Golpe psiónico',{rolls:[8],turn:'t'});
    expect(hit.damage).toBe(11);
    const [next] = hit.characters;
    expect(next.resources[0]).toMatchObject({ current:7, max:8 });
    expect(resolve(next,'Golpe psiónico',{id:'new',rolls:[4],turn:'t'}).error).toContain('turno');
    expect(resolve(next,'Golpe psiónico',{id:'new',rolls:[4],turn:'t2'}).damage).toEqual(7);
    expect(applyRest(next,'short').resources[0].current).toBe(8);
  });

  it('resuelve un crítico del Campeón igual en la mesa y en la ficha, excluyendo los conjuros', () => {
    const c = hero('Guerrero (Campeón)');
    const weapon = { name:'Espada', bonus:3, dmg:'1d8+2' };
    expect(attackCriticalMinimum(c,weapon)).toBe(19);
    expect(attackCriticalMinimum(hero('Guerrero (Campeón)',15),weapon)).toBe(18);
    expect(attackCriticalMinimum(c,{...weapon,bonusSource:'spell'})).toBe(20);
    expect(effectiveRollMode(c,'ability','normal','fue','atletismo').mode).toBe('adv');
    const table = {turnId:'t', round:1, activeCharacterId:'a'};
    const proposal = {hero:'a',device:'user',turn:turnId(table),kind:'attack',target:'ogre',index:0,name:'Espada',natural:19,rolls:[3,5]};
    const hit = evaluateProposal({...newSession(),claims:{a:'user'}},table,proposal,
      [{charId:'a'},{id:'ogre',kind:'npc',hp:34,ac:28}],{a:{...c,attacks:[weapon]}},[],'cerca');
    expect(hit).toMatchObject({hit:true,critical:true,damage:10,needsDamage:false});
  });

  it('aplica las pasivas en la rama correcta y respeta la armadura', () => {
    const c = {...hero('Explorador (Acechador de las Sombras) 3 / Pícara (Asesino)',3),level:6};
    expect(initiativeProfile(c)).toMatchObject({ bonus:4,advantage:true });
    expect(checkInfo({kind:'initiative'},c)).toMatchObject({bonus:4,mode:'adv'});
    expect(skillTotal(hero('Explorador (Errante Feérico)'),{key:'engaño',attr:'car'})).toBe(5);
    const bard = hero('Bardo',2);
    const target = { ...bard, exp: 900 };
    const level3 = previewLevel(target, withLevelChoices(target, { ...levelForm(target), subclass:'Colegio de la Danza' })).next;
    expect(level3.ac).toBe(15);
    expect(computeArmorAc({...level3,inventory:[{name:'Escudo',equipped:true,slot:'off'}]})).toBe(14);
  });

  it('prepara conjuros de subclase sin mutar la lista del jugador ni saltarse los costes', () => {
    const c = { ...hero('Clérigo (Dominio de la Luz) 4 / Mago',2), level:6, preparedSpells:[1] };
    expect(grantedSpells(c).has(10)).toBe(false);
    const next = {...c, classLine:'Clérigo (Dominio de la Luz) 5 / Mago 1', slots:{3:[true]}};
    expect(preparedIdsFor(next)).toEqual([1,10]);
    expect(next.preparedSpells).toEqual([1]);
    const spell = SPELLS.find(s=>s.id===10);
    const args = {...getSpellAccess(next),spell};
    expect(spellCastBlockReason(args)).toBe('slots');
    expect(spellCastBlockReason({...args,availableLevels:[3]})).toBeNull();
    expect(turnSpells(next,{},[spell])).toEqual([spell]);
  });

  it('absorbe antes de los PG temporales, admite deshacer y recarga la protección solo con espacio', () => {
    const c = hero('Mago (Escuela de Abjuración)');
    c.hp.temp = 3;
    const spell = {school:'Abjuración'};
    expect(afterSpellCast(c,spell,0)).toBe(c);
    const first = afterSpellCast(c,spell,1);
    expect(first.arcaneWard).toBe(9);
    const hit = applyCharacterDamage(first,13);
    expect(hit).toMatchObject({damage:4,wardAbsorbed:9,absorbed:3,current:4});
    expect(undoHpChange(hit.character,first,hit.character).arcaneWard).toBe(9);
    const second = afterSpellCast(hit.character,spell,2);
    expect(second.arcaneWard).toBe(4);
    expect(applyRest(second,'long').arcaneWard).toBeNull();
  });

  it('limita Arma sagrada al arma elegida hasta finalizarla, descansar o agotar diez minutos', () => {
    const c = hero('Paladín (Juramento de Devoción)');
    expect(resolve(c,'Arma sagrada',{weapon:'Arco'}).error).toBeTruthy();
    const [active] = resolve(c,'Arma sagrada',{weapon:'Espada'}).characters;
    const [blade] = c.attacks;
    expect(getAttackBonus(active,blade)).toBe(7);
    expect(getAttackBonus(active,{...blade,name:'Maza'})).toBe(4);
    expect(getAttackBonus(advanceFeatures(active,99),blade)).toBe(7);
    expect(getAttackBonus(advanceFeatures(active,100),blade)).toBe(4);
    expect(getAttackBonus(endFeature(active,'sacred'),blade)).toBe(4);
    expect(getAttackBonus(applyRest(active,'short'),blade)).toBe(4);
  });

  it('controla concentración sin sustituir otro conjuro ni terminar uno posterior', () => {
    const c = hero('Monje (Camino de la Sombra)');
    expect(resolve({...c, concentration:'Otro'},'Oscuridad').error).toBeTruthy();
    const [active] = resolve(c,'Oscuridad').characters;
    expect(active.concentration).toBe('Oscuridad');
    expect(applyRest(active,'short').concentration).toBeNull();
    expect(advanceFeatures(active,100).concentration).toBeNull();
    expect(advanceFeatures({...active,concentration:'Otro',concentrationId:'new'},100).concentration).toBe('Otro');
  });

  it('entrega solo un dado al aliado y conserva el nivel de la rama de bardo', () => {
    const c = {...hero('Bardo (Colegio del Valor) 3 / Mago',7),level:10};
    const input = {targets:['b']};
    const [actor,other] = resolve(c,'Inspirar en combate',input,[ally]).characters;
    expect(other.combatInspiration.die).toBe(6);
    expect(resolve(actor,'Inspirar en combate',{...input,id:'next'},[other]).error).toBeTruthy();
    expect(advanceFeatures(other,600).combatInspiration).toBeNull();
  });

  it('valida los fallos de salvación antes de gastar y no vuelve a alternar estados', () => {
    const c = hero('Paladín (Juramento de los Antiguos)');
    expect(resolve(c,'Ira de la naturaleza',{failed:['ogre','ogre']}).error).toBeTruthy();
    expect(resolve(c,'Ira de la naturaleza',{failed:['ogre']}).conditions).toEqual([{id:'ogre',condition:'Restringido'}]);
    expect(resolve(c,'Ira de la naturaleza',{failed:[],savedAll:true}).conditions).toEqual([]);
  });

  it('calcula salto, daño reducido y alcance con sus umbrales', () => {
    expect(jumpDistances(hero('Pícaro (Ladrón)')).longJump).toBe(4.2);
    expect(jumpDistances(hero('Pícaro (Asesino)')).longJump).toBe(3.6);
    expect(resolve(hero('Mago (Escuela de Evocación)'),'Truco potente',{value:9}).damage).toBe(4);
    expect(resolve(hero('Mago (Escuela de Ilusión)'),'Ilusiones mejoradas',{value:3}).message).toContain('21 m');
  });

  it('comparte el gasto del dado de bardo con la mesa incluso sin contador previo', () => {
    const c = hero('Bardo (Colegio del Valor)');
    const table = {turnId:'t', round:1, activeCharacterId:'a'};
    const p = {hero:'a',device:'user',turn:turnId(table),kind:'inspire',ally:'b'};
    const review = bard => evaluateProposal({...newSession(),claims:{a:'user'}},table,p,
      [{charId:'a'},{charId:'b'}],{a:bard,b:ally},[],'cerca');
    const next = spend(c,p,review(c));
    expect(actionFor(next,'Inspirar en combate').balance.current).toBe(2);
    expect(review({...next,classLine:'Hechicero 3'}).error).toBeTruthy();
    expect(review({...next,resources:[{name:'Inspiración Bárdica',current:0}]}).error).toBeTruthy();
  });

  it('aplica el mínimo de Dragón a concentración y pruebas mentales, no a salvaciones normales', async () => {
    const c = hero('Druida (Círculo de las Estrellas)');
    const [active] = resolve(c,'Forma · Dragón').characters;
    const check = (hero,kind,skill) => rollCheck({kind,skill,ability:'sab'},hero,async()=>({rolls:[2]}));
    expect((await check(active,'concentration')).natural).toBe(10);
    expect((await check(active,'skill','percepcion')).natural).toBe(10);
    expect((await check(active,'save')).natural).toBe(2);
    expect((await check(advanceFeatures(active,100),'concentration')).natural).toBe(2);
  });

  it('resuelve el área una vez, con salvaciones, resistencias, inmunidad y objetivos excluidos', () => {
    const c = hero('Clérigo (Dominio de la Luz)');
    const key = actionFor(c, 'Resplandor del alba').key;
    const targets = [enemies[0], ...['resist', 'immune', 'weak', 'none'].map(id => ({
      ...enemies[0], id, profile:{[id]:['Radiante']},
    }))];
    const input = {id:'area',key,rolls:[4,6],saves:{ogre:'saved',resist:'saved',immune:'failed',weak:'failed'}};
    const hit = resolveSubclassAction([c],c.id,input,targets);
    expect(hit.hits.map(h=>h.damage)).toEqual([6,3,0,26]);
    expect(hit.characters[0].resources[0].current).toBe(1);
    expect(resolveSubclassAction([c],c.id,input,targets.slice(1)).error).toBeTruthy();
    expect(c.resources).toEqual([]);
  });

  it('valida el reparto de Gloria antes de gastar y conserva los PG temporales mayores', () => {
    const c = hero('Paladín (Juramento de Gloria)');
    const share = shares => resolve(c,'Castigo inspirador',{rolls:[5,6],shares},[{...ally,hp:{...ally.hp,temp:10}}]);
    for (const invalid of [{a:15},{},{b:1.5},{a:-1},{missing:2}]) expect(share(invalid).error).toBeTruthy();
    expect(c.resources).toEqual([]);
    const result = share({a:7,b:7});
    expect(result.characters.map(h=>h.hp.temp)).toEqual([7,10]);
    expect(result.characters[0].resources[0].current).toBe(1);
  });

  it('guarda y consume portentos individuales incluso con números repetidos', () => {
    const c = hero('Mago (Escuela de Adivinación)');
    const [next] = resolve(c,'Portento',{rolls:[12,12]}).characters;
    const [used] = resolve(next,'Sustituir por 12 · 1',{id:'two'}).characters;
    expect(used.portents).toEqual([12]);
    expect(applyRest(used,'short').portents).toEqual([12]);
    expect(applyRest(used,'long').portents).toBeNull();
  });
});
