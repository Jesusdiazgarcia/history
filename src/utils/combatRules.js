export function resolveAttackRoll(naturalRoll, bonus, targetArmorClass) {
  const natural = Number(naturalRoll);
  const total = natural + (Number(bonus) || 0);

  return {
    total,
    hit: natural === 20 || (natural !== 1 && total >= targetArmorClass),
    critical: natural === 20,
  };
}
