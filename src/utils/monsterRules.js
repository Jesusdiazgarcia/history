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
  return { strikes:1, recharge:0, legendary:0, phase:0, phaseBonus:0, immune:[], weak:[], resist:[],
    ...profiles[e.name?.replace(/\s+\(\d+\)$/,'')], ...e.profile };
}
export function enraged(e) {
  return e.hp > 0 && e.hp * 100 <= monsterProfile(e).phase * e.maxHp;
}
export function adjustedDamage(entry, amount, type) {
  const hit = Math.max(0, Math.trunc(Number(amount) || 0));
  if (entry?.kind !== 'npc' || !type) return hit;
  const damage = damageTypes.find(t=>String(type).toLowerCase().startsWith(t.toLowerCase()));
  const { immune, resist, weak } = monsterProfile(entry);
  if (!damage || immune.includes(damage)) return damage ? 0 : hit;
  const afterResistance = resist.includes(damage) ? Math.floor(hit/2) : hit;
  return weak.includes(damage) ? afterResistance * 2 : afterResistance;
}

export function canRecharge(entry) {
  return entry.kind==='npc' && !!entry.spentSkill && !entry.skillUsed && !entry.rechargeRolled &&
    monsterProfile(entry).recharge>0;
}

export function startMonsterTurn(entry) {
  if (entry.kind !== 'npc') return entry;
  return {...entry, strikesUsed:0, legendaryUsed:0, rechargeRolled:false, skillUsed:false, lastLegendaryTurn:null};
}
export function monsterHint(entry) {
  if (!entry || entry.kind !== 'npc' || entry.hp <= 0 || entry.lair) return '';
  const p = monsterProfile(entry);
  if (enraged(entry)) return 'Fase 2 · ' + (p.phaseName || 'Furia') + ' · +' + p.phaseBonus + ' al ataque';
  if (entry.hp <= entry.maxHp/4) return p.retreat || 'En peligro. Considera cubrirse, pedir ayuda o retirarse.';
  return p.tactic || 'Revisa cobertura y distancia antes de atacar.';
}
