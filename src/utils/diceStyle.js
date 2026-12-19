const key = 'dd5e-dice-style-v1';
const classic = {
  4: '#dc2626', 6: '#2563eb', 8: '#16a34a', 10: '#d97706',
  12: '#0f9f92', 20: '#ca8a04', 100: '#64748b',
};

export const materials = [
  { id: 'default', name: 'Clásico', color: '#ca8a04', light: '#ffda82' },
  { id: 'obsidian', name: 'Obsidiana', color: '#372357', light: '#c293ff' },
  { id: 'jade', name: 'Jade', color: '#087966', light: '#6dffcf' },
  { id: 'ivory', name: 'Marfil', color: '#e8d2a5', light: '#fff1b4' },
  { id: 'bronze', name: 'Bronce', color: '#a04b22', light: '#ffa45b' },
];

export function readDiceStyle() {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* Sesión sin almacenamiento. */ }
  return {
    material: materials.find(item => item.id === saved?.material) || materials[0],
    trails: saved?.trails !== false,
  };
}

export function saveDiceStyle({ material, trails }) {
  try { localStorage.setItem(key, JSON.stringify({ material: material.id, trails })); }
  catch { /* Conserva la elección en memoria. */ }
}

export function dieColor(material, sides) {
  return material.id === 'default' ? classic[sides] || '#c9a35e' : material.color;
}

// Solo se anuncia el d20 que cuenta. Dos pruebas separadas no son ventaja.
export function dieEvent({ dice, mode, attack, deferCritical }, rolls) {
  if (!rolls || rolls.length !== dice.length || !dice.every(sides => sides === 20)) return null;
  let natural;
  if (dice.length === 1) natural = rolls[0];
  else if (dice.length === 2 && mode === 'adv') natural = Math.max(...rolls);
  else if (dice.length === 2 && mode === 'dis') natural = Math.min(...rolls);
  if (natural === 20 && attack && deferCritical) return null;
  if (natural === 20) return attack ? '¡Golpe crítico!' : '20 natural';
  if (natural === 1) return attack ? '¡Pifia!' : '1 natural';
  return null;
}
