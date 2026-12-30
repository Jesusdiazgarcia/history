import { useLayoutEffect, useRef, useState } from 'react';
import AppSelect from './AppSelect';
import { COLS, ROWS, cells, measure, point, positionTokens, squareName, obstructed, inArea } from '../utils/tactics';
import { SPELLS } from '../data/dndData';
import { preparedIdsFor } from '../utils/subclassSpells';
import CombatantPortrait from '../pages/combat/CombatantPortrait';
import Icon from './Icon';
import './TableTools.css';
import { barriers, BOARD_SURFACES, planMove, validCell, validSurface } from '../utils/tactics';
import { remainingMovement } from '../utils/turnOptions';

const metres = n => n.toLocaleString('es-ES') + ' m';

export function SharedMap({ table, heroId, targetId, onTarget, movement }) {
  if (!Array.isArray(table?.map?.tokens) || !Array.isArray(table.combatants)) return null;
  const entries = table.map.tokens.flatMap(token => {
    if (!validCell(token?.tile) || table.map.fog?.includes(token.tile)) return [];
    const entity = table.combatants.find(e => e?.id === token.id);
    return entity ? [{ ...entity, tile: token.tile, cover: token.cover }] : [];
  });
  const active = table.combatants.find(c => c?.active);
  return <TacticalBoard entries={entries} activeId={active?.id} turnId={table.turnId} round={table.round}
    myTurn={!!heroId && active?.characterId === heroId} movement={movement}
    heroId={heroId} targetId={targetId} onTarget={onTarget}
    terrain={table.map} nameOf={e => e.name} />;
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

export function TacticalBoard({ entries, activeId, heroes = {}, terrain, nameOf, update, selectArea, aim, setCover,
  sharing, heroId, targetId, onTarget, changeSurface, turnId, round, myTurn, movement }) {
  const surface = validSurface(terrain?.surface) ? terrain.surface : 'stone';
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
  const drag = useRef(null);
  const handledPress = useRef(false);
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
  const walls = terrain?.walls || [];
  const obstacles = barriers(terrain);
  const positions = update ? positionTokens(entries, obstacles) : new Map(entries.map(e => [e.id,e.tile]));
  const tokens = entries.filter(e => positions.has(e.id));
  const byCell = new Map(tokens.map(e => [positions.get(e.id),e]));
  const own = heroId && tokens.find(t => t.characterId === heroId);
  const target = targetId && tokens.find(t => t.id === targetId);
  const targeting = tool === 'target' && !!onTarget;
  const selectable = t => targeting && t?.kind === 'enemy' && !t.protectedTarget && t.healthStatus !== 'Caído';
  const targets = tokens.filter(selectable);
  const actor = (targeting ? null : tokens.find(t => t.id === focus)) || own ||
    (targeting ? null : tokens.find(t => t.id === activeId) || tokens[0]);
  const origin = positions.get(actor?.id);
  const dest = targeting ? positions.get(target?.id) : over ?? end;
  const distance = measure(origin,dest);
  const blocked = obstructed(origin,dest,obstacles);
  const obscured = !update && (terrain?.fog?.includes(dest) || terrain?.fog?.includes(origin) ||
    obstructed(origin,dest,terrain?.fog));
  useLayoutEffect(() => {
    if (!expanded || origin == null) return;
    const board = grid.current;
    const viewport = board.parentElement;
    const [x,y] = point(origin);
    viewport.scrollLeft = (x+.5)*board.clientWidth/COLS - viewport.clientWidth/2;
    viewport.scrollTop = (y+.5)*board.clientHeight/ROWS - viewport.clientHeight/2;
  }, [expanded, zoom, origin]);
  const budget = e => remainingMovement(heroes[e.charId],e);
  const painting = ['wall','difficult','doors','traps','fog'].includes(tool);
  const area = tool === 'area' ? tokens.filter(t => inArea(positions.get(t.id),dest,radius,shape)) : [];
  const prepared = preparedIdsFor(heroes[actor?.charId]);
  const ranges = SPELLS.filter(spell=>prepared.includes(spell.id)).map(spell=>({
    name:spell.name, reach:spell.range==='Toque' ? 1.5 : Number.parseFloat(spell.range),
  })).filter(spell=>spell.reach>0);
  const routeTo = (id,cell) => planMove(positions.get(id),cell,terrain,byCell.keys(),placement);
  const preview = update && tool === 'move' && actor && over != null && over !== origin;
  const routePreview = preview && routeTo(actor.id,over);
  function move(id,cell) {
    if (!update || cell == null || byCell.has(cell)) return;
    const who = tokens.find(t => t.id === id);
    if (!who || obstacles.includes(cell)) return setFeedback('Abre la puerta o retira el obstáculo.');
    const route = routeTo(id,cell);
    if (!route) return setFeedback('No hay un camino libre.');
    if (route.cost > budget(who)) return setFeedback('La ruta cuesta '+metres(route.cost)+'. Quedan '+metres(budget(who))+'.');
    const next = { ...terrain, walls };
    if (route.trap != null) next.traps = terrain.traps.filter(t => t !== route.trap);
    const message = nameOf(who)+' · '+(placement ? 'Colocación' : metres(route.cost))+' → '+squareName(route.tile)+
      (route.trap != null ? ' · ¡Trampa activada! Detén el movimiento y resuelve el efecto.' : '');
    setFeedback(message);
    update(next, new Map(positions).set(id,route.tile), {id, cost:route.cost, exhausted:route.cost>0 && route.cost===budget(who), message, route, positions});
    setFocus(id); setEnd(null);
  }
  function click(cell) {
    const token = byCell.get(cell);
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
    const x = Math.floor((e.clientX-r.left)*COLS/r.width), y = Math.floor((e.clientY-r.top)*ROWS/r.height);
    return x<0 || x>=COLS || y<0 || y>=ROWS ? null : x+y*COLS;
  }
  function onDown(e,token) {
    if (!e.isPrimary) return;
    // El clic posterior a la captura se emite sobre el origen, que puede estar ya vacío.
    handledPress.current = false;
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
  function navigateGrid(event, cell) {
    const [column, row] = point(cell);
    const next = {
      ArrowLeft: column > 0 ? cell - 1 : cell,
      ArrowRight: column < COLS - 1 ? cell + 1 : cell,
      ArrowUp: row > 0 ? cell - COLS : cell,
      ArrowDown: row < ROWS - 1 ? cell + COLS : cell,
    }[event.key];
    if (!Number.isInteger(next)) return;
    event.preventDefault();
    grid.current.children[next].focus();
  }
  const [x,y] = point(origin || 0), [u,v] = point(dest || 0);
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
        <div className="battle-grid" data-surface={surface} ref={grid} role="group" aria-label="Tablero de 1,5 metros por casilla. Usa las flechas para desplazarte."
          style={expanded ? {width: zoom * 100 + '%', minWidth: zoom * 33 + 'rem'} : undefined}>
          {cells.map(cell => {
            const token = byCell.get(cell);
            const hot = tool === 'area' && inArea(cell,dest,radius,shape);
            const within = actor && !targeting && (tool !== 'move' || !update) && !painting && measure(cell,origin) <= reach;
            const layer = terrain?.doors?.includes(cell) ? ['▣','Puerta cerrada'] : terrain?.openDoors?.includes(cell) ? ['◫','Puerta abierta'] :
              update && terrain?.traps?.includes(cell) ? ['⚠','Trampa'] : terrain?.difficult?.includes(cell) ? ['≋','Terreno difícil'] : null;
            const fog = terrain?.fog?.includes(cell);
            return <button type="button" key={cell} className="battle-cell" data-piece={token?.kind}
              tabIndex={cell === (cursor ?? origin ?? 0) ? 0 : -1}
              onFocus={() => setCursor(cell)} onKeyDown={event => navigateGrid(event, cell)}
              data-focus={!!token && token === actor} data-turn={!!token && token.id === activeId}
              data-zone={hot ? 'area' : within ? 'reach' : ''} data-end={dest === cell}
              style={{touchAction:token && update && tool === 'move' ? 'none' : 'auto'}}
              data-fog={fog ? (update ? 'dm' : 'player') : undefined}
              aria-pressed={selectable(token) ? token.id === targetId : undefined}
              aria-label={[squareName(cell),token && nameOf(token),token && token === own && 'Tú',
                selectable(token) && (token.id === targetId ? 'Quitar objetivo' : 'Elegir objetivo'),
                token && token.id === activeId && 'Turno actual',token?.cover ? 'Cobertura +' + token.cover : '',
                walls.includes(cell) && 'Obstáculo',layer?.[1],fog && 'Niebla'].filter(Boolean).join(' · ')}
              title={token ? nameOf(token) : squareName(cell)}
              onPointerDown={e => onDown(e,token)}
              onPointerMove={e => {if (drag.current?.pointer === e.pointerId) setOver(pointAt(e));}}
              onPointerCancel={e => {if (drag.current?.pointer === e.pointerId) stop();}}
              onPointerUp={e => {
                if (drag.current?.pointer !== e.pointerId) return;
                move(drag.current.id,pointAt(e));
                stop();
              }}
              onClick={e => {if (e.detail === 0 || !handledPress.current) click(cell);}}>
              {walls.includes(cell) && <span className="stone" />}
              {layer && <span className="terrain-mark" title={layer[1]}>{layer[0]}</span>}
              {update && token && token.id === activeId && <span className="turn-ring" aria-hidden="true" />}
              {token && update && <span className="map-token">
                <CombatantPortrait entry={token} name={nameOf(token)} hero={heroes[token.charId]} size="fill"/>
              </span>}
              {update && !!token?.cover && <small className="map-cover">+{token.cover}</small>}
            </button>;
          })}
          {!!terrain?.fog?.length && <div className="board-mist" aria-hidden="true" data-dm={!!update}>
            {cells.filter(cell => terrain.fog.includes(cell)).map(cell => {
              const [col,row] = point(cell);
              return <span key={cell} style={{gridColumn: col + 1, gridRow: row + 1,
                backgroundPosition: col * 100 / (COLS-1) + '% ' + row * 100 / (ROWS-1) + '%'}} />;
            })}
          </div>}
          {!update && tokens.map(token => {
            const [col,row] = point(token.tile);
            return <span key={token.id} aria-hidden="true" className="shared-piece"
              data-piece={token.kind} data-own={token === own} data-target={token === target}
              data-turn={token.id === activeId} data-focus={!targeting && token === actor}
              style={{left: col * 100 / COLS + '%', top: row * 100 / ROWS + '%'}}>
              {token.id === activeId && <span className="turn-ring" />}
              <span className="map-token">
                <strong>{token.kind === 'hero' ? nameOf(token).slice(0,2) : nameOf(token).split(' ').at(-1)}</strong>
              </span>
              {!!token.cover && <small className="map-cover">+{token.cover}</small>}
            </span>;
          })}
          {preview && routePreview && <svg className="map-line" viewBox={'0 0 '+COLS+' '+ROWS} aria-hidden="true">
            <polyline points={[origin,...(routePreview.path || [routePreview.tile])].map(cell =>
              point(cell).map(n => n + .5).join(',')).join(' ')}
              fill="none" stroke={routePreview.cost > budget(actor) ? 'var(--semantic-danger)' : 'var(--accent-gold)'}
              strokeWidth=".08" strokeDasharray=".15 .08" />
          </svg>}
          {!preview && distance > 0 && <svg className="map-line" viewBox={'0 0 '+COLS+' '+ROWS} aria-hidden="true">
            <line x1={x+.5} y1={y+.5} x2={u+.5} y2={v+.5} stroke={blocked || (!targeting && distance>reach) ? 'var(--semantic-danger)' : 'var(--accent-gold)'} strokeWidth=".065" strokeDasharray=".15 .08" />
          </svg>}
        </div>
        </div>
        <div className="map-status" role="status">{actor ? nameOf(actor)+' · '+squareName(origin) : update ? 'Añade combatientes para empezar' : 'Sin origen visible'}
          {actor && update && ' · Quedan '+metres(budget(actor))}
          {preview && (routePreview ? <> → {squareName(routePreview.tile)} · {placement ? 'Colocación' : metres(routePreview.cost)}
            {routePreview.cost > budget(actor) ? ' · Movimiento insuficiente' : routePreview.trap != null ? ' · Trampa' : ''}</>
            : ' · Sin ruta libre')}
          {!preview && feedback && <p>{feedback}</p>}
          {targeting && target && <> → {nameOf(target)}{distance != null && ' · '+metres(distance)}</>}
          {!targeting && tool !== 'move' && distance != null && <> → {byCell.has(dest) ? nameOf(byCell.get(dest)) : squareName(dest)} · {metres(distance)} · {blocked ? 'Trayectoria obstruida' : distance > reach ? 'Fuera de alcance' : obscured ? 'Visión por confirmar' : 'En alcance'}</>}
        </div>
      </div>
      <div className={`tool-stack map-controls ${update ? 'map-controls--director' : 'map-controls--player'}`}>
        <section className="map-control-section" aria-label={update ? 'Acciones del tablero' : 'Explorar el tablero'}>
        {update && <>
          <label className="tool-check map-share-toggle"><input type="checkbox" checked={!!terrain?.shared}
            onChange={e=>update({...terrain,shared:e.target.checked,walls},positions)}/>Mostrar al compartir combate</label>
          {terrain?.shared && !sharing && <p>Activa «Compartir combate» en las herramientas de mesa para publicarlo.</p>}
        </>}
        <div className="tool-row">
          {onTarget && <button type="button" aria-pressed={targeting} onClick={()=>chooseTool('target')}>Objetivo</button>}
          {(update ? [['move','Mover'],['measure','Medir'],['area','Área']] : [['measure','Medir'],['area','Área']]).map(([key,label]) =>
            <button key={key} type="button" aria-pressed={tool === key || (!onTarget && tool === 'target' && key === 'measure')} onClick={() => chooseTool(key)}>{label}</button>)}
        </div>
        {targeting ? <>
          <p>{!targets.length ? 'Sin objetivos visibles.' : target ? 'Toca tu objetivo para quitarlo o elige otro enemigo.' : 'Toca un enemigo para marcarlo. El DM verá tu elección.'}</p>
          {!!targets.length && <div className="map-targets" aria-label="Objetivos visibles" role="group">
            {targets.map(t => (
              <button type="button" key={t.id} aria-pressed={target === t} onClick={()=>onTarget(t.id)}>
                <span>{nameOf(t)} · {squareName(t.tile)}</span>
                {own && <span>{metres(measure(own.tile,t.tile))}</span>}
              </button>
            ))}
          </div>}
        </> :
          <div>Origen<AppSelect ariaLabel="Origen" value={actor?.id || ''} disabled={!tokens.length} placeholder="Sin miniaturas"
            onChange={id => {setFocus(id); setEnd(null); setFeedback('');}}
            options={tokens.map(t => ({value:t.id,label:squareName(positions.get(t.id))+' · '+nameOf(t)}))}/></div>}
        {tool === 'move' && update && <>
          <p>Toca una miniatura y su destino. La ruta más corta descuenta 1,5 m por casilla y 3 m en terreno difícil.</p>
          <label className="tool-check"><input type="checkbox" checked={placement} onChange={e=>setPlacement(e.target.checked)}/>Colocar sin gastar movimiento ni activar trampas</label>
        </>}
        {!painting && !targeting && (tool !== 'move' || !update) && <div>Alcance de ataque o conjuro
          <AppSelect ariaLabel="Alcance de ataque o conjuro" value={reach} onChange={n => setReach(Number(n))}
            options={[1.5,3,4.5,6,9,12,18,27,36,45].map(n => ({value:n,label:metres(n)+(n === 1.5 ? ' · cuerpo a cuerpo' : '')}))}/>
        </div>}
        {tool !== 'move' && !painting && ranges.length>0 && <div className="tool-row">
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
        {actor && update && <label>Cobertura del origen<select value={actor.cover || 0} onChange={e=>setCover(actor.id,Number(e.target.value))}>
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
              <div className="tool-row"><button type="button" onClick={()=>update({...terrain,walls,fog:cells},positions)}>Cubrir todo</button>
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
