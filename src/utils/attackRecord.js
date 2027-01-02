import { completeCriticalDamage, resolveDamage } from './combatSession';
import { damagePool } from './character';

// Se guarda sólo en la pestaña del DM mientras se confirma la reserva.
export function attackReview(result, edit) {
  if (result.error) return null;
  const { hit, damage } = resolveDamage(result, edit);
  return {
    target: result.target.id, hp: result.target.hp, total: result.total,
    attacksUsed: result.actor?.attacksUsed || 0,
    hit, damage, critical: result.critical, formula: result.pool.formula, ac: result.effectiveArmorClass,
    type: result.damageType || '', raw: result.damage, needsDamage: result.needsDamage,
  };
}

export function describeDamage(result, edit) {
  const extra = result.missingCriticalDice && completeCriticalDamage(result, edit.extraRolls);
  const rolled = extra?.detail || result.damageDetail;
  const formula = damagePool(result.pool.formula, result.critical)?.notation || result.pool.formula;
  const original = extra ? Math.max(0, extra.total) : result.damage;
  const raw = Number(edit.damage ?? original);
  const changed = rolled && raw !== original;
  return [
    formula,
    rolled ? rolled + ' = ' + original : [result.baseDetail, 'Total manual ' + raw].filter(Boolean).join(' · '),
    changed && 'Ajustado a ' + raw,
    result.damageType,
  ].filter(Boolean).join(' · ');
}

// El nombre real, la CA y los PG sólo pertenecen al encuentro privado.
export function attackRecord({ id, round, actor, weapon, target, natural, total, hit, critical, damage, detail, recovery }) {
  const bonus = total - natural;
  const impact = 'd20 (' + natural + ') ' + (bonus < 0 ? '− ' : '+ ') + Math.abs(bonus) + ' = ' + total;
  const outcome = hit ? (critical ? 'Crítico' : 'Impacto') + ' · ' + damage + ' de daño' : 'Fallo';
  const hp = hit && target.kind === 'npc' ? target.hp + ' → ' + Math.max(0, target.hp - damage) + ' PG' : '';
  return { id, round, title: actor + ' → ' + target.name + ' · ' + weapon,
    impact, outcome, detail: hit ? detail : '', hp, recovery };
}

export function appendAttack(encounter, record) {
  const records = encounter.attackRecords || [];
  if (records.some(item => item.id === record.id)) return encounter;
  return { ...encounter, attackRecords: [record, ...records] };
}
