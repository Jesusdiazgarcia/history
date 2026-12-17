import { useRef, useState } from 'react';
import { COLS, ROWS, cells, measure, point, positionTokens, squareName, obstructed, inArea } from '../utils/tactics';
import { SPELLS } from '../data/dndData';
import CombatantPortrait from '../pages/combat/CombatantPortrait';
import Icon from './Icon';
import './TableTools.css';

const metres = n => n.toLocaleString('es-ES') + ' m';

export function SharedMap({ table }) {
  if (!table?.map) return null;
  const entries = table.map.tokens.map(token => {
    const entity = table.combatants.find(e => e.id === token.id);
    return entity && { ...token, kind:entity.kind, name:entity.name };
  }).filter(Boolean);
  return <TacticalBoard entries={entries} activeId={table.combatants.find(c => c.active)?.id}
    terrain={table.map} nameOf={e => e.name} />;
}

export function TacticalBoard({ entries, activeId, heroes = {}, terrain, nameOf, update, selectArea, aim, setCover }) {
  const [tool, setTool] = useState('move');
  const [focus, setFocus] = useState('');
  const [end, setEnd] = useState(null);
  const [reach, setReach] = useState(1.5);
  const [radius, setRadius] = useState(3);
  const [shape,setShape] = useState('circle');
  const [over, setOver] = useState(null);
  const drag = useRef(null);
  const grid = useRef(null);
  const walls = terrain?.walls || [];
  const positions = positionTokens(entries, walls);
  const tokens = entries.filter(e => positions.has(e.id));
  const byCell = new Map(tokens.map(e => [positions.get(e.id),e]));
  const actor = tokens.find(t => t.id === focus) || tokens.find(t => t.id === activeId) || tokens[0];
  const origin = positions.get(actor?.id);
  const dest = over ?? end;
  const distance = measure(origin,dest);
  const blocked = obstructed(origin,dest,walls);
  const area = tool === 'area' ? tokens.filter(t => inArea(positions.get(t.id),dest,radius,shape)) : [];
  const prepared = heroes[actor?.charId]?.preparedSpells || [];
  const ranges = SPELLS.filter(spell=>prepared.includes(spell.id)).map(spell=>({
    name:spell.name, reach:spell.range==='Toque' ? 1.5 : Number.parseFloat(spell.range),
  })).filter(spell=>spell.reach>0);
  function move(id,cell) {
    if (!update || cell == null || byCell.has(cell) || walls.includes(cell)) return;
    update({ ...terrain, walls }, new Map(positions).set(id,cell));
    setFocus(id); setEnd(null);
  }
  function click(cell) {
    const token = byCell.get(cell);
    if (!update || tool === 'measure' || tool === 'area') {
      if (origin === cell && !update) setFocus('');
      setEnd(cell);
      return;
    }
    if (tool === 'wall') {
      if (!token) update({ ...terrain, walls:walls.includes(cell) ? walls.filter(w => w !== cell) : [...walls, cell] },positions);
    } else if (token) {
      setFocus(token.id); setEnd(null);
    } else if (actor) move(actor.id,cell);
  }
  function pointAt(e) {
    const r = grid.current.getBoundingClientRect();
    const x = Math.floor((e.clientX-r.left)*COLS/r.width), y = Math.floor((e.clientY-r.top)*ROWS/r.height);
    return x<0 || x>=COLS || y<0 || y>=ROWS ? null : x+y*COLS;
  }
  function onDown(e,token) {
    if (!token || !update || tool !== 'move' || e.button !== 0) return;
    drag.current = token.id;
    e.currentTarget.setPointerCapture(e.pointerId);
    setFocus(token.id);
  }
  function stop() { drag.current = null; setOver(null); }
  const [x,y] = point(origin || 0), [u,v] = point(dest || 0);
  return <details className="table-tool map-tool" onToggle={e => {if (!e.currentTarget.open) stop();}}>
    <summary><Icon name="map" size={19}/> Mesa táctica <small>{terrain?.shared && update ? 'Visible en Mesa' : '1,5 m por casilla'}</small></summary>
    <div className="map-wrap">
      <div>
        <div className="battle-grid" ref={grid}>
          {cells.map(cell => {
            const token = byCell.get(cell);
            const hot = tool === 'area' && inArea(cell,dest,radius,shape);
            const within = actor && (tool !== 'move' || !update) && tool !== 'wall' && measure(cell,origin) <= reach;
            return <button type="button" key={cell} className="battle-cell" data-piece={token?.kind}
              data-focus={!!token && token === actor} data-turn={!!token && token.id === activeId}
              data-zone={hot ? 'area' : within ? 'reach' : ''} data-end={dest === cell}
              style={{touchAction:token && update && tool === 'move' ? 'none' : 'auto'}}
              aria-label={[squareName(cell),token && nameOf(token),walls.includes(cell) && 'Obstáculo'].filter(Boolean).join(' · ')}
              title={token ? nameOf(token) : squareName(cell)}
              onPointerDown={e => onDown(e,token)}
              onPointerMove={e => {if (drag.current) setOver(pointAt(e));}}
              onPointerCancel={stop}
              onPointerUp={e => {if (drag.current) {move(drag.current,pointAt(e)); stop();}}}
              onClick={e => {if (!token || e.detail === 0 || !update || tool !== 'move') click(cell);}}>
              {walls.includes(cell) && <span className="stone" />}
              {token && <span className="map-token">
                {update ? <CombatantPortrait entry={token} name={nameOf(token)} hero={heroes[token.charId]} size="fill"/> :
                  <strong>{token.kind === 'hero' ? nameOf(token).slice(0,2) : nameOf(token).split(' ').at(-1)}</strong>}
                {!!token.cover && <small>+{token.cover}</small>}
              </span>}
            </button>;
          })}
          {distance > 0 && <svg className="map-line" viewBox={'0 0 '+COLS+' '+ROWS} aria-hidden="true">
            <line x1={x+.5} y1={y+.5} x2={u+.5} y2={v+.5} stroke={blocked || distance>reach ? 'var(--semantic-danger)' : 'var(--accent-gold)'} strokeWidth=".065" strokeDasharray=".15 .08" />
          </svg>}
        </div>
        <div className="map-status" role="status">{actor ? nameOf(actor)+' · '+squareName(origin) : 'Añade combatientes para empezar'}
          {distance != null && <> → {byCell.has(dest) ? nameOf(byCell.get(dest)) : squareName(dest)} · {metres(distance)} · {blocked ? 'Trayectoria obstruida' : distance > reach ? 'Fuera de alcance' : 'En alcance'}</>}
        </div>
      </div>
      <div className="tool-stack">
        <div className="tool-row">
          {(update ? [['move','Mover'],['measure','Medir'],['area','Área'],['wall','Obstáculo']] : [['measure','Medir'],['area','Área']]).map(([key,label]) =>
            <button key={key} type="button" aria-pressed={tool === key || (!update && key === 'measure' && tool === 'move')} onClick={() => {setTool(key);setEnd(null);}}>{label}</button>)}
        </div>
        <label>Origen<select value={actor?.id || ''} onChange={e => {setFocus(e.target.value); setEnd(null);}}>
          {tokens.map(t => <option key={t.id} value={t.id}>{squareName(positions.get(t.id))} · {nameOf(t)}</option>)}
        </select></label>
        {tool === 'move' && update && <p>Arrastra una miniatura o tócala y elige una casilla libre. El mapa usa diagonales de 1,5 m.</p>}
        {tool === 'wall' && <p>Toca una casilla libre para colocar o retirar un obstáculo. Las líneas de visión son orientativas.</p>}
        {tool !== 'wall' && (tool !== 'move' || !update) && <label>Alcance de ataque o conjuro
          <select value={reach} onChange={e => setReach(Number(e.target.value))}>
            {[1.5,3,4.5,6,9,12,18,27,36,45].map(n => <option key={n} value={n}>{metres(n)}{n === 1.5 && ' · cuerpo a cuerpo'}</option>)}
          </select>
        </label>}
        {tool !== 'move' && tool !== 'wall' && ranges.length>0 && <div className="tool-row">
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
          <label>{shape==='circle'?'Radio del área':'Desde el centro hasta el borde'}<select value={radius} onChange={e=>setRadius(Number(e.target.value))}>
            {[1.5,3,4.5,6,9].map(n=><option key={n} value={n}>{metres(n)}</option>)}
          </select></label>
          <p>{area.length ? area.map(nameOf).join(' · ') : 'Selecciona el centro del área en el mapa.'}</p>
          {update && <button disabled={!area.length} onClick={() => selectArea(area.map(e=>e.id))}>Seleccionar {area.length} para acciones de grupo</button>}
        </>}
        {actor && update && <label>Cobertura del origen<select value={actor.cover || 0} onChange={e=>setCover(actor.id,Number(e.target.value))}>
          <option value="0">Sin cobertura</option><option value="2">Media · +2 CA</option><option value="5">Tres cuartos · +5 CA</option>
        </select></label>}
        {update && <label className="tool-check"><input type="checkbox" checked={!!terrain?.shared} onChange={e=>update({...terrain,shared:e.target.checked,walls},positions)}/>Mostrar al compartir combate</label>}
        {update && (terrain?.shared || walls.length>0 || tokens.some(e=>e.tile!=null)) && <button onClick={()=>{
          if (!window.confirm('¿Quitar obstáculos y posiciones, ocultar el mapa y volver a las distancias manuales?')) return;
          update(null,new Map(entries.map(e=>[e.id,null])));
          setFocus(''); setEnd(null); setTool('move');
        }}>Restablecer mapa</button>}
        {tokens.length < entries.filter(e=>!e.lair).length && <p>No hay casillas para todas las miniaturas. Libera obstáculos.</p>}
      </div>
    </div>
  </details>;
}
