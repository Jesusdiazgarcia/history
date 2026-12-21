import { encounterEnemies, sceneTemplate } from '../utils/sceneLinks';
import { readCreature } from '../utils/sceneGuide';
import EncounterBalance from './EncounterBalance';

export default function SceneEncounter({ fight, heroes, onReviewEncounter, draft, edit }) {
  const changes = draft.lineups?.[fight.id] || {};
  const update = next => edit({ lineups: { ...draft.lineups, [fight.id]: next } });
  const change = (id, field, value) => update({ ...changes, [id]: { ...changes[id], [field]: value } });
  const enemies = encounterEnemies(fight, changes);
  const template = sceneTemplate(fight.title, enemies);
  const invalid = fight.members.some(({ block, amount }) => {
    const count = Number(changes[block.id]?.count ?? amount);
    const xp = Number(changes[block.id]?.xp ?? 0);
    return !Number.isInteger(count) || count < 0 || count > 100 || !Number.isSafeInteger(xp) || xp < 0;
  });
  return (
    <details className="border-t border-outline/30">
      <summary className="cursor-pointer py-sm font-semibold text-text-primary">{fight.title} · {enemies.length} en combate</summary>
      <div className="grid gap-sm pb-sm">
        {fight.detail && <p className="max-h-40 overflow-auto whitespace-pre-line text-label-sm text-text-secondary">{fight.detail}</p>}
        {fight.members.length ? <>
          <p className="text-label-sm text-text-secondary">Revisa las cantidades y los PX por criatura. Usa 0 en cantidad para dejarla fuera.</p>
          {fight.members.map(({ block, amount }) => {
            const xp = block.npc?.xp ?? readCreature(block).xp;
            return <div key={block.id} className="flex flex-wrap items-center gap-xs text-label-sm">
              <strong className="min-w-0 flex-1 basis-24">{block.title}</strong>
              <label>Cant.
                <input type="number" min="0" max="100" className="block min-h-10 w-14 rounded bg-surface-2 px-xs"
                  aria-label={'Cantidad de ' + block.title} value={changes[block.id]?.count ?? amount}
                  onChange={e => change(block.id, 'count', e.target.value)} />
              </label>
              <label>PX
                <input type="number" min="0" placeholder="—" className="block min-h-10 w-20 rounded bg-surface-2 px-xs"
                  aria-label={'PX por ' + block.title} value={changes[block.id]?.xp ?? xp}
                  onChange={e => change(block.id, 'xp', e.target.value)} />
              </label>
            </div>;
          })}
          {!!Object.keys(changes).length && <button type="button" className="text-label-sm text-accent-gold" onClick={() => update({})}>Restaurar cantidades y PX</button>}
          {invalid ? <p>Usa cantidades enteras de 0 a 100 y PX enteros positivos o cero.</p> : <>
            <EncounterBalance heroes={heroes} enemies={enemies} />
            {template ? <>
              {enemies.some(e => !e.atkDmg || e.atkBonus === '' || e.bonus === '') &&
                <small className="text-text-secondary">Los bonos ausentes se proponen en 0 y el daño sin registrar en 1d6.</small>}
              <button type="button" className="director-mode__quiet-action" onClick={() => onReviewEncounter(template)}>Revisar encuentro en la mesa</button>
            </> : !!enemies.length && <p className="text-label-sm">Para preparar el grupo necesitas CA y PG en cada ficha y un máximo de 20 enemigos. Puedes revisar las fichas por separado.</p>}
          </>}
        </> : <p>Sin enemigos identificados. Revisa las fichas de la escena.</p>}
      </div>
    </details>
  );
}
