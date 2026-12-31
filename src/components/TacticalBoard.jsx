import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import AppSelect from './AppSelect';
import { cellsFor, boardSize, measure, point, positionTokens, squareName, obstructed, inArea } from '../utils/tactics';
import { previewMove } from '../utils/playerMovement';
import { SPELLS } from '../data/dndData';
import { preparedIdsFor } from '../utils/subclassSpells';
import CombatantPortrait from '../pages/combat/CombatantPortrait';
import Icon from './Icon';
import './TableTools.css';
import { barriers, BOARD_SURFACES, planMove, validCell, validMapSignal, validSurface } from '../utils/tactics';
import { remainingMovement } from '../utils/turnOptions';

const metres = n => n.toLocaleString('es-ES') + ' m';
const TILE_TYPES = [
  { id:'grass', label:'Hierba' }, { id:'earth', label:'Tierra' }, { id:'stone', label:'Piedra' },
  { id:'wood', label:'Madera' }, { id:'water', label:'Agua' }, { id:'mud', label:'Barro' }, { id:'snow', label:'Nieve' },
];
const DECOR = [{id:'tree',label:'Árbol',icon:'♠'},{id:'rock',label:'Roca',icon:'◆'},
  {id:'column',label:'Columna',icon:'●'},{id:'chest',label:'Cofre',icon:'▣'},
  {id:'campfire',label:'Hoguera',icon:'♨'}];
const PRESETS = [
  {id:'woodland-road',name:'Camino del bosque',surface:'forest',tileTypes:{35:'earth',36:'earth',37:'earth',47:'earth',48:'earth',49:'earth'},objects:[{id:'p1',cell:14,kind:'tree'},{id:'p2',cell:21,kind:'rock'},{id:'p3',cell:73,kind:'tree'}]},
  {id:'tavern',name:'Taberna',surface:'wood',walls:[13,14,15,16,17,18,25,37,49,61,73,74,75,76,77,78],objects:[{id:'p1',cell:40,kind:'chest'},{id:'p2',cell:44,kind:'column'}]},
  {id:'crypt',name:'Cripta',surface:'dungeon',walls:[13,14,15,16,17,18,61,62,63,64,65,66],doors:[25,37],objects:[{id:'p1',cell:42,kind:'column'},{id:'p2',cell:45,kind:'chest'}]},
  {id:'cavern',name:'Caverna',surface:'stone',tileTypes:{28:'water',29:'water',40:'water',41:'water',64:'mud',65:'mud'},objects:[{id:'p1',cell:18,kind:'rock'},{id:'p2',cell:53,kind:'rock'}]},
  {id:'castle',name:'Patio del castillo',surface:'stone',walls:[14,15,16,17,18,26,38,50,62,74],objects:[{id:'p1',cell:39,kind:'column'},{id:'p2',cell:43,kind:'column'}]},
  {id:'mine',name:'Mina abandonada',surface:'dungeon',tileTypes:{26:'earth',27:'earth',38:'earth',39:'earth',50:'earth',51:'earth'},walls:[13,22,70,79],objects:[{id:'p1',cell:30,kind:'rock'},{id:'p2',cell:67,kind:'campfire'}]},
];

export function SharedMap({ table, heroId, targetId, onTarget, movement, onMove, moveButton }) {
  if (!Array.isArray(table?.map?.tokens) || !Array.isArray(table.combatants)) return null;
  const entries = table.map.tokens.flatMap(token => {
    if (!validCell(token?.tile,table.map) || table.map.fog?.includes(token.tile)) return [];
    const entity = table.combatants.find(e => e?.id === token.id);
    return entity ? [{ ...entity, tile: token.tile, cover: token.cover }] : [];
  });
  const active = table.combatants.find(c => c?.active);
  return <TacticalBoard entries={entries} activeId={active?.id} turnId={table.turnId} round={table.round}
    myTurn={!!heroId && active?.characterId === heroId} movement={movement}
    heroId={heroId} targetId={targetId} onTarget={onTarget}
    onMove={onMove} moveButton={moveButton}
    terrain={table.map} mapSignal={table.map.fog?.length ? undefined : table.map.signal} nameOf={e => e.name} />;
}

function MapSignal({ cells, cols, rows, occupied }) {
  const points = cells.map(cell => point(cell,cols).map(n => n + .5));
  const [x,y] = points.at(-1);
  return <>
    {points.length > 1 && <svg className="map-line map-signal" viewBox={`0 0 ${cols} ${rows}`} aria-hidden="true">
      <polyline points={points.join(' ')} stroke="#091320" strokeWidth=".14" />
      <polyline points={points.join(' ')} stroke="currentColor" strokeWidth=".075" strokeDasharray=".16 .11" />
      <circle cx={points[0][0]} cy={points[0][1]} r=".1" fill="currentColor" stroke="#091320" strokeWidth=".04" />
    </svg>}
    <svg className="map-line map-signal map-signal-pin" viewBox={`0 0 ${cols} ${rows}`} aria-hidden="true">
      <g transform={occupied ? `translate(${x-.29} ${y-.29}) scale(.44)` : `translate(${x} ${y}) scale(.8)`}>
        <path d="M0 -.43 .43 0 0 .43 -.43 0Z" fill="#091320" stroke="#091320" strokeWidth=".1" />
        <path d="M0 -.43 .43 0 0 .43 -.43 0Z" stroke="currentColor" strokeWidth=".07" />
        <circle r=".12" fill="currentColor" />
      </g>
    </svg>
  </>;
}

function LargeMap({ children, close }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} aria-label="Tablero táctico ampliado" className="table-tool large-map"
    onCancel={close}>{children}</dialog>;
}

export function TacticalBoard({ entries, activeId, heroes = {}, terrain, nameOf, update, selectArea, aim, setCover, mapSignal, onSignal,
  sharing, heroId, targetId, onTarget, onMove, moveButton, changeSurface, turnId, round, myTurn, movement, sceneRef, campaignId }) {
  const surface = validSurface(terrain?.surface) ? terrain.surface : 'stone';
  const {cols,rows}=boardSize(terrain);
  const mapCells=cellsFor(terrain);
  const [expanded, setExpanded] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState(null);
  const [tool, setTool] = useState(update ? 'move' : onTarget ? 'target' : 'measure');
  const turnKey = JSON.stringify([turnId, round, activeId]);
  const [previousTurn, setPreviousTurn] = useState(turnKey);
  const [focus, setFocus] = useState('');
  const [end, setEnd] = useState(null);
  const [reach, setReach] = useState(1.5);
  const [radius, setRadius] = useState(3);
  const [shape,setShape] = useState('circle');
  const [over, setOver] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [placement, setPlacement] = useState(false);
  const libraryKey = `dd5e-tactical-maps-v1-${campaignId || 'local'}`;
  const [savedMaps, setSavedMaps] = useState(() => {
    try {
      const value = JSON.parse(localStorage.getItem(libraryKey) || '[]');
      return Array.isArray(value) ? value.filter(map => map && typeof map.id === 'string' &&
        typeof map.name === 'string' && map.terrain && Array.isArray(map.terrain.walls)) : [];
    } catch { return []; }
  });
  const [mapName, setMapName] = useState('');
  const [mapChoice, setMapChoice] = useState('');
  const [mapImageUrl, setMapImageUrl] = useState('');
  const drag = useRef(null);
  const handledPress = useRef(false);
  const brushedCells = useRef(new Set());
  const grid = useRef(null);
  if (previousTurn !== turnKey) {
    setPreviousTurn(turnKey);
    setFocus('');
    setEnd(null);
    setOver(null);
    setCursor(null);
    setFeedback('');
    setPlacement(false);
    if (update) setTool('move');
  }
  useLayoutEffect(() => {
    drag.current = null;
  }, [turnKey, tool]);
  useLayoutEffect(() => {
    try { localStorage.setItem(libraryKey, JSON.stringify(savedMaps)); } catch { /* Storage can be disabled. */ }
  }, [libraryKey, savedMaps]);
  const walls = terrain?.walls || [];
  const obstacles = useMemo(() => barriers({walls:terrain?.walls,doors:terrain?.doors}),[terrain?.walls,terrain?.doors]);
  const positions = useMemo(() => update ? positionTokens(entries, obstacles,{cols,rows}) : new Map(entries.map(e => [e.id,e.tile])),
    [update,entries,obstacles,cols,rows]);
  const tokens = entries.filter(e => positions.has(e.id));
  const byCell = new Map(tokens.map(e => [positions.get(e.id),e]));
  const own = heroId && tokens.find(t => t.characterId === heroId);
  const target = targetId && tokens.find(t => t.id === targetId);
  const targeting = tool === 'target' && !!onTarget;
  const moving = tool === 'route' && !!onMove && !!own;
  if (tool === 'route' && !moving) setTool(onTarget ? 'target' : 'measure');
  const canSignal = !!(update && onSignal && terrain?.mapImageUrl);
  const signaling = tool === 'signal' && canSignal;
  if (tool === 'signal' && !canSignal) setTool('move');
  const signal = terrain?.mapImageUrl && validMapSignal(mapSignal,terrain) ? mapSignal : [];
  const destination = signal.at(-1);
  const selectable = t => targeting && t?.kind === 'enemy' && !t.protectedTarget && t.healthStatus !== 'Caído';
  const targets = tokens.filter(selectable);
  const actor = (targeting || moving ? null : tokens.find(t => t.id === focus)) || own ||
    (targeting ? null : tokens.find(t => t.id === activeId) || tokens[0]);
  const origin = positions.get(actor?.id);
  const dest = targeting ? positions.get(target?.id) : over ?? end;
  const distance = measure(origin,dest,terrain);
  const blocked = obstructed(origin,dest,obstacles,terrain);
  const obscured = !update && (terrain?.fog?.includes(dest) || terrain?.fog?.includes(origin) ||
    obstructed(origin,dest,terrain?.fog,terrain));
  useLayoutEffect(() => {
    if (!expanded || origin == null) return;
    const board = grid.current;
    const viewport = board.parentElement;
    const [x,y] = point(origin,cols);
    viewport.scrollLeft = (x+.5)*board.clientWidth/cols - viewport.clientWidth/2;
    viewport.scrollTop = (y+.5)*board.clientHeight/rows - viewport.clientHeight/2;
  }, [expanded, zoom, origin, cols, rows]);
  const budget = e => update ? remainingMovement(heroes[e.charId],e) : movement;
  const painting = ['wall','difficult','doors','traps','fog'].includes(tool) ||
    tool.startsWith('ground:') || tool.startsWith('object:');
  const area = tool === 'area' ? tokens.filter(t => inArea(positions.get(t.id),dest,radius,shape,terrain)) : [];
  const prepared = preparedIdsFor(heroes[actor?.charId]);
  const ranges = SPELLS.filter(spell=>prepared.includes(spell.id)).map(spell=>({
    name:spell.name, reach:spell.range==='Toque' ? 1.5 : Number.parseFloat(spell.range),
  })).filter(spell=>spell.reach>0);
  const routeTo = (id,cell) => planMove(positions.get(id),cell,terrain,byCell.keys(),placement);
  const preview = moving ? end != null : update && tool === 'move' && actor && over != null && over !== origin;
  const routePreview = preview && (moving ? previewMove(terrain,origin,end) : routeTo(actor.id,over));
  function move(id,cell) {
    if (!update || cell == null || byCell.has(cell)) return;
    const who = tokens.find(t => t.id === id);
    if (!who || obstacles.includes(cell)) return setFeedback('Abre la puerta o retira el obstáculo.');
    const route = routeTo(id,cell);
    if (!route) return setFeedback('No hay un camino libre.');
    if (route.cost > budget(who)) return setFeedback('La ruta cuesta '+metres(route.cost)+'. Quedan '+metres(budget(who))+'.');
    const next = { ...terrain, walls };
    if (route.trap != null) next.traps = terrain.traps.filter(t => t !== route.trap);
    const message = nameOf(who)+' · '+(placement ? 'Colocación' : metres(route.cost))+' → '+squareName(route.tile,terrain)+
      (route.trap != null ? ' · ¡Trampa activada! Detén el movimiento y resuelve el efecto.' : '');
    setFeedback(message);
    update(next, new Map(positions).set(id,route.tile), {id, cost:route.cost, exhausted:route.cost>0 && route.cost===budget(who), message, route, positions});
    setFocus(id); setEnd(null);
  }
  function click(cell) {
    if (signaling) {
      if (cell === destination) return;
      if (signal.length >= mapCells.length) return setFeedback('Borra la ruta para empezar otra.');
      setFeedback('');
      onSignal([...signal,cell]);
      return;
    }
    const token = byCell.get(cell);
    if (moving) { setEnd(cell); return; }
    if (targeting) {
      if (selectable(token)) onTarget(token.id);
      return;
    }
    if (!update || tool === 'measure' || tool === 'area') {
      if (origin === cell && !update) setFocus('');
      setEnd(cell);
      return;
    }
    if (painting) {
      if (tool.startsWith('object:')) {
        paintCell(cell);
        return;
      }
      if (tool.startsWith('ground:')) {
        paintCell(cell);
        setFeedback('Terreno actualizado en '+squareName(cell,terrain)+'.');
        return;
      }
      if (token && ['wall','traps','doors'].includes(tool)) return setFeedback('Elige una casilla libre.');
      const next = {...terrain,walls};
      const key = tool === 'wall' ? 'walls' : tool;
      const remove = layer => (next[layer] || []).filter(n => n !== cell);
      if (key === 'doors' && next.doors?.includes(cell)) {
        next.doors = remove('doors');
        next.openDoors = [...(next.openDoors || []),cell];
      } else if (key === 'doors' && next.openDoors?.includes(cell)) next.openDoors = remove('openDoors');
      else {
        if (key === 'walls') { next.doors = remove('doors'); next.openDoors = remove('openDoors'); }
        if (key === 'doors') next.walls = remove('walls');
        next[key] = next[key]?.includes(cell) ? remove(key) : [...(next[key] || []),cell];
      }
      update(next,positions);
      setFeedback('');
    } else if (token) {
      setFocus(token.id); setEnd(null); setFeedback('');
    } else if (actor) move(actor.id,cell);
  }
  function pointAt(e) {
    const r = grid.current.getBoundingClientRect();
    const x = Math.floor((e.clientX-r.left)*cols/r.width), y = Math.floor((e.clientY-r.top)*rows/r.height);
    return x<0 || x>=cols || y<0 || y>=rows ? null : x+y*cols;
  }
  function paintCell(cell) {
    if (!validCell(cell,terrain) || brushedCells.current.has(cell)) return;
    brushedCells.current.add(cell);
    if (tool.startsWith('ground:')) {
      const tileTypes = { ...(terrain?.tileTypes || {}) }, type = tool.slice(7);
      if (type === 'erase') delete tileTypes[cell];
      else tileTypes[cell] = type;
      update({...terrain,walls,tileTypes},positions);
    } else if (tool.startsWith('object:')) {
      const kind = tool.slice(7), current = terrain?.objects || [];
      const existing = current.find(object => object.cell === cell && object.kind === kind);
      update({...terrain,walls,objects:existing ? current.filter(object => object.id !== existing.id) :
        [...current,{id:crypto.randomUUID(),cell,kind}]},positions);
    }
  }
  function onDown(e,token) {
    if (!e.isPrimary) return;
    // El clic posterior a la captura se emite sobre el origen, que puede estar ya vacío.
    handledPress.current = false;
    if (update && e.button === 0 && (tool.startsWith('ground:') || tool.startsWith('object:'))) {
      handledPress.current = true;
      brushedCells.current = new Set();
      drag.current = {paint:true,pointer:e.pointerId};
      e.currentTarget.setPointerCapture(e.pointerId);
      paintCell(pointAt(e));
      return;
    }
    if (!token || !update || tool !== 'move' || e.button !== 0) return;
    handledPress.current = true;
    drag.current = {id:token.id, pointer:e.pointerId};
    e.currentTarget.setPointerCapture(e.pointerId);
    setFocus(token.id);
    setFeedback('');
  }
  function stop() { drag.current = null; setOver(null); }
  function chooseTool(next) {
    stop();
    setTool(next);
    setEnd(null);
    setFeedback('');
    setPlacement(false);
  }
  function saveMap() {
    const name = mapName.trim().slice(0, 48);
    if (!name || !terrain) return;
    const design = {
      id: crypto.randomUUID(),
      name,
      terrain: {
        cols,rows,
        ...(validSurface(terrain.surface) ? {surface:terrain.surface} : {}),
        ...Object.fromEntries(['walls','doors','openDoors','difficult','traps','fog']
          .filter(key => Array.isArray(terrain[key]))
          .map(key => [key,[...new Set(terrain[key].filter(cell=>validCell(cell,terrain)))]])),
        ...(terrain.tileTypes && typeof terrain.tileTypes === 'object' ? {tileTypes:terrain.tileTypes} : {}),
        ...(Array.isArray(terrain.objects) ? {objects:terrain.objects} : {}),
        ...(typeof terrain.mapImageUrl === 'string' ? {
          mapImageUrl:terrain.mapImageUrl, imageScale:Number(terrain.imageScale)||100,
          imageOffsetX:Number(terrain.imageOffsetX)||0, imageOffsetY:Number(terrain.imageOffsetY)||0,
        } : {}),
      },
      ...(sceneRef?.sceneId ? {sceneRef:{bookId:sceneRef.bookId,sceneId:sceneRef.sceneId}} : {}),
      updatedAt: new Date().toISOString(),
    };
    setSavedMaps(current => [design, ...current].slice(0, 30));
    setMapChoice(design.id);
    setMapName('');
  }
  function loadMap(id) {
    const design = savedMaps.find(map => map.id === id);
    if (!design || !update) return;
    const next = { ...design.terrain, enabled:true, shared:!!terrain?.shared, savedMapId:id };
    update(next, positions);
    setFeedback('Diseño cargado · '+design.name);
    setEnd(null);
  }
  function resizeBoard(nextCols,nextRows) {
    const oldCols=cols;
    const remap=cell=>{
      if (!validCell(cell,terrain)) return null;
      const [x,y]=point(cell,oldCols);
      return x<nextCols&&y<nextRows?y*nextCols+x:null;
    };
    const next={...terrain,cols:nextCols,rows:nextRows};
    for (const key of ['walls','doors','openDoors','difficult','traps','fog'])
      next[key]=(terrain?.[key]||[]).map(remap).filter(Number.isInteger);
    next.tileTypes=Object.fromEntries(Object.entries(terrain?.tileTypes||{}).flatMap(([cell,type])=>{
      const mapped=remap(Number(cell));return mapped==null?[]:[[mapped,type]];
    }));
    next.objects=(terrain?.objects||[]).flatMap(object=>{
      const cell=remap(object.cell);return cell==null?[]:[{...object,cell}];
    });
    const moved=new Map(entries.map(entry=>[entry.id,remap(positions.get(entry.id))]));
    update(next,moved);
    setFeedback(`Tablero ampliado a ${nextCols} × ${nextRows}.`);
  }
  function loadPreset(preset) {
    const remap=cell=>Math.floor(cell/12)<rows?Math.floor(cell/12)*cols+cell%12:null;
    const next={cols,rows,surface:preset.surface,walls:(preset.walls||[]).map(remap).filter(Number.isInteger),
      doors:(preset.doors||[]).map(remap).filter(Number.isInteger),
      openDoors:[],difficult:[],traps:[],fog:[],
      tileTypes:Object.fromEntries(Object.entries(preset.tileTypes||{}).flatMap(([cell,type])=>{
        const nextCell=remap(Number(cell));return nextCell==null?[]:[[nextCell,type]];
      })),
      objects:(preset.objects||[]).flatMap(object=>{const cell=remap(object.cell);return cell==null?[]:[{...object,cell}];}),
      enabled:true,shared:!!terrain?.shared};
    update(next,positions);
    setFeedback('Escenario base cargado · '+preset.name);
  }
  useLayoutEffect(() => {
    if (!update || !sceneRef?.sceneId) return;
    const design=savedMaps.find(map=>map.sceneRef?.bookId===sceneRef.bookId &&
      map.sceneRef?.sceneId===sceneRef.sceneId);
    if (design && terrain?.savedMapId!==design.id) {
      update({...design.terrain,enabled:true,shared:!!terrain?.shared,savedMapId:design.id},positions);
      setFeedback('Diseño cargado · '+design.name);
    }
  },[sceneRef?.bookId,sceneRef?.sceneId,savedMaps,terrain?.savedMapId,terrain?.shared,positions,update]);
  function exportMap(id) {
    const design=savedMaps.find(map=>map.id===id); if (!design) return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify({format:'death-and-plays-map',version:1,map:design})],{type:'application/json'}));
    link.download=design.name.replace(/[^\p{L}\p{N}-]+/gu,'-')+'.dypmap.json';
    link.click(); URL.revokeObjectURL(link.href);
  }
  function importMap(file) {
    if (!file) return;
    if (file.size>1_000_000) return setFeedback('El archivo de mapa supera 1 MB.');
    const reader=new FileReader();
    reader.onload=()=>{
      try {
        const source=JSON.parse(String(reader.result)).map;
        if (!source?.terrain || !Array.isArray(source.terrain.walls)) throw new Error('map');
        const {cols:importCols,rows:importRows}=boardSize(source.terrain);
        const importTerrain={...source.terrain,cols:importCols,rows:importRows};
        const clean=Object.fromEntries(['walls','doors','openDoors','difficult','traps','fog']
          .map(key=>[key,Array.isArray(source.terrain[key])?source.terrain[key].filter(cell=>validCell(cell,importTerrain)):[]]));
        const id=crypto.randomUUID();
        const allowedGround=new Set(TILE_TYPES.map(type=>type.id));
        const tileTypes=source.terrain.tileTypes && typeof source.terrain.tileTypes==='object'
          ? Object.fromEntries(Object.entries(source.terrain.tileTypes).filter(([cell,type])=>
            validCell(Number(cell),importTerrain)&&allowedGround.has(type))) : {};
        const objects=Array.isArray(source.terrain.objects)?source.terrain.objects
          .filter(object=>object&&validCell(object.cell,importTerrain)&&DECOR.some(item=>item.id===object.kind))
          .map(object=>({id:crypto.randomUUID(),cell:object.cell,kind:object.kind})): [];
        const design={id,name:String(source.name||'Mapa importado').slice(0,48),terrain:{...clean,cols:importCols,rows:importRows,
          ...(validSurface(source.terrain.surface)?{surface:source.terrain.surface}:{}),
          tileTypes,objects,
          ...(typeof source.terrain.mapImageUrl==='string'&&/^https:\/\//i.test(source.terrain.mapImageUrl)
            ? {mapImageUrl:source.terrain.mapImageUrl,
              imageScale:Math.max(75,Math.min(160,Number(source.terrain.imageScale)||100)),
              imageOffsetX:Math.max(-20,Math.min(20,Number(source.terrain.imageOffsetX)||0)),
              imageOffsetY:Math.max(-20,Math.min(20,Number(source.terrain.imageOffsetY)||0))}:{}),
        }};
        setSavedMaps(current=>[design,...current].slice(0,30));setMapChoice(id);
        setFeedback('Mapa importado. Cárgalo para usarlo.');
      } catch { setFeedback('No se pudo leer el archivo de mapa.'); }
    };
    reader.readAsText(file);
  }
  function applyMapImage() {
    let url;
    try { url = new URL(mapImageUrl.trim()); } catch { return setFeedback('Escribe una URL válida de imagen.'); }
    if (url.protocol !== 'https:' || !/\.(?:png|jpe?g|webp|avif)(?:$|[?#])/i.test(url.href))
      return setFeedback('Usa una imagen HTTPS PNG, JPG, WebP o AVIF.');
    update({ ...terrain, walls, mapImageUrl:url.href },positions);
    setFeedback('Imagen de mapa aplicada al tablero.');
  }
  function navigateGrid(event, cell) {
    const [column, row] = point(cell,cols);
    const next = {
      ArrowLeft: column > 0 ? cell - 1 : cell,
      ArrowRight: column < cols - 1 ? cell + 1 : cell,
      ArrowUp: row > 0 ? cell - cols : cell,
      ArrowDown: row < rows - 1 ? cell + cols : cell,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    event.stopPropagation();
    grid.current.querySelectorAll('.battle-cell')[next]?.focus();
  }
  const [x,y] = point(origin || 0,cols), [u,v] = point(dest || 0,cols);
  const activeToken = tokens.find(token => token.id === activeId);
  const turnIndicator = <div className={myTurn ? 'map-turn map-turn--own' : 'map-turn'} role="status" aria-atomic="true">
    <span>{myTurn ? 'Tu turno' : activeToken ? 'Turno de' : activeId ? 'Turno en curso' : 'Sin turno activo'}</span>
    {activeToken && <strong>{nameOf(activeToken)}</strong>}
    {Number.isFinite(movement) && <span className="map-movement"><Icon name="directions_run" size={16} />
      Te quedan {metres(movement)}</span>}
  </div>;
  const content = <div className={`map-wrap ${update ? 'map-wrap--director' : 'map-wrap--player'}`}>
      <div className="map-stage">
        {update && turnIndicator}
        <div className={expanded ? 'map-scroll' : undefined}>
        <div className="battle-grid" data-surface={surface} data-signaling={signaling} ref={grid} role="group"
          aria-label={`Tablero de ${cols} por ${rows} casillas de 1,5 metros. Usa las flechas para desplazarte.`}
          style={{gridTemplateColumns:`repeat(${cols},minmax(0,1fr))`,gridTemplateRows:`repeat(${rows},minmax(0,1fr))`,
            aspectRatio:`${cols}/${rows}`,...(expanded ? {width:zoom*100+'%',minWidth:zoom*33+'rem'} : {})}}>
          {terrain?.mapImageUrl && <img className="map-image" src={terrain.mapImageUrl} alt="" draggable="false"
            style={{width:(Number(terrain.imageScale)||100)+'%',height:(Number(terrain.imageScale)||100)+'%',
              left:(Number(terrain.imageOffsetX)||0)+'%',top:(Number(terrain.imageOffsetY)||0)+'%'}} />}
          {mapCells.map(cell => {
            const token = byCell.get(cell);
            const hot = tool === 'area' && inArea(cell,dest,radius,shape,terrain);
            const within = actor && !moving && !signaling && !targeting && (tool !== 'move' || !update) && !painting && measure(cell,origin,terrain) <= reach;
            const layer = terrain?.doors?.includes(cell) ? ['▣','Puerta cerrada'] : terrain?.openDoors?.includes(cell) ? ['◫','Puerta abierta'] :
              update && terrain?.traps?.includes(cell) ? ['⚠','Trampa'] : terrain?.difficult?.includes(cell) ? ['≋','Terreno difícil'] : null;
            const fog = terrain?.fog?.includes(cell);
            return <button type="button" key={cell} className="battle-cell" data-piece={token?.kind}
              tabIndex={cell === (validCell(cursor,terrain) ? cursor : origin ?? 0) ? 0 : -1}
              onFocus={() => setCursor(cell)} onKeyDown={event => navigateGrid(event, cell)}
              data-focus={!!token && token === actor} data-turn={!!token && token.id === activeId}
              data-zone={hot ? 'area' : within ? 'reach' : ''} data-end={dest === cell}
              style={{touchAction:token && update && tool === 'move' ? 'none' : 'auto'}}
              data-fog={fog ? (update ? 'dm' : 'player') : undefined}
              data-ground={terrain?.tileTypes?.[cell] || undefined}
              data-decor={terrain?.objects?.find(object => object.cell === cell)?.kind || undefined}
              aria-pressed={selectable(token) ? token.id === targetId : undefined}
              aria-label={[squareName(cell,terrain),token && nameOf(token),token && token === own && 'Tú',
                cell === destination && 'Destino señalado por el DM',
                selectable(token) && (token.id === targetId ? 'Quitar objetivo' : 'Elegir objetivo'),
                token && token.id === activeId && 'Turno actual',token?.cover ? 'Cobertura +' + token.cover : '',
                walls.includes(cell) && 'Obstáculo',layer?.[1],fog && 'Niebla'].filter(Boolean).join(' · ')}
              title={(token ? nameOf(token) : squareName(cell,terrain)) + (cell === destination ? ' · Destino señalado por el DM' : '')}
              onPointerDown={e => onDown(e,token)}
              onPointerMove={e => {
                if (drag.current?.pointer !== e.pointerId) return;
                if (drag.current.paint) paintCell(pointAt(e));
                else setOver(pointAt(e));
              }}
              onPointerCancel={e => {if (drag.current?.pointer === e.pointerId) stop();}}
              onPointerUp={e => {
                if (drag.current?.pointer !== e.pointerId) return;
                if (drag.current.paint) { stop(); return; }
                move(drag.current.id,pointAt(e));
                stop();
              }}
              onClick={e => {if (e.detail === 0 || !handledPress.current) click(cell);}}>
              {walls.includes(cell) && <span className="stone" />}
              {terrain?.objects?.filter(object => object.cell === cell).map(object =>
                <span key={object.id} className={'map-decor map-decor--'+object.kind} aria-hidden="true">
                  {DECOR.find(item=>item.id===object.kind)?.icon}
                </span>)}
              {layer && <span className="terrain-mark" title={layer[1]}>{layer[0]}</span>}
              {update && token && token.id === activeId && <span className="turn-ring" aria-hidden="true" />}
              {token && update && <span className="map-token">
                <CombatantPortrait entry={token} name={nameOf(token)} hero={heroes[token.charId]} size="fill"/>
              </span>}
              {update && !!token?.cover && <small className="map-cover">+{token.cover}</small>}
            </button>;
          })}
          {!!terrain?.fog?.length && <div className="board-mist" aria-hidden="true" data-dm={!!update}>
            {mapCells.filter(cell => terrain.fog.includes(cell)).map(cell => {
              const [col,row] = point(cell,cols);
              return <span key={cell} style={{gridColumn: col + 1, gridRow: row + 1,
                backgroundPosition: col * 100 / (cols-1) + '% ' + row * 100 / (rows-1) + '%'}} />;
            })}
          </div>}
          {!update && tokens.map(token => {
            const [col,row] = point(token.tile,cols);
            return <span key={token.id} aria-hidden="true" className="shared-piece"
              data-piece={token.kind} data-edge={col === 0 ? 'left' : col === cols - 1 ? 'right' : undefined}
              data-label-side={(col + row) % 2 === 0 ? 'below' : 'above'}
              data-own={token === own} data-target={token === target}
              data-turn={token.id === activeId} data-focus={!targeting && token === actor}
              style={{left: col * 100 / cols + '%', top: row * 100 / rows + '%',width:100/cols+'%',height:100/rows+'%'}}>
              {token.id === activeId && <span className="turn-ring" />}
              <span className="map-token">
                <strong>{token.kind === 'hero' ? nameOf(token).slice(0,2) : nameOf(token).split(' ').at(-1)}</strong>
              </span>
              <span className="shared-piece-name" title={nameOf(token)}>{nameOf(token)}</span>
              {!!token.cover && <small className="map-cover">+{token.cover}</small>}
            </span>;
          })}
          {preview && routePreview && <svg className="map-line" viewBox={'0 0 '+cols+' '+rows} aria-hidden="true">
            <polyline points={[origin,...(routePreview.path || [routePreview.tile])].map(cell =>
              point(cell,cols).map(n => n + .5).join(',')).join(' ')}
              fill="none" stroke={routePreview.cost > budget(actor) ? 'var(--semantic-danger)' : 'var(--accent-gold)'}
              strokeWidth=".08" strokeDasharray=".15 .08" />
          </svg>}
          {!preview && distance > 0 && <svg className="map-line" viewBox={'0 0 '+cols+' '+rows} aria-hidden="true">
            <line x1={x+.5} y1={y+.5} x2={u+.5} y2={v+.5} stroke={blocked || (!targeting && distance>reach) ? 'var(--semantic-danger)' : 'var(--accent-gold)'} strokeWidth=".065" strokeDasharray=".15 .08" />
          </svg>}
          {signal.length > 0 && <MapSignal cells={signal} cols={cols} rows={rows}
            occupied={byCell.has(destination) || (update && terrain.traps?.includes(destination))}/>}
        </div>
        </div>
        <div className="map-status" role="status">{actor ? nameOf(actor)+' · '+squareName(origin,terrain) : update ? 'Añade combatientes para empezar' : 'Sin origen visible'}
          {actor && update && ' · Quedan '+metres(budget(actor))}
          {preview && (routePreview ? <> → {squareName(routePreview.tile ?? end,terrain)} · {placement ? 'Colocación' : metres(routePreview.cost)}
            {routePreview.cost > budget(actor) ? ' · Movimiento insuficiente' : routePreview.trap != null ? ' · Trampa' : ''}</>
            : ' · Sin ruta libre')}
          {!preview && feedback && <p>{feedback}</p>}
          {targeting && target && <> → {nameOf(target)}{distance != null && ' · '+metres(distance)}</>}
          {!moving && !targeting && tool !== 'move' && distance != null && <> → {byCell.has(dest) ? nameOf(byCell.get(dest)) : squareName(dest,terrain)} · {metres(distance)} · {blocked ? 'Trayectoria obstruida' : distance > reach ? 'Fuera de alcance' : obscured ? 'Visión por confirmar' : 'En alcance'}</>}
          {signal.length > 0 && <div className="map-signal-caption">DM señala {squareName(destination,terrain)}
            {signal.length > 1 && ' desde '+squareName(signal[0],terrain)}</div>}
        </div>
      </div>
      <div className={`tool-stack map-controls ${update ? 'map-controls--director' : 'map-controls--player'}`}>
        <section className="map-control-section" aria-label={update ? 'Acciones del tablero' : 'Explorar el tablero'}>
        {update && <>
          <label className="tool-check map-share-toggle"><input type="checkbox" checked={!!terrain?.shared}
            onChange={e=>update({...terrain,shared:e.target.checked,walls},positions)}/>Mostrar al compartir combate</label>
          {terrain?.shared && !sharing && <p>Activa «Compartir combate» en las herramientas de mesa para publicarlo.</p>}
        </>}
        <div className={canSignal ? 'tool-row map-modes' : 'tool-row'}>
          {onMove && own && <button ref={moveButton} type="button" aria-pressed={moving} onClick={()=>chooseTool('route')}>Mover</button>}
          {onTarget && <button type="button" aria-pressed={targeting} onClick={()=>chooseTool('target')}>Objetivo</button>}
          {(update ? [['move','Mover'],['measure','Medir'],['area','Área']] : [['measure','Medir'],['area','Área']]).map(([key,label]) =>
            <button key={key} type="button" aria-pressed={tool === key || (!onTarget && tool === 'target' && key === 'measure')} onClick={() => chooseTool(key)}>{label}</button>)}
          {canSignal && <button type="button" aria-pressed={signaling} onClick={()=>chooseTool('signal')}>Señalar</button>}
        </div>
        {signaling && <p>Toca el destino o marca los puntos en orden. Señalar no mueve fichas ni gasta metros.</p>}
        {canSignal && (signaling || signal.length > 0) && <>
          <p className="map-signal-caption">{terrain.fog?.length ? 'Solo tú ves la señal mientras haya niebla.'
            : terrain.shared && sharing && entries.length ? 'La mesa ve la señal en directo.' : 'Señal privada del DM.'}</p>
          {signal.length > 0 && <div className="tool-row">
            {signaling && signal.length > 1 && <button type="button" aria-label="Quitar punto final" onClick={()=>{onSignal(signal.slice(0,-1));setFeedback('');}}>Quitar punto</button>}
            <button type="button" onClick={()=>{onSignal([]);setFeedback('');}}>Borrar señal</button>
          </div>}
        </>}
        {moving ? <div className="grid gap-xs">
          <label>Toca una casilla o escribe el destino
            <input placeholder="Ej. D1" maxLength={5} aria-label="Destino del movimiento"
              onChange={event=>{
                const name=event.target.value.trim().toUpperCase();
                setEnd(mapCells.find(cell=>squareName(cell,terrain)===name) ?? null);
              }}/>
          </label>
          <span role="status">{routePreview && routePreview.cost<=movement ?
            metres(routePreview.cost)+' de recorrido · Quedan '+metres(movement-routePreview.cost) :
            'Disponibles · '+metres(movement)}</span>
          <button type="button" disabled={!routePreview || routePreview.cost>movement}
            onClick={()=>{onMove(routePreview); chooseTool('target'); if (expanded) setExpanded(false);}}>
            Confirmar movimiento{routePreview && ' a '+squareName(end,terrain)}
          </button>
        </div> : signaling ? null : targeting ? <>
          <p>{!targets.length ? 'Sin objetivos visibles.' : target ? 'Toca tu objetivo para quitarlo o elige otro enemigo.' : 'Toca un enemigo para marcarlo. El DM verá tu elección.'}</p>
          {!!targets.length && <div className="map-targets" aria-label="Objetivos visibles" role="group">
            {targets.map(t => (
              <button type="button" key={t.id} aria-pressed={target === t} onClick={()=>onTarget(t.id)}>
                <span>{nameOf(t)} · {squareName(t.tile,terrain)}</span>
                {own && <span>{metres(measure(own.tile,t.tile,terrain))}</span>}
              </button>
            ))}
          </div>}
        </> :
          <div>Origen<AppSelect ariaLabel="Origen" value={actor?.id || ''} disabled={!tokens.length} placeholder="Sin miniaturas"
            onChange={id => {setFocus(id); setEnd(null); setFeedback('');}}
            options={tokens.map(t => ({value:t.id,label:squareName(positions.get(t.id),terrain)+' · '+nameOf(t)}))}/></div>}
        {tool === 'move' && update && <>
          <p>Toca una miniatura y su destino. La ruta más corta descuenta 1,5 m por casilla y 3 m en terreno difícil.</p>
          <label className="tool-check"><input type="checkbox" checked={placement} onChange={e=>setPlacement(e.target.checked)}/>Colocar sin gastar movimiento ni activar trampas</label>
        </>}
        {!moving && !signaling && !painting && !targeting && (tool !== 'move' || !update) && <div>Alcance de ataque o conjuro
          <AppSelect ariaLabel="Alcance de ataque o conjuro" value={reach} onChange={n => setReach(Number(n))}
            options={[1.5,3,4.5,6,9,12,18,27,36,45].map(n => ({value:n,label:metres(n)+(n === 1.5 ? ' · cuerpo a cuerpo' : '')}))}/>
        </div>}
        {tool !== 'move' && !signaling && !painting && ranges.length>0 && <div className="tool-row">
          {ranges.map(spell=><button key={spell.name} aria-pressed={reach===spell.reach} onClick={()=>setReach(spell.reach)}>{spell.name} · {metres(spell.reach)}</button>)}
        </div>}
        {tool === 'measure' && update && byCell.has(dest) && actor?.kind!==byCell.get(dest).kind &&
          <button onClick={() => {
            if (!terrain?.enabled) update({...terrain,walls},positions);
            aim(actor,byCell.get(dest));
          }}>Usar objetivo en combate</button>}
        {tool === 'area' && <>
          <div className="tool-row">
            <button aria-pressed={shape==='circle'} onClick={()=>setShape('circle')}>Círculo</button>
            <button aria-pressed={shape==='square'} onClick={()=>setShape('square')}>Cuadrado</button>
          </div>
          <div>{shape==='circle'?'Radio del área':'Desde el centro hasta el borde'}
            <AppSelect ariaLabel="Tamaño del área" value={radius} onChange={n=>setRadius(Number(n))}
              options={[1.5,3,4.5,6,9].map(n=>({value:n,label:metres(n)}))}/>
          </div>
          <p>{area.length ? area.map(nameOf).join(' · ') : 'Selecciona el centro del área en el mapa.'}</p>
          {update && <button disabled={!area.length} onClick={() => selectArea(area.map(e=>e.id))}>Seleccionar {area.length} para acciones de grupo</button>}
        </>}
        {actor && update && !signaling && <label>Cobertura del origen<select value={actor.cover || 0} onChange={e=>setCover(actor.id,Number(e.target.value))}>
          <option value="0">Sin cobertura</option><option value="2">Media · +2 CA</option><option value="5">Tres cuartos · +5 CA</option>
        </select></label>}
        </section>
        {update && <details className="map-terrain-tools" onToggle={event => {
          if (!event.currentTarget.open && painting) chooseTool('move');
        }}>
          <summary><Icon name="landscape" size={17} /> Terreno y visibilidad
            {painting && <span className="map-tool-active">Editando</span>}
          </summary>
          <div className="map-terrain-tools__body">
            <details className="map-library map-library--fold">
              <summary>Mapas y escenarios</summary>
              <div className="tool-row">{PRESETS.map(preset=><button key={preset.id} type="button"
                onClick={()=>loadPreset(preset)}>{preset.name}</button>)}</div>
              <label>Tamaño del tablero
                <AppSelect ariaLabel="Tamaño del tablero" value={cols+'x'+rows}
                  options={[['12x8','Pequeño · 12 × 8'],['20x15','Mediano · 20 × 15'],
                    ['30x20','Grande · 30 × 20'],['40x30','Extendido · 40 × 30']].map(([value,label])=>({value,label}))}
                  onChange={value=>resizeBoard(...value.split('x').map(Number))} />
              </label>
              {savedMaps.length ? <div className="tool-row">
                <AppSelect ariaLabel="Diseño guardado" value={mapChoice} placeholder="Elige un diseño"
                  options={savedMaps.map(map => ({value:map.id,label:map.name}))}
                  onChange={value => setMapChoice(value)} />
                <button type="button" disabled={!mapChoice} onClick={() => loadMap(mapChoice)}>Cargar diseño</button>
                <button type="button" disabled={!mapChoice} onClick={() => exportMap(mapChoice)}>Exportar</button>
                <button type="button" disabled={!mapChoice} onClick={() => {
                  setSavedMaps(current => current.filter(map => map.id !== mapChoice));
                  setMapChoice('');
                }}>Eliminar</button>
              </div> : <p>Aún no guardaste diseños para esta campaña.</p>}
              <div className="map-library__file">
                <span>Importar diseño del tablero</span>
                <label className="map-library__file-picker">
                  <span aria-hidden="true">Elegir archivo JSON</span>
                  <input aria-label="Importar diseño del tablero" type="file" accept="application/json,.json" onChange={event => {
                    importMap(event.target.files?.[0]);event.target.value='';
                  }} />
                </label>
                <small>Formato JSON · máximo 1 MB</small>
              </div>
              <div className="tool-row map-library__save-row">
                <input aria-label="Nombre del diseño" maxLength={48} value={mapName}
                  onChange={event => setMapName(event.target.value)} placeholder="Nombre, por ejemplo: Cripta" />
                <button type="button" disabled={!mapName.trim() || !terrain} onClick={saveMap}>Guardar diseño actual</button>
              </div>
              <small>Se guarda el terreno, los obstáculos, las puertas, las trampas y la niebla. Las miniaturas se quedan donde están.</small>
            </details>
            <details className="map-library map-library--fold">
              <summary>Fondo y cuadrícula</summary>
              <label>URL segura de imagen
                <input type="url" value={mapImageUrl} onChange={event => setMapImageUrl(event.target.value)}
                  placeholder="https://.../mapa.webp" />
              </label>
              <div className="tool-row">
                <button type="button" disabled={!mapImageUrl.trim()} onClick={applyMapImage}>Aplicar imagen</button>
                <button type="button" disabled={!terrain?.mapImageUrl} onClick={() => {
                  update({...terrain,mapImageUrl:''},positions);
                  setMapImageUrl('');
                }}>Quitar imagen</button>
              </div>
              <small>Usa un enlace HTTPS directo a una imagen PNG, JPG, WebP o AVIF. La cuadrícula conserva su escala.</small>
              {!!terrain?.fog?.length && <small>Con niebla activa, el fondo queda reservado al DM para evitar revelar zonas ocultas.</small>}
              {terrain?.mapImageUrl && <>
                <label>Escala de cuadrícula
                  <input type="range" min="75" max="160" step="1" aria-label="Escala de cuadrícula"
                    value={terrain.imageScale || 100} onChange={event=>update({...terrain,imageScale:Number(event.target.value)},positions)} />
                  <small>{terrain.imageScale || 100}%</small>
                </label>
                <div className="tool-row">
                  <label>Desplazar horizontal
                    <input type="range" min="-20" max="20" step="1" value={terrain.imageOffsetX || 0}
                      onChange={event=>update({...terrain,imageOffsetX:Number(event.target.value)},positions)} />
                  </label>
                  <label>Desplazar vertical
                    <input type="range" min="-20" max="20" step="1" value={terrain.imageOffsetY || 0}
                      onChange={event=>update({...terrain,imageOffsetY:Number(event.target.value)},positions)} />
                  </label>
                </div>
              </>}
            </details>
            <details className="map-library map-library--fold">
              <summary>Pintar terreno</summary>
              <p>Elige un material y toca casillas para pintar. Las reglas de movimiento actuales se mantienen.</p>
              <div className="tool-row">
                {TILE_TYPES.map(type => <button key={type.id} type="button" aria-pressed={tool === 'ground:'+type.id}
                  onClick={() => chooseTool('ground:'+type.id)}>{type.label}</button>)}
                <button type="button" aria-pressed={tool === 'ground:erase'} onClick={() => chooseTool('ground:erase')}>Borrar terreno</button>
              </div>
            </details>
            <details className="map-library map-library--fold">
              <summary>Elementos decorativos</summary>
              <p>Coloca o retira elementos en el mapa. Son visuales y no bloquean casillas.</p>
              <div className="tool-row">
                {DECOR.map(item => <button key={item.id} type="button" aria-pressed={tool==='object:'+item.id}
                  onClick={()=>chooseTool('object:'+item.id)}>{item.label}</button>)}
              </div>
            </details>
            {changeSurface && <div className="board-finish">
              <span>Acabado del tablero</span>
              <AppSelect ariaLabel="Acabado del tablero" value={surface} options={BOARD_SURFACES}
                onChange={value => { if (value !== surface) changeSurface(value); }} />
            </div>}
            <p>Selecciona un elemento y luego toca casillas para editarlo.</p>
            <div className="tool-row">{[['wall','Obstáculo'],['difficult','Terreno difícil'],['doors','Puertas'],['traps','Trampas'],['fog','Niebla']].map(([key,label]) =>
              <button type="button" key={key} aria-pressed={tool===key} onClick={()=>chooseTool(key)}>{label}</button>)}</div>
            {tool === 'doors' && <p>Abre, cierra o retira puertas. Una puerta cerrada bloquea el paso y la visión.</p>}
            {tool === 'traps' && <p>Las trampas solo son visibles para el DM; al activarse, detienen el movimiento.</p>}
            {tool === 'difficult' && <p>Las casillas marcadas cuestan el doble de movimiento.</p>}
            {tool === 'fog' && <><p>Oculta o revela casillas y miniaturas en el mapa compartido.</p>
              <div className="tool-row"><button type="button" onClick={()=>update({...terrain,walls,fog:mapCells},positions)}>Cubrir todo</button>
              <button type="button" onClick={()=>update({...terrain,walls,fog:[]},positions)}>Revelar todo</button></div></>}
            {tool === 'wall' && <p>Toca una casilla libre para colocar o retirar un obstáculo. Las líneas de visión son orientativas.</p>}
          </div>
        </details>}
        {update && (terrain?.shared || walls.length>0 || tokens.some(e=>e.tile!=null)) && <button onClick={()=>{
          if (!window.confirm('¿Quitar obstáculos y posiciones, ocultar el mapa y volver a las distancias manuales?')) return;
          update(null,new Map(entries.map(e=>[e.id,null])));
          setFocus(''); setEnd(null); setTool('move'); setFeedback(''); setPlacement(false);
        }}>Restablecer mapa</button>}
        {tokens.length < entries.filter(e=>!e.lair).length && <p>No hay casillas para todas las miniaturas. Libera obstáculos.</p>}
      </div>
    </div>;
  if (update) return <details className="table-tool map-tool" onToggle={e => {
    if (!e.currentTarget.open) { chooseTool('move'); setFocus(''); }
  }}>
    <summary><Icon name="map" size={19}/> Mesa táctica <small>{terrain?.shared && sharing && entries.length ? 'Visible en Mesa' : 'Privada'}</small></summary>
    {content}
  </details>;
  const close = () => {setExpanded(false); setZoom(1);};
  return <section className="table-tool shared-map" aria-label="Tablero actual">
    <div className="map-heading">
      <Icon name="map" size={19}/>{!expanded && turnIndicator}
      <button type="button" onClick={()=>setExpanded(true)}>Ampliar</button>
    </div>
    {expanded ? <LargeMap close={close}>
      <div className="map-heading">
        <button type="button" onClick={close}><Icon name="close" size={18}/> Cerrar</button>
        <button type="button" disabled={zoom<=1} aria-label="Alejar" onClick={()=>setZoom(zoom-.5)}>−</button>
        <span>{zoom*100}%</span>
        <button type="button" disabled={zoom>=3} aria-label="Acercar" onClick={()=>setZoom(zoom+.5)}>+</button>
        {turnIndicator}
      </div>
      {content}
    </LargeMap> : content}
  </section>;
}
