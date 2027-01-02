import { applyRest, canStartRest, effectiveMaxHp, hitDiceCounts, hitDiceSpentByType, mod } from './character.js';
import { hasFeat } from './featRules.js';

export const campEvents = [
  'Huellas recientes cruzan el perímetro. La guardia decide si despierta al grupo.',
  'El viento apaga la hoguera. Algo se mueve entre los árboles.',
  'Un viajero pide refugio a cambio de noticias del camino.',
  'La lluvia descubre una inscripción en una piedra cercana.',
  'Se oye una melodía lejana que solo reconoce uno de los viajeros.',
  'Noche tranquila. Alguien comparte un recuerdo de su viaje.',
];

export function campDice(hero) {
  const spent = hitDiceSpentByType(hero);
  return Object.entries(hitDiceCounts(hero?.hitDice)).map(([sides,count])=>({
    sides:Number(sides),left:Math.max(0,count-(spent[sides]||0)),
  })).filter(d=>d.left>0);
}
export function allowsCampRoll(camp, campId, heroId) {
  return !!campId && camp?.id===campId && camp.type==='short' &&
    camp.members.includes(heroId) && !camp.confirmations[heroId]?.ready;
}

// Check again after the network round trip. A dialog may outlive its page or rest.
export async function validateCampRoll(campId, heroId, currentCamp, readRemote) {
  const available = camp => allowsCampRoll(camp,campId,heroId);
  if (!available(currentCamp())) return false;
  if (readRemote && !available(await readRemote())) return false;
  return available(currentCamp());
}

export function spendCampDie(hero,sides,roll,chefRoll = null) {
  if (!canStartRest(hero) || !Number.isInteger(roll) || roll<1 || roll>sides ||
      !campDice(hero).some(d=>d.sides===sides) || hero.hp.current>=effectiveMaxHp(hero)) return hero;
  const spent = hitDiceSpentByType(hero);
  spent[sides]=(spent[sides]||0)+1;
  const conMod = mod(hero.stats.con);
  const minimum = hasFeat(hero, 'durable') ? Math.max(2, conMod * 2) : 1;
  const chefBonus = hasFeat(hero, 'chef') && Number.isInteger(chefRoll) && chefRoll >= 1 && chefRoll <= 8 ? chefRoll : 0;
  const current = Math.min(effectiveMaxHp(hero),hero.hp.current+Math.max(minimum,roll+conMod)+chefBonus);
  return {...hero,hp:{...hero.hp,current},hitDiceSpentByType:spent,
    hitDiceSpent:Object.values(spent).reduce((sum,n)=>sum+n,0),
    ...(hero.hp.current===0 ? {deathSaves:{ok:0,fail:0,stable:false,dead:false}}:{})};
}

export function campStats(hero) {
  const slots = [...Object.values(hero.slots || {}).flat(),...(hero.pactSlots || [])];
  const resources = (hero.resources || []).reduce((n,r)=>n+(Number(r.current)||0),0);
  return {hp:hero.hp.current,slots:slots.filter(Boolean).length,resources,dice:campDice(hero).reduce((n,d)=>n+d.left,0)};
}

export function restSummary(camp, heroes) {
  return heroes.filter(h=>camp.members.includes(h.id) && canStartRest(h)).map(h=>{
    const start = camp.start[h.id] || campStats(h);
    const restored = campStats(applyRest(h,camp.type));
    return {id:h.id,name:h.name,...Object.fromEntries(Object.keys(restored).map(k=>[k,restored[k]-start[k]]))};
  });
}
