import { isLairAction } from './combatRules';

export const COLS = 12;
export const ROWS = 8;
export const cells = Array.from({ length: COLS * ROWS }, (_, i) => i);
export const validCell = cell => Number.isInteger(cell) && cell >= 0 && cell < cells.length;
export const point = cell => [cell % COLS, Math.floor(cell / COLS)];
export const squareName = cell => String.fromCharCode(65 + cell % COLS) + (Math.floor(cell / COLS) + 1);
export const measure = (a,b) => {
  if (!validCell(a) || !validCell(b)) return null;
  const [x,y] = point(a), [u,v] = point(b);
  return Math.max(Math.abs(x-u), Math.abs(y-v)) * 1.5;
};
export function closeAttack(a,b,fallback) {
  const distance = measure(a?.tile,b?.tile);
  return distance == null ? fallback : distance <= 1.5;
}

export function inArea(cell, center, radius, shape) {
  if (!validCell(center) || !validCell(cell)) return false;
  if (shape==='square') return measure(cell,center)<=radius;
  const [x,y]=point(cell), [cx,cy]=point(center);
  return Math.hypot(x-cx,y-cy)*1.5<=radius;
}

export function settleTokens(encounter) {
  if (!encounter.terrain?.enabled) return encounter;
  const positions=positionTokens(encounter.entries,encounter.terrain.walls);
  if (encounter.entries.every(e=>e.tile===positions.get(e.id))) return encounter;
  return {...encounter,entries:encounter.entries.map(e=>({...e,tile:positions.get(e.id)}))};
}

export function obstructed(a,b,walls) {
  const steps = measure(a,b) / 1.5;
  if (!steps || !walls?.length) return false;
  const [x,y] = point(a), [u,v] = point(b);
  for (let i = 1; i < steps; i++) {
    const square = Math.round(x+(u-x)*i/steps) + COLS*Math.round(y+(v-y)*i/steps);
    if (walls.includes(square)) return true;
  }
  return false;
}

export function positionTokens(entries, walls = []) {
  const occupied = new Set(walls);
  const positions = new Map();
  const tokens = entries.filter(e => !isLairAction(e)).sort((a,b) => a.id.localeCompare(b.id));
  for (const e of tokens) {
    if (!validCell(e.tile) || occupied.has(e.tile)) continue;
    positions.set(e.id,e.tile);
    occupied.add(e.tile);
  }
  for (const e of tokens) {
    if (positions.has(e.id)) continue;
    const origin = (e.kind === 'hero' || e.side === 'ally' ? 2 : 9) + COLS * 3;
    const cost = i => 3 * Math.abs(i % COLS - origin % COLS) + Math.abs(Math.floor(i / COLS) - 3);
    const tile = cells.filter(i => !occupied.has(i)).sort((a,b) => cost(a) - cost(b))[0];
    if (tile != null) {
      positions.set(e.id,tile);
      occupied.add(tile);
    }
  }
  return positions;
}

// Only transmit the visible pieces and terrain, never an NPC sheet or the DM's selection.
export function publicMap(entries, terrain) {
  if (!terrain?.shared) return null;
  const walls = (terrain.walls || []).filter(validCell);
  const positions = positionTokens(entries,walls);
  return { walls, tokens: entries.filter(e => positions.has(e.id)).map(e => ({
    id:e.id, tile:positions.get(e.id), cover:[2,5].includes(e.cover) ? e.cover : 0,
  })) };
}
