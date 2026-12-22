import { useMemo, useState } from 'react';
import Icon from '../Icon';
import { buildProgressionTree } from '../../utils/progressionTree';
import './ProgressionTree.css';

function NodeButton({ node, selected, onSelect, isTrait }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(node)}
      aria-pressed={selected}
      className={`progression-node ${
        node.unlocked ? 'progression-node--unlocked' : 'progression-node--locked'
      } ${selected ? 'progression-node--selected' : ''}`}
    >
      <span className="progression-node__level">
        {node.pending ? 'Pendiente' : isTrait ? 'Rasgo' : `Nv. ${node.level}`}
      </span>
      <span className="progression-node__title">{node.title}</span>
      <Icon name={node.pending ? 'help' : node.unlocked ? 'check_circle' : 'lock'} size={14} />
    </button>
  );
}

export default function ProgressionTree({ hero }) {
  const tree = useMemo(() => buildProgressionTree(hero), [hero]);
  const [selectedId, selectId] = useState(null);
  const setSelected = node => selectId(node?.id);
  const selected = selectedId && [...tree.traits, ...tree.branches.flatMap(branch => branch.nodes)]
    .find(node => node.id === selectedId);

  if (!tree.branches.length && !tree.traits.length) return null;

  return (
    <details className="progression-tree">
      <summary className="progression-tree__summary">
        <span className="flex items-center gap-xs">
          <Icon name="account_tree" size={18} className="text-accent-gold" />
          <span className="epic-heading text-title-md text-accent-gold">Árbol de habilidades</span>
        </span>
        <span className="text-label-sm text-text-secondary tabular-data">
          {tree.unlocked - tree.pendingCount}/{tree.total}
        </span>
      </summary>

      {tree.next.length > 0 && (
        <div className="progression-tree__next">
          <h3 className="text-label-lg font-semibold text-text-primary">Próximas habilidades por clase</h3>
          <ul className="mt-xs flex flex-col gap-xs">
            {tree.next.map((node) => (
              <li key={node.id}>
                <button
                  type="button"
                  onClick={() => setSelected(node)}
                  className="progression-tree__next-item"
                >
                  <span className="rounded-full bg-surface-2 px-xs py-0.5 text-label-sm text-accent-gold tabular-data">
                    Nv. {node.level}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-body-sm text-text-primary">
                    {node.title}
                  </span>
                  <span className="text-label-sm text-text-secondary">{node.className} +{node.level - node.classLevel}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selected && (
        <aside className="progression-tree__detail" role="note">
          <div className="flex items-start justify-between gap-sm">
            <div className="min-w-0">
              <p className="text-label-sm text-accent-gold">
                {selected.level ? `${selected.className} · Nivel ${selected.level}` : selected.className}
                {' · '}
                {selected.pending ? 'Elección pendiente' : selected.unlocked ? 'Desbloqueado' : 'Bloqueado'}
              </p>
              <h3 className="text-body-md font-semibold text-text-primary">{selected.title}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Cerrar detalle de habilidad"
              className="min-h-9 min-w-9 rounded bg-surface-2 text-text-secondary"
            >
              <Icon name="close" size={16} />
            </button>
          </div>
          <p className="mt-xs text-body-sm text-text-secondary">{selected.desc}</p>
          {selected.pending && <button type="button" className="min-h-11 text-accent-gold underline"
            onClick={() => {
              const panel = document.getElementById('subclase-' + selected.className);
              if (!panel) return;
              panel.open = true;
              panel.scrollIntoView({ block: 'start' });
              panel.querySelector('input')?.focus({ preventScroll: true });
            }}>Elegir subclase</button>}
        </aside>
      )}

      {tree.traits.length > 0 && (
        <section className="progression-tree__branch">
          <h3 className="progression-tree__branch-title">Rasgos del personaje</h3>
          <div className="progression-tree__nodes">
            {tree.traits.map((node) => (
              <NodeButton
                key={node.id}
                node={node}
                isTrait
                selected={selected?.id === node.id}
                onSelect={setSelected}
              />
            ))}
          </div>
        </section>
      )}

      {tree.branches.map((branch) => (
        <section key={branch.name} className="progression-tree__branch">
          <h3 className="progression-tree__branch-title">
            {branch.name}
            {branch.subclass ? ` · ${branch.subclass}` : ''}
            <span className="text-label-sm font-normal text-text-muted">
              {' '}· Nv. {branch.level} · {branch.unlockedCount - branch.pendingCount} desbloqueados
              {branch.pendingCount > 0 && ' · Elige la subclase al inicio de la ficha'}
            </span>
          </h3>
          <div className="progression-tree__nodes">
            {branch.nodes.map((node) => (
              <NodeButton
                key={node.id}
                node={node}
                selected={selected?.id === node.id}
                onSelect={setSelected}
              />
            ))}
          </div>
        </section>
      ))}
    </details>
  );
}
