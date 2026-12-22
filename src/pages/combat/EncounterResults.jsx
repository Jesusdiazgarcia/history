import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../../components/Icon';
import ExperienceBar from '../../components/sheet/ExperienceBar';
import { isEncounterEnemy, recentReward } from '../../utils/combatNavigation';
import { currencies, pendingXp, rewardProgress } from '../../utils/encounterRewards';
import { previewLootSplit } from '../../utils/economy';
import './EncounterResults.css';
import './Victory.css';

const outcomes = [
  ['Victoria', 'emoji_events'], ['Resolución pacífica', 'handshake'],
  ['Retirada', 'directions_run'], ['Derrota', 'shield'],
];
const number = value => Number(value).toLocaleString('es-ES');
const rewardText = row => (row.milestone ? 'Hito · ' : '') + (['xp', ...currencies].filter(key => row[key])
  .map(key => '+' + number(row[key]) + ' ' + (key === 'xp' ? 'PX' : key.toUpperCase())).join(' · ') || (row.milestone ? 'Nivel disponible' : 'Sin recompensa'));

function Progress({ hero, xp }) {
  const { exp, goal, max, ready, percent } = rewardProgress(hero, xp);
  return <div className="reward-progress">
    <div><span style={{ width: percent + '%' }} /></div>
    {max ? 'Nivel máximo' : ready ? 'Puedes subir de nivel' : number(exp) + ' / ' + number(goal) + ' PX'}
  </div>;
}

export function EncounterResults({ encounter, heroes, present, milestones, loot, onCancel, onConfirm, busy }) {
  const dialog = useRef(null);
  const submitted = useRef(false);
  const npcs = encounter.entries.filter(isEncounterEnemy);
  const fallen = npcs.filter(e => e.hp === 0).length;
  const base = pendingXp(npcs);
  const [outcome, setOutcome] = useState(fallen === npcs.length && fallen ? 'Victoria' : '');
  const [selected, setSelected] = useState(() => encounter.participants || present.map(h => h.id));
  const [amounts, setAmounts] = useState(() => ({ xp: milestones ? 0 : base, ...loot }));
  const [items, setItems] = useState('');
  const [milestone, setMilestone] = useState(false);
  const [note, setNote] = useState('');
  const [title, setTitle] = useState('');
  const participants = heroes.filter(h => selected.includes(h.id));
  const splitPreview = previewLootSplit({ heroes: participants, amounts });
  const rows = splitPreview.rows.map((row, i) => ({
    ...row, milestone: milestone && Number(participants[i].level) + (participants[i].milestones || 0) < 20,
  }));
  const remainderParts = (milestones ? currencies : ['xp', ...currencies])
    .filter((key) => splitPreview.remainders[key] > 0)
    .map((key) => `${splitPreview.remainders[key]} ${key === 'xp' ? 'PX' : key.toUpperCase()}`);
  const hasReward = milestone || items.trim() || Object.values(amounts).some(v => Number(v) > 0);
  const valid = participants.length ? rows.length > 0 && (!milestone || rows.some(r => r.milestone)) : !milestone && !Object.values(amounts).some(Number);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  function submit(event) {
    event.preventDefault();
    if (!valid || !outcome || busy || submitted.current) return;
    submitted.current = true;
    onConfirm({ id: encounter.encounterId || crypto.randomUUID(), items: items.split(/[,\n]/).map(s => s.trim()).filter(Boolean), title: title.trim(), note: note.trim(), outcome, round: encounter.round,
      fallen, rows, createdAt: new Date().toISOString() });
  }

  return <dialog ref={dialog} className="encounter-results" aria-labelledby="finish-heading" onCancel={onCancel}>
    <form onSubmit={submit}>
      <header>
        <button type="button" onClick={onCancel} aria-label="Cerrar sin finalizar"><Icon name="close" /></button>
        <div className="flex items-center gap-xs text-accent-gold"><Icon name="flag" size={18} /> Ronda {encounter.round} · {fallen} de {npcs.length} PNJ a 0 PG</div>
        <h2 id="finish-heading" className="epic-heading text-headline-md">Finalizar encuentro</h2>
      </header>
      <div className="reward-body">
        <div className="reward-options" role="group" aria-label="Resultado del encuentro">
          {outcomes.map(([label, icon]) => <button key={label} type="button" aria-pressed={outcome === label}
            onClick={() => setOutcome(label)}><Icon name={icon} size={19}/>{label}</button>)}
        </div>
        <input placeholder="Nombre del encuentro (opcional)" aria-label="Nombre del encuentro" maxLength={80}
          value={title} onChange={e => setTitle(e.target.value)} />
        <div className="reward-fields">
          {(milestones ? currencies : ['xp', ...currencies]).map(key => <label key={key}>{key === 'xp' ? 'PX totales' : key.toUpperCase()}
            <input type="number" inputMode="numeric" min="0" step="1" max="999999999" value={amounts[key]}
              placeholder="0" onChange={e => setAmounts({ ...amounts, [key]: e.target.value })}/>
          </label>)}
        </div>
        {milestones ? <label className="flex gap-sm items-center text-accent-gold"><input type="checkbox" checked={milestone} onChange={e => setMilestone(e.target.checked)}/> Otorgar un hito de nivel a los participantes (máx. 20)</label> :
          <p className="text-text-secondary text-label-sm">{number(base)} PX pendientes. Ajusta el total por negociación u objetivos.</p>}
        {!!encounter.granted?.length && <details><summary>Ya entregado · incluido en Crónica</summary>
          {encounter.granted.map(r => <p key={r.id}>{r.name} · {rewardText(r)}</p>)}</details>}
        <label className="text-label-sm text-text-secondary">Objetos para solicitar en Mesa
          <input value={items} maxLength={300} onChange={e => setItems(e.target.value)} placeholder="Poción, llave antigua…" />
        </label>
        <label className="text-label-sm text-text-secondary">Nota para el grupo (opcional)
          <input value={note} maxLength={160} onChange={e => setNote(e.target.value)} placeholder="Ej. Rescataron al mercader" name="note"/>
        </label>
        <h3 className="epic-heading text-accent-gold">Reparto · {participants.length} de {heroes.length}</h3>
        {heroes.map(hero => {
          const row = rows.find(r => r.id === hero.id);
          const checked = selected.includes(hero.id);
          return <label key={hero.id} className="reward-person">
            <input type="checkbox" checked={checked} onChange={() => setSelected(checked ?
              selected.filter(id => id !== hero.id) : [...selected, hero.id])}/>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap justify-between gap-xs">
                <strong>{hero.name} · Nv. {hero.level}{!present.some(h => h.id === hero.id) && ' · Ausente'}</strong>
                {row && <span className="text-accent-gold">{rewardText(row)}</span>}
              </div>
              {row && !milestones && <Progress hero={hero} xp={row.xp}/>}
            </div>
          </label>;
        })}
        {busy && <p role="status">Espera a que termine la acción en curso antes de cerrar el combate.</p>}
        {!valid && <p role="alert" className="text-semantic-danger">{milestone && participants.length && !rows.some(r => r.milestone) ? 'Los participantes ya alcanzan el nivel máximo con sus hitos pendientes.' : participants.length ? 'Usa cantidades enteras positivas o cero.' : 'Selecciona participantes o deja las recompensas a cero.'}</p>}
        {remainderParts.length > 0 && participants.length > 1 && (
          <p className="text-label-sm text-accent-gold" role="status">
            Sobrantes del reparto exacto: {remainderParts.join(' · ')}. Se asignan de uno en uno siguiendo el orden de la lista (total intacto).
          </p>
        )}
        <p className="text-label-sm text-text-secondary">Los sobrantes se reparten de uno en uno. Al confirmar se publicará el resultado en Mesa, se cerrará el combate compartido y se retirarán los PNJ. Los héroes conservan sus PG y estados.</p>
      </div>
      <footer><button type="button" onClick={onCancel}>Cancelar</button>
        <button type="submit" disabled={!outcome || !valid || busy}>{!outcome ? 'Elige un resultado' : hasReward ? 'Repartir y finalizar' : 'Finalizar sin premios'}</button>
      </footer>
    </form>
  </dialog>;
}

export function Victory({ result, onDismiss }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  return <dialog ref={dialog} className="victory" aria-labelledby="victory-heading" onCancel={onDismiss}>
    <div className="victory-scroll">
      <div className="victory-art">
        <div className="victory-crest"><Icon name="emoji_events" size={32} fill /></div>
        <h2 id="victory-heading" className="epic-heading">Victoria</h2>
        {result.title && <p>{result.title}</p>}
      </div>
      <div className="victory-rewards">
        <p className="text-center text-body-sm text-text-secondary">
          Ronda {result.round} · {result.fallen === 1 ? '1 enemigo caído' : result.fallen + ' enemigos caídos'}
        </p>
        {result.note && <p className="mt-sm text-center">{result.note}</p>}
        {!!result.rows.length && <h3 className="epic-heading">Recompensas</h3>}
        {result.rows.map(row => <div className="victory-row" key={row.id}>
          <strong>{row.name}</strong><span>{rewardText(row)}</span>
        </div>)}
        {!!result.items?.length && <>
          <h3 className="epic-heading">Botín disponible en Mesa</h3>
          <p>{result.items.join(' · ')}</p>
        </>}
      </div>
    </div>
    <button type="button" onClick={onDismiss}>Continuar <Icon name="arrow_forward" /></button>
  </dialog>;
}

export function RewardNotice({ results, hero, campaignId, milestones }) {
  const [showVictory, setShowVictory] = useState(false);
  const [now, setNow] = useState(Date.now);
  const item = recentReward(results, hero?.id, now);
  const storageKey = 'dd5e-reward-seen-' + campaignId + '-' + hero?.id;
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(storageKey); } catch { return null; }
  });
  useEffect(() => {
    if (!item || item.id === seen) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.max(0, Date.parse(item.createdAt) + 86400000 - Date.now()));
    return () => clearTimeout(timer);
  }, [item, seen]);
  if (!item || item.id === seen) return null;
  const row = item.rows.find(r => r.id === hero.id);
  const dismiss = () => {
    setSeen(item.id);
    try { localStorage.setItem(storageKey, item.id); } catch { /* Solo durante esta visita. */ }
  };
  return <section className="flex items-start gap-sm rounded-lg border-ornate bg-surface-1 p-md" aria-label="Recompensa reciente">
    <div className="min-w-0 flex-1 break-words">
      <p className="text-label-sm text-text-secondary">{item.outcome} · {item.title || hero.name}</p>
      {item.outcome === 'Victoria' && <>
        <button type="button" className="flex min-h-11 items-center gap-xs font-semibold text-accent-gold" onClick={() => setShowVictory(true)}>
          <Icon name="emoji_events" fill /> Ver victoria
        </button>
        {showVictory && <Victory result={{ ...item, rows: [{ ...row, name: hero.name }] }} onDismiss={() => setShowVictory(false)} />}
      </>}
      <strong className="text-accent-gold">{rewardText(row)}</strong>
      {!milestones && !row.milestone && <ExperienceBar hero={hero} award={row.xp} />}
      <Link onClick={dismiss} className="inline-block pt-sm text-label-lg text-semantic-hp" to={'/hoja/' + hero.id + '#progreso'}>Ver progreso →</Link>
    </div>
    <button type="button" onClick={dismiss} className="min-h-11 min-w-11 text-text-secondary" aria-label="Descartar aviso de recompensa"><Icon name="close" size={18}/></button>
  </section>;
}

export function ResultsHistory({ results, hero, player = false }) {
  if (!Array.isArray(results) || !results.length) return null;
  const visible = results.filter(r => r && Array.isArray(r.rows) && typeof r.outcome === 'string');
  if (!visible.length) return null;
  const renderItem = item => {
      const row = hero && item.rows.find(r => r.id === hero.id);
      return <article key={item.id}>
        <div className="text-text-secondary text-label-sm">{new Date(item.createdAt).toLocaleDateString('es-ES')} · Ronda {item.round} · {item.fallen} PNJ a 0 PG</div>
        <strong>{item.outcome} {item.title}</strong>
        {item.note && <p>{item.note}</p>}
        {!!item.items?.length && <p>Botín · {item.items.join(' · ')}</p>}
        {player ? row ? <>
          <strong className="text-accent-gold">{hero.name} · {rewardText(row)}</strong>
        </> : <p>Sin recompensas nuevas para este personaje al cierre.</p> :
          item.rows.map(r => <p key={r.id}>{r.name} · {rewardText(r)}</p>)}
      </article>;
  };
  return <details className="reward-history rounded-lg border-subtle bg-surface-1 p-md">
    <summary className="min-h-11 cursor-pointer py-sm text-accent-gold font-semibold">Historial de encuentros ({visible.length})</summary>
    {visible.map(renderItem)}
  </details>;
}
