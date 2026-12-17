export function explainCheck(result) {
  const {mode, natural, attack, autoFail, success, critical, cover, rawDamage, damage} = result;
  const parts = [];
  if (mode==='adv') parts.push('Con ventaja se usa el mayor dado ('+natural+').');
  if (mode==='dis') parts.push('Con desventaja se usa el menor dado ('+natural+').');
  if (autoFail && !attack) parts.push('Una condición causa un fallo automático.');
  else if (attack && natural===1) parts.push('Un 1 natural falla aunque el total alcance la CA.');
  else if (attack && natural===20) parts.push('Un 20 natural impacta automáticamente.');
  else parts.push((success?'El total alcanza ':'El total queda por debajo de ')+(attack?'la CA.':'la CD.'));
  if (cover) parts.push('La cobertura suma '+cover+' a la CA.');
  if (critical) parts.push('El crítico duplica los dados de daño.');
  if (damage!=null && rawDamage!=null && damage!==rawDamage) parts.push('Las defensas cambian el daño de '+rawDamage+' a '+damage+'.');
  return parts.join(' ');
}

export const focusByClass = {
  'Bárbaro':'Fuerza','Guerrero':'Fuerza o Destreza según el arma','Paladín':'Fuerza y Carisma',
  'Explorador':'Destreza y Sabiduría','Pícaro':'Destreza','Monje':'Destreza y Sabiduría',
  'Clérigo':'Sabiduría','Druida':'Sabiduría','Mago':'Inteligencia','Hechicero':'Carisma',
  'Bardo':'Carisma','Brujo':'Carisma',
};
