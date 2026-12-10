// D&D 5e Utility Functions
export const computeModifier = (stat) => Math.floor((stat - 10) / 2);

export const proficiencyBonus = (level) => Math.floor((level - 1) / 4) + 2;

export const carryingCapacity = (str) => str * 6.8;

export const hpMaxForLevel = (level, conMod, hitDice = 10) => {
  let max = hitDice; // level 1 base
  for (let i = 2; i <= level; i++) {
    max += 1 + conMod; // average level-up HP
  }
  return max;
};

export const passivePerception = (wis, prof, expertise, level) => {
  let base = 10 + computeModifier(wis);
  if (prof) base += proficiencyBonus(level);
  if (expertise) base += proficiencyBonus(level); // expertise adds another prof
  return base;
};

// Roll dice with advantage/disadvantage
export const rollDice = (dice, times = 1, mod = 0, advantage = null) => {
  const results = [];
  let total = 0;
  for (let i = 0; i < times; i++) {
    const r = Math.floor(Math.random() * dice) + 1;
    total += r;
    results.push(r);
  }
  if (advantage === 'max') {
    // choose highest
    total = Math.max(...results);
  } else if (advantage === 'min') {
    // choose lowest
    total = Math.min(...results);
  }
  const finalTotal = total + mod;
  return { total: finalTotal, results, mod, advantage };
};