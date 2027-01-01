import { damagePool, effectiveRollMode, mod, signed } from './character';
import { enraged, monsterProfile } from './monsterRules';

export function monsterWeapons(entry) {
  const base = { ...entry.attackInfo, id:'base', name:entry.atkName || 'Ataque', bonus:entry.atkBonus ?? 0, damage:entry.atkDmg || '' };
  const extras = entry.profile?.attacks;
  return [base,...(Array.isArray(extras) ? extras.filter(a=>a?.id && a.id!=='base') : [])];
}

export function selectedWeapon(entry) {
  const list = monsterWeapons(entry);
  return list.find(a=>a.id===entry.selectedAttackId) || list[0];
}

export function attackBonus(entry,weapon) {
  return Number(weapon.bonus || 0)+(enraged(entry) ? Number(monsterProfile(entry).phaseBonus) : 0);
}

export function weaponLabel(entry,weapon=selectedWeapon(entry)) {
  return [weapon.name || 'Ataque',signed(attackBonus(entry,weapon)),weapon.damage,weapon.damageType].filter(Boolean).join(' · ');
}

export function validMonsterDamage(formula) {
  const pool = damagePool(formula);
  return !!pool?.dice.length && pool.dice.length<=30 &&
    !Array.from(formula.matchAll(/(\d*)d(\d+)/gi)).some(([,n,s])=>n==='0' || +s<2 || +s>1000);
}

export function validMonsterAbility(ability) {
  if (!ability || typeof ability !== 'object' || typeof ability.name !== 'string' || !ability.name.trim()) return false;
  if (ability.kind === 'passive') return !ability.effect || ability.effect === 'narrative';
  const effect = ability.effect || 'narrative';
  if (!['narrative','damage','saveDamage','heal','condition'].includes(effect)) return false;
  if (['damage','saveDamage','heal'].includes(effect) && !validMonsterDamage(ability.formula)) return false;
  if (effect === 'saveDamage' && (!ability.save || !Number.isInteger(Number(ability.dc)) || Number(ability.dc) < 1)) return false;
  if (effect === 'condition' && Boolean(ability.save) !== Boolean(Number(ability.dc))) return false;
  if (effect === 'condition' && ability.save && (!Number.isInteger(Number(ability.dc)) || Number(ability.dc) < 1)) return false;
  if (effect === 'condition' && typeof ability.condition !== 'string') return false;
  return true;
}

export function weaponPatch(entry,weapon) {
  const {id,name,bonus,damage,...info} = weapon;
  if (id==='base') return {atkName:name,atkBonus:bonus,atkDmg:damage,attackInfo:info};
  const existing=monsterWeapons(entry).slice(1);
  const attacks = existing.some(a=>a.id===id) ? existing.map(a=>a.id===id ? weapon : a) : [...existing,weapon];
  return {profile:{...entry.profile,attacks}};
}

const present = value => value!=='' && value!=null && Number.isFinite(Number(value));
export function monsterCheck(entry,attr,skill) {
  const profile = entry.profile || {};
  const key = skill || attr;
  const manual = skill ? profile.skills?.[key] : attr==='con' ? profile.conSave : profile.saves?.[attr];
  if (present(manual)) return {bonus:Number(manual),source:'Total manual'};
  const score = profile.stats?.[attr];
  if (!present(score)) return {bonus:null,source:'Indica '+attr.toUpperCase()+' o un total manual.'};
  const trained = profile.trained?.[key];
  if (trained && !present(profile.proficiency)) return {bonus:null,source:'Falta el bono de competencia.'};
  const proficiency = trained ? Number(profile.proficiency) : 0;
  return {bonus:mod(score)+proficiency,source:attr.toUpperCase()+' '+signed(mod(score))+
    (trained ? ' y competencia '+signed(proficiency) : '')};
}

export function monsterCheckMode(entry,skill,requested,trait) {
  const natural = effectiveRollMode(entry,'ability','normal',skill.attr,skill.key).mode;
  const adv = natural==='adv' || requested==='adv' || !!trait;
  const dis = natural==='dis' || requested==='dis';
  return {mode:adv===dis ? 'normal' : adv ? 'adv' : 'dis',cancelled:adv && dis,natural};
}

export function abilityStatus(entry,ability,activeId) {
  const resource = entry.abilityState?.[ability.id] || {};
  const remaining = ability.uses>0 ? Math.max(0,ability.uses-(resource.spent || 0)) : null;
  const active = entry.id===activeId;
  const reaction = ability.kind==='reaction';
  const blocked = effectiveRollMode(entry,'attack').cannotAct ? 'No puede actuar' :
    !activeId ? 'Inicia el combate' : !active && !reaction ? 'Espera su turno' :
    reaction && entry.reactionUsed ? 'Reacción utilizada' :
    !reaction && (entry.actionUsed || entry.strikesUsed) ? 'Acción utilizada' : '';
  if (remaining===0 && !(resource.waiting && ability.recharge)) return {remaining,reason:'Sin usos'};
  if (resource.waiting && ability.recharge) {
    const reason = !active || resource.rolled ? 'Recarga en su próximo turno' : blocked;
    return {remaining,reason,canRecharge:!reason};
  }
  return {remaining,reason:blocked};
}

export function spendAbility(entry,ability,activeId,die) {
  const status = abilityStatus(entry,ability,activeId);
  if (ability.kind==='passive' || status.reason || !!status.canRecharge !== (die!=null)) return null;
  const prior=entry.abilityState?.[ability.id];
  const state = die!=null ? {...prior,waiting:die<ability.recharge,rolled:true} :
    {spent:(prior?.spent || 0)+1,waiting:!!ability.recharge,rolled:true};
  return {abilityState:{...entry.abilityState,[ability.id]:state},
    ...(die!=null ? {} : ability.kind==='reaction' ? {reactionUsed:true} : {actionUsed:true})};
}
