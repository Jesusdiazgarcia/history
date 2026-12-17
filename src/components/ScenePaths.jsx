import { useState } from 'react';
import { mentionsCreature, readCreature } from '../utils/sceneGuide';

export function PrepareCreature({ block, onOpenCombat }) {
  const npc = readCreature(block);
  return <div className="my-sm grid gap-xs">
    <small>{npc.name} · CA {npc.ac || '—'} · PG {npc.hp || '—'} · {npc.xp || '—'} PX</small>
    <button type="button" className="director-mode__quiet-action" onClick={() => onOpenCombat(npc)}>Revisar en combate</button>
  </div>;
}

export default function ScenePaths({ scenes, scene, book, director, draft, edit, onDirect, stats, text, onOpenCombat }) {
  const [label, setLabel] = useState('');
  const [dest, setDest] = useState('');
  const paths = draft.paths || [];
  const matches = stats.filter(block => draft.creatures?.[block.id] ?? mentionsCreature(text, block.title));
  const route = director.routes?.[book.id] || [];
  return <article className="text-body-sm">
    <details>
      <summary className="cursor-pointer py-sm text-accent-gold">Rutas ({paths.length}) · Fichas sugeridas ({matches.length})</summary>
      <div className="grid gap-sm">
        <label><input type="checkbox" checked={!!draft.optional} onChange={e => edit({ optional: e.target.checked })} /> Escena opcional</label>
        {paths.map((item, i) => <div key={item.dest} className="flex items-center gap-xs">
          <button type="button" className="director-mode__quiet-action flex-1" onClick={() => onDirect(book.id, item.dest)}>{item.label} → {scenes.find(s => s.id === item.dest)?.title}</button>
          <button aria-label={'Quitar ruta ' + item.label} onClick={() => edit({ paths: paths.filter((_, j) => j !== i) })}>×</button>
        </div>)}
        <input value={label} onChange={e => setLabel(e.target.value)} className="min-w-0 rounded bg-surface-2 p-sm" aria-label="Condición de la ruta" placeholder="Si aceptan el trato…" />
        <select className="w-full min-w-0 rounded bg-surface-2 p-sm" aria-label="Destino de la ruta" value={dest} onChange={e => setDest(e.target.value)}>
          <option value="">Elegir destino</option>
          {scenes.filter(s => s.id !== scene.id && !paths.some(p => p.dest === s.id)).map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <button type="button" disabled={!dest || !label.trim()} className="director-mode__quiet-action" onClick={() => {
          edit({ paths: [...paths, { label: label.trim(), dest }] });
          setDest(''); setLabel('');
        }}>Guardar ruta</button>
        {!!route.length && <p>Recorrido reciente · {route.slice(-5).map(id => scenes.find(s => s.id === id)?.title).filter(Boolean).join(' → ')}</p>}
        {!!stats.length && <details>
          <summary className="cursor-pointer py-sm">Ajustar fichas de la escena</summary>
          <p>Revisa las coincidencias por nombre y elige las variantes que quieras usar.</p>
          <div className="max-h-60 overflow-auto">
            {stats.map(block => <label className="flex min-h-11 items-center gap-xs" key={block.id}>
              <input type="checkbox" checked={matches.includes(block)}
                onChange={e => edit({ creatures: { ...draft.creatures, [block.id]: e.target.checked } })} />
              {block.title}
            </label>)}
          </div>
          <button type="button" className="text-accent-gold" onClick={() => edit({ creatures: {} })}>Restaurar sugerencias</button>
        </details>}
        {matches.map(block => <PrepareCreature key={block.id} block={block} onOpenCombat={onOpenCombat} />)}
        {!matches.length && <p>Sin coincidencias por nombre. Puedes elegir otra ficha desde Estadísticas.</p>}
      </div>
    </details>
  </article>;
}
