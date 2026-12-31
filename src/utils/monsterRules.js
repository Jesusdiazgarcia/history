import { hasFeat, featChoicesFor } from './featRules.js';

export const damageTypes = ['Ácido','Contundente','Cortante','Frío','Fuego','Fuerza','Necrótico','Perforante','Psíquico','Radiante','Relámpago','Trueno','Veneno'];
const profiles = {
  Goblin: { skill:'Escapar u ocultarse', tactic:'Busca cobertura después de atacar.' },
  Esqueleto: { immune:['Veneno'], weak:['Contundente'], tactic:'Bloquea el paso hacia su guardián.' },
  Bandido: { tactic:'Busca la ayuda de otro bandido o negocia una retirada.' },
  Lobo: { tactic:'Tácticas de manada · intenta rodear a una presa junto a otro lobo.', retreat:'Busca refugio con la manada o intenta huir.' },
  Orco: { skill:'Embestida', tactic:'Acorta la distancia hasta un enemigo aislado.' },
  Zombi: { immune:['Veneno'], tactic:'Presiona al enemigo más cercano. Revisa Fortaleza de muerto viviente al llegar a 0 PG.' },
  Cultista: { tactic:'Protege al líder del culto y el lugar del ritual.' },
  'Araña Gigante': { skill:'Telaraña', recharge:5, tactic:'Inmoviliza a un objetivo antes de acercarte.' },
  Ogro: { tactic:'Ocupa un paso estrecho y amenaza a los rivales cercanos.' },
  'Oso Lechuza': { strikes:2, tactic:'Sentidos agudos · busca a los rivales ocultos y presiona con dos ataques.' },
};

export function monsterProfile(e) {
  const base = (e.phaseStarted && e.profile?.form) || e.name?.replace(/\s+\(\d+\)$/,'');
  const profile = { strikes:1, recharge:0, legendary:0, phase:0, phaseBonus:0, immune:[], weak:[], resist:[],
    ...profiles[base], ...e.profile };
  if (e.phaseStarted && profile.behavior==='assault') profile.strikes = Math.min(7,profile.strikes+1);
  return profile;
}
export function enraged(e) {
  return e.hp > 0 && (!!e.phaseStarted || e.hp * 100 <= monsterProfile(e).phase * e.maxHp);
}

export function phaseTransition(entry, hp, monsters, uid = () => crypto.randomUUID()) {
  const p = monsterProfile(entry);
  const threshold = p.phase * entry.maxHp / 100;
  if (!p.phase || entry.phaseStarted || hp <= 0 || entry.hp <= threshold || hp > threshold) return null;
  const form = monsters.find(m=>m.name===p.form);
  const ally = monsters.find(m=>m.name===p.reinforcement);
  const { name, ac, atkName, atkBonus, atkDmg } = entry;
  const changes = { phaseStarted:true, originalForm:{ name, ac, atkName, atkBonus, atkDmg } };
  const messages = [name+' · '+(p.phaseName || 'Fase 2')];
  if (form) {
    Object.assign(changes.originalForm,{selectedAttackId:entry.selectedAttackId || 'base',attackInfo:entry.attackInfo || {}});
    Object.assign(changes,{selectedAttackId:'base',attackInfo:{}});
    Object.assign(changes,{ name:form.name+' · '+name, ac:form.ac, atkName:form.atkName, atkBonus:form.atkBonus, atkDmg:form.atkDmg });
    messages.push('Se transforma en '+form.name);
  }
  if (p.behavior==='guard') {
    changes.ac = Number(changes.ac ?? ac)+2;
    messages.push('Defensa +2 CA');
  } else if (p.behavior==='assault') messages.push('Asalto +1 ataque');
  else if (p.behavior==='recharge') {
    changes.spentSkill = false;
    changes.skillUsed = false;
    messages.push('Recupera su habilidad');
  }
  const count = ally ? Math.max(1,Math.min(4,Number(p.reinforcementCount)||1)) : 0;
  const reinforcements = Array.from({length:count},(_,i)=>({
    id:uid(), kind:'npc', reinforcementOf:entry.id, name:ally.name+' ('+(i+1)+')',
    init:entry.init-1, initBonus:ally.bonus, hp:ally.hp, maxHp:ally.hp, ac:ally.ac, xp:ally.xp,
    atkName:ally.atkName, atkBonus:ally.atkBonus, atkDmg:ally.atkDmg, conditions:[], effects:[],
  }));
  if (count) messages.push('Refuerzos · '+count+' × '+ally.name);
  return { changes, reinforcements, message:messages.join(' · ') };
}

export function initialForm(entry) {
  if (!entry.phaseStarted && !entry.reinforcementOf && !entry.pendingImpact && !entry.spellChecks?.length) return entry;
  const original = {...entry,...entry.originalForm};
  for (const key of ['originalForm','phaseStarted','reinforcementOf','pendingImpact','spellChecks']) delete original[key];
  return original;
}
export function adjustedDamage(entry, amount, type, attacker = null) {
  const hit = Math.max(0, Math.trunc(Number(amount) || 0));
  if (entry?.kind !== 'npc' || !type) return hit;
  const damage = damageTypes.find(t=>String(type).toLowerCase().startsWith(t.toLowerCase()));
  const { immune, resist, weak } = monsterProfile(entry);
  if (!damage || immune.includes(damage)) return damage ? 0 : hit;
  const elementalMastery = hasFeat(attacker, 'adepto-elemental') &&
    featChoicesFor(attacker, 'adepto-elemental').element?.toLowerCase() === damage.toLowerCase();
  const afterResistance = resist.includes(damage) && !elementalMastery &&
    !(damage === 'Veneno' && hasFeat(attacker, 'envenenador')) ? Math.floor(hit/2) : hit;
  return weak.includes(damage) ? afterResistance * 2 : afterResistance;
}

export function canRecharge(entry) {
  return entry.kind==='npc' && !!entry.spentSkill && !entry.skillUsed && !entry.rechargeRolled &&
    monsterProfile(entry).recharge>0;
}

export function startMonsterTurn(entry) {
  if (entry.kind !== 'npc') return entry;
  const refreshed = entry.abilityState && Object.fromEntries(Object.entries(entry.abilityState)
    .map(([key,state])=>[key,{...state,rolled:false}]));
  return {...entry, ...(refreshed ? {abilityState:refreshed} : {}),
    strikesUsed:0, legendaryUsed:0, rechargeRolled:false, skillUsed:false, lastLegendaryTurn:null};
}
export function monsterHint(entry) {
  if (!entry || entry.kind !== 'npc' || entry.hp <= 0 || entry.lair) return '';
  const p = monsterProfile(entry);
  if (enraged(entry)) return 'Fase 2 · ' + (p.phaseName || 'Furia') + ' · +' + p.phaseBonus + ' al ataque';
  if (entry.hp <= entry.maxHp/4) return p.retreat || 'En peligro. Considera cubrirse, pedir ayuda o retirarse.';
  return p.tactic || 'Revisa cobertura y distancia antes de atacar.';
}
