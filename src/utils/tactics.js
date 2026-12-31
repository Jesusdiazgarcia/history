import { isLairAction } from './combatRules';

export const COLS = 12;
export const ROWS = 8;
export function boardSize(terrain) {
  const cols=Number(terrain?.cols), rows=Number(terrain?.rows);
  return {cols:Number.isInteger(cols)&&cols>=12&&cols<=40?cols:COLS,
    rows:Number.isInteger(rows)&&rows>=8&&rows<=30?rows:ROWS};
}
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
export const cellsFor = terrain => Array.from({length:boardSize(terrain).cols*boardSize(terrain).rows},(_,i)=>i);
export const validCell = (cell,terrain) => Number.isInteger(cell) && cell >= 0 && cell < boardSize(terrain).cols*boardSize(terrain).rows;
export const point = (cell,cols=COLS) => [cell % cols, Math.floor(cell / cols)];
export const squareName = (cell,terrain) => {
  let index=cell%boardSize(terrain).cols+1, label='';
  while(index){index--;label=String.fromCharCode(65+index%26)+label;index=Math.floor(index/26);}
  return label+(Math.floor(cell/boardSize(terrain).cols)+1);
};
export const measure = (a,b,terrain) => {
  if (!validCell(a,terrain) || !validCell(b,terrain)) return null;
  const {cols}=boardSize(terrain);
  const [x,y] = point(a,cols), [u,v] = point(b,cols);
  return Math.max(Math.abs(x-u), Math.abs(y-v)) * 1.5;
};
export function closeAttack(a,b,fallback,terrain) {
  const distance = measure(a?.tile,b?.tile,terrain);
  return distance == null ? fallback : distance <= 1.5;
}

export function inArea(cell, center, radius, shape,terrain) {
  if (!validCell(center,terrain) || !validCell(cell,terrain)) return false;
  if (shape==='square') return measure(cell,center,terrain)<=radius;
  const {cols}=boardSize(terrain);
  const [x,y]=point(cell,cols), [cx,cy]=point(center,cols);
  return Math.hypot(x-cx,y-cy)*1.5<=radius;
}

export function settleTokens(encounter) {
  if (!encounter.terrain?.enabled) return encounter;
  const positions=positionTokens(encounter.entries,barriers(encounter.terrain),encounter.terrain);
  if (encounter.entries.every(e=>e.tile===positions.get(e.id))) return encounter;
  return {...encounter,entries:encounter.entries.map(e=>({...e,tile:positions.get(e.id)}))};
}

export function obstructed(a,b,walls,terrain) {
  const {cols}=boardSize(terrain);
  const steps = measure(a,b,terrain) / 1.5;
  if (!steps || !walls?.length) return false;
  const [x,y] = point(a,cols), [u,v] = point(b,cols);
  for (let i = 1; i < steps; i++) {
    const square = Math.round(x+(u-x)*i/steps) + cols*Math.round(y+(v-y)*i/steps);
    if (walls.includes(square)) return true;
  }
  return false;
}

export function positionTokens(entries, walls = [],terrain) {
  const {cols,rows}=boardSize(terrain), boardCells=cellsFor(terrain);
  const occupied = new Set(walls);
  const positions = new Map();
  const tokens = entries.filter(e => !isLairAction(e)).sort((a,b) => a.id.localeCompare(b.id));
  for (const e of tokens) {
    if (!validCell(e.tile,terrain) || occupied.has(e.tile)) continue;
    positions.set(e.id,e.tile);
    occupied.add(e.tile);
  }
  for (const e of tokens) {
    if (positions.has(e.id)) continue;
    const origin = (e.kind === 'hero' || e.side === 'ally' ? 2 : cols-3) + cols * Math.floor(rows/2);
    const cost = i => 3 * Math.abs(i % cols - origin % cols) + Math.abs(Math.floor(i / cols) - Math.floor(rows/2));
    const tile = boardCells.filter(i => !occupied.has(i)).sort((a,b) => cost(a) - cost(b))[0];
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
  const {cols}=boardSize(terrain), boardCells=cellsFor(terrain);
  if (!validCell(origin,terrain) || !validCell(dest,terrain) || origin === dest) return null;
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
    const [x,y] = point(from,cols);
    for (const to of boardCells) {
      if (blocked.has(to) || measure(from,to,terrain) !== 1.5) continue;
      const [u,v] = point(to,cols);
      if (blocked.has(u+y*cols) && blocked.has(x+v*cols)) continue;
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
  if (!validCell(dest,terrain) || !validCell(origin,terrain) || origin === dest || barriers(terrain).includes(dest)) return null;
  const taken = new Set(occupied);
  if (taken.has(dest)) return null;
  return placement ? {tile:dest,cost:0} : movementPath(origin,dest,terrain,taken);
}

// Sin niebla siguen disponibles los encuentros manuales y las fichas sin casilla.
export function visibleOnMap(map, id) {
  if (!map?.fog?.length) return true;
  return Array.isArray(map.tokens) && map.tokens.some(t =>
    t?.id === id && validCell(t.tile,map) && !map.fog.includes(t.tile));
}

// Los puntos son indicaciones del DM, independientes del cálculo de movimiento.
export function validMapSignal(cells, terrain) {
  return Array.isArray(cells) && cells.length > 0 &&
    cells.length <= boardSize(terrain).cols * boardSize(terrain).rows &&
    cells.every(cell => validCell(cell, terrain));
}

export function publicMap(entries, terrain, signal) {
  if (!terrain?.shared) return null;
  const fog = [...new Set((terrain.fog || []).filter(n=>validCell(n,terrain)))];
  const visible = n => validCell(n,terrain) && !fog.includes(n);
  const layers = {};
  const {cols,rows}=boardSize(terrain);
  if (cols!==COLS || rows!==ROWS) {layers.cols=cols;layers.rows=rows;}
  if (validSurface(terrain.surface)) layers.surface = terrain.surface;
  // A complete image can reveal rooms behind the fog. Keep it DM-only while any fog is active.
  if (!fog.length && typeof terrain.mapImageUrl === 'string' && /^https:\/\//i.test(terrain.mapImageUrl))
    Object.assign(layers, {mapImageUrl:terrain.mapImageUrl,
      imageScale:Math.max(75,Math.min(160,Number(terrain.imageScale)||100)),
      imageOffsetX:Math.max(-20,Math.min(20,Number(terrain.imageOffsetX)||0)),
      imageOffsetY:Math.max(-20,Math.min(20,Number(terrain.imageOffsetY)||0))});
  if (layers.mapImageUrl && validMapSignal(signal, terrain)) layers.signal = [...signal];
  if (terrain.tileTypes && typeof terrain.tileTypes === 'object') {
    layers.tileTypes = Object.fromEntries(Object.entries(terrain.tileTypes)
      .filter(([cell, type]) => validCell(Number(cell),terrain) && visible(Number(cell)) &&
        ['grass','earth','stone','wood','water','mud','snow'].includes(type)));
  }
  if (Array.isArray(terrain.objects)) {
    layers.objects = terrain.objects.filter(object => object && validCell(object.cell,terrain) && visible(object.cell) &&
      ['tree','rock','column','chest','campfire'].includes(object.kind))
      .map(({id,cell,kind}) => ({id:String(id).slice(0,64),cell,kind}));
  }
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
