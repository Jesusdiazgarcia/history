import { useState } from 'react';
import { readCreature } from '../utils/sceneGuide';
import { linkScene } from '../utils/sceneLinks';
import SceneEncounter from './SceneEncounter';
import RarityBadge from './RarityBadge';

export function PrepareCreature({ block, onOpenCombat }) {
  const npc = block.npc || readCreature(block);
  return <div className="my-sm grid gap-xs">
    <small>{npc.name} · CA {npc.ac || '—'} · PG {npc.hp || '—'} · {npc.xp || '—'} PX</small>
    <button type="button" className="director-mode__quiet-action" onClick={() => onOpenCombat(npc)}>Revisar en combate</button>
  </div>;
}

function References({ title, entries, pdfUrl, showRarity = false }) {
  if (!entries.length) return null;
  return <details className="border-t border-outline/30">
    <summary className="cursor-pointer py-sm">{title} · {entries.length}</summary>
    <ul className="max-h-60 overflow-auto">
      {entries.map(({ name, detail, page }) => <li key={name} className="pb-sm">
        <div className="flex flex-wrap items-center gap-xs">
          <strong>{name}</strong>
          {showRarity && <RarityBadge item={name} compact />}
        </div>
        {page && (pdfUrl
          ? <a className="ml-sm text-accent-gold underline" href={pdfUrl + '#page=' + page} target="_blank" rel="noopener noreferrer">PDF · pág. {page}</a>
          : <small> · pág. {page}</small>)}
        {detail && detail !== name && <p className="text-label-sm text-text-secondary">{detail}</p>}
      </li>)}
    </ul>
  </details>;
}

export default function ScenePaths({ scenes, scene, book, director, draft, edit, onDirect, index, text, onOpenCombat, pdfUrl, heroes, npcs, loot, onReviewEncounter }) {
  const [label, setLabel] = useState('');
  const [dest, setDest] = useState('');
  const paths = draft.paths || [];
  const { blocks: matches, people, items, maps, encounters } = linkScene(index, scene, { text, draft, npcs, loot });
  const stats = index.catalog;
  const route = director.routes?.[book.id] || [];
  return <article className="text-body-sm">
    <h3 className="epic-heading text-accent-gold">En esta escena</h3>
    <p className="mb-sm text-label-sm text-text-secondary">Sugerencias privadas del director. Revisa las coincidencias antes de jugar.</p>
    {encounters.map(fight => <SceneEncounter key={fight.id} {...{ fight, draft, edit, heroes }}
      onReviewEncounter={template => onReviewEncounter({ ...template, sceneEncounterId: fight.id })} />)}
    <References title="PNJ" entries={people} />
    <References title="Objetos y botín" entries={items} showRarity />
    <References title="Mapas" entries={maps} pdfUrl={pdfUrl} />
    <details className="border-t border-outline/30">
      <summary className="cursor-pointer py-sm">Fichas de criaturas · {matches.length}</summary>
      {matches.map(block => <PrepareCreature key={block.id} block={block} onOpenCombat={onOpenCombat} />)}
      {!matches.length && <p>Sin coincidencias por nombre. Puedes elegir otra ficha.</p>}
      {!!stats.length && <details>
        <summary className="cursor-pointer py-sm text-accent-gold">Ajustar fichas de la escena</summary>
        <div className="max-h-60 overflow-auto">
          {stats.map(block => <label className="flex min-h-11 items-center gap-xs" key={block.id}>
            <input type="checkbox" checked={matches.includes(block)}
              onChange={e => edit({ creatures: { ...draft.creatures, [block.id]: e.target.checked } })} />
            {block.title}{block.npc && ' · Bestiario'}
          </label>)}
        </div>
        <button type="button" className="text-accent-gold" onClick={() => edit({ creatures: {} })}>Restaurar sugerencias</button>
      </details>}
    </details>
    <details className="border-t border-outline/30">
      <summary className="cursor-pointer py-sm text-accent-gold">Rutas · {paths.length}</summary>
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
      </div>
    </details>
  </article>;
}
