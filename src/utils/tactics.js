import { isLairAction } from './combatRules';

export const COLS = 12;
export const ROWS = 8;
export const BOARD_SURFACES = [
  { value: 'stone', label: 'Piedra' },
  { value: 'forest', label: 'Bosque' },
  { value: 'dungeon', label: 'Mazmorra' },
  { value: 'wood', label: 'Madera' },
];
export const validSurface = value => BOARD_SURFACES.some(option => option.value === value);
export function withBoardSurface(terrain, surface) {
  if (!validSurface(surface)) return terrain;
  return { walls: [], ...(terrain || {}), surface };
}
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
  const positions=positionTokens(encounter.entries,barriers(encounter.terrain));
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
export function barriers(terrain) {
  return [...(terrain?.walls || []), ...(terrain?.doors || [])];
}

// Ruta de menor coste en ocho direcciones. Una diagonal no atraviesa una esquina cerrada.
export function movementPath(origin, dest, terrain, occupied = []) {
  if (!validCell(origin) || !validCell(dest) || origin === dest) return null;
  const blocked = new Set([...barriers(terrain), ...occupied]);
  blocked.delete(origin);
  if (blocked.has(dest)) return null;
  const costs = new Map([[origin, 0]]);
  const pending = new Set([origin]);
  const previous = new Map();
  while (pending.size) {
    const from = [...pending].reduce((a,b) => costs.get(a) <= costs.get(b) ? a : b);
    pending.delete(from);
    if (from === dest) break;
    const [x,y] = point(from);
    for (const to of cells) {
      if (blocked.has(to) || measure(from,to) !== 1.5) continue;
      const [u,v] = point(to);
      if (blocked.has(u+y*COLS) && blocked.has(x+v*COLS)) continue;
      const cost = costs.get(from) + (terrain?.difficult?.includes(to) ? 3 : 1.5);
      if (cost >= (costs.get(to) ?? Infinity)) continue;
      costs.set(to,cost);
      previous.set(to,from);
      pending.add(to);
    }
  }
  if (!costs.has(dest)) return null;
  const path = [];
  for (let tile = dest; tile !== origin; tile = previous.get(tile)) path.unshift(tile);
  const trap = path.find(tile => terrain?.traps?.includes(tile));
  const tile = trap ?? dest;
  return { tile, trap, cost: costs.get(tile), path: path.slice(0,path.indexOf(tile)+1) };
}

export function planMove(origin, dest, terrain, occupied, placement = false) {
  if (!validCell(dest) || !validCell(origin) || origin === dest || barriers(terrain).includes(dest)) return null;
  const taken = new Set(occupied);
  if (taken.has(dest)) return null;
  return placement ? {tile:dest,cost:0} : movementPath(origin,dest,terrain,taken);
}

// Sin niebla siguen disponibles los encuentros manuales y las fichas sin casilla.
export function visibleOnMap(map, id) {
  if (!map?.fog?.length) return true;
  return Array.isArray(map.tokens) && map.tokens.some(t =>
    t?.id === id && validCell(t.tile) && !map.fog.includes(t.tile));
}

export function publicMap(entries, terrain) {
  if (!terrain?.shared) return null;
  const fog = [...new Set((terrain.fog || []).filter(validCell))];
  const visible = n => validCell(n) && !fog.includes(n);
  const layers = {};
  if (validSurface(terrain.surface)) layers.surface = terrain.surface;
  for (const key of ['walls','doors','openDoors','difficult']) {
    if (key === 'walls' || terrain[key]?.length) layers[key] = (terrain[key] || []).filter(visible);
  }
  if (fog.length) layers.fog = fog;
  // Use only authoritative positions here. Repositioning missing/invalid tokens with
  // the DM's full barrier set could indirectly reveal an obstacle hidden by fog.
  return { ...layers, tokens: entries.filter(e => visible(e.tile)).map(e => ({
    id:e.id, tile:e.tile, cover:[2,5].includes(e.cover) ? e.cover : 0,
  })) };
}
