import { boardSize, planMove, publicMap, squareName, validCell } from './tactics';

// El recorrido enviado describe sólo lo que ya se ve en la mesa.
export function previewMove(map, origin, destination) {
  if (!map?.tokens || !validCell(origin,map) || map.fog?.includes(origin)) return null;
  const occupied = [...map.tokens.map(t=>t.tile), ...(map.fog || [])];
  const route = planMove(origin,destination,{...map,traps:[]},occupied);
  if (!route) return null;
  const {cols,rows} = boardSize(map);
  return {origin,destination,cost:route.cost,path:route.path,cols,rows};
}

export function reviewMove(actor, target, terrain, entries, budget) {
  const changed = {error:'El recorrido cambió. Anula la propuesta y pide elegir de nuevo.'};
  if (!terrain?.enabled || !terrain.shared || actor.tile !== target?.origin ||
      !validCell(target?.destination,terrain) || !Array.isArray(target.path)) return changed;
  const route = previewMove(publicMap(entries,terrain),actor.tile,target.destination);
  if (!route || route.cols !== target.cols || route.rows !== target.rows ||
      route.cost !== target.cost || route.path.length !== target.path.length ||
      route.path.some((cell,i)=>cell !== target.path[i])) return changed;
  if (budget < route.cost) return {error:'El recorrido supera el movimiento restante.'};
  const stop = route.path.findIndex(cell=>terrain.traps?.includes(cell));
  const path = stop < 0 ? route.path : route.path.slice(0,stop+1);
  const tile = path.at(-1);
  const cost = path.reduce((sum,cell)=>sum+(terrain.difficult?.includes(cell)?3:1.5),0);
  return {
    field:null, manual:stop >= 0,
    label:'Mover a '+squareName(tile,terrain)+' · '+cost.toLocaleString('es-ES')+' m',
    move:{origin:actor.tile,tile,cost,path,exhausted:cost===budget,trap:stop>=0},
  };
}

export function movedEntry(entry,origin,route,exhausted) {
  return { ...entry, tile:route.tile, movedMeters:(entry.movedMeters || 0)+route.cost,
    movementUsed:exhausted, lastMoveRoute:[origin,...route.path] };
}

export function applyPlayerMove(encounter,id,move) {
  return {
    ...encounter,
    terrain:move.trap ? {...encounter.terrain,traps:encounter.terrain.traps.filter(t=>t!==move.tile)} : encounter.terrain,
    entries:encounter.entries.map(e=>e.id===id ? movedEntry(e,move.origin,move,move.exhausted) : e),
  };
}
