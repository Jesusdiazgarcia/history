import { useEffect, useState } from 'react';
import { createCombatEventReader, playSound } from '../utils/gameSound';
import { CardArt, LifeFill } from './GameArt';
import { announceCritical } from '../utils/gameArt';
import { useGame } from '../context/GameContext';
import { SPELLS } from '../data/dndData';
import { damagePool, effectiveCurrentHp, effectiveMaxHp, effectiveRollMode, effectiveSpeedMeters, getAttackBonus, hpBarClass, hpPct, signed } from '../utils/character';
import { answer, labels, propose, rollCheck, turnId, actionField, reactionOpen, isReaction } from '../utils/combatSession';
import Icon from './Icon';
import AppSelect from './AppSelect';
import './CombatLink.css';

import { useLink } from './useLink';
import { combatSpellLevel } from '../utils/combatSession';
import Whispers from './Whispers';

export function Chronicle({ session }) {
  return session.log.length > 0 && <details>
    <summary className="cursor-pointer py-sm text-label-sm text-text-secondary">Crónica · {session.log[0].text}</summary>
    <ol className="max-h-52 overflow-auto">{session.log.map(event =>
      <li className="flex items-center gap-xs border-t border-outline/30 py-xs" key={event.id}>
        <Icon name={event.icon || 'history'} size={16} className="text-accent-gold" />
        R{event.round} · {event.text}
      </li>)}</ol>
  </details>;
}

function deviceId() {
  const key = 'dd5e-combat-device';
  const id = localStorage.getItem(key) || crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

export function PlayerCombat({ hero, heroes, target, changeTarget }) {
  const { updateCharacter, partyCheck, submitPartyCheckResult, activeCampaign, combatUserId } = useGame();
  const { session: s, table, send, requestDiceRoll, toast } = useLink();
  const [readEvents] = useState(() => createCombatEventReader(s.log));
  useEffect(() => {
    const fresh = readEvents(s.log);
    const cues = fresh.map(event => event.cue).filter(Boolean);
    if (cues.length) playSound(cues);
    if (fresh.some(event => event.critical)) announceCritical();
  }, [s.log, readEvents]);
  const [localDevice] = useState(deviceId);
  const device = activeCampaign?.isRemote ? combatUserId : localDevice;
  const [busy, setBusy] = useState(false);
  const [gold, setGold] = useState(1);
  const [affected, setAffected] = useState([]);
  const [choice, choose] = useState(hero.attacks?.length ? 'attack' : 'move');
  const [note, setNote] = useState('');
  const [selection, select] = useState('');
  const [allyId, setAlly] = useState('');
  const [consume, setConsume] = useState(false);
  const [reactionSpell, setReactionSpell] = useState('');
  const [reactionNote, setReactionNote] = useState('');
  const id = hero.id;
  const turn = turnId(table);
  const active = table.activeCharacterId === id;
  const entry = table.combatants.find(e => e.characterId === id);
  const allies = heroes.filter(h => h.id !== id && table.combatants.some(e => e.characterId === h.id));
  const ally = allies.find(h => h.id === allyId) || allies[0];
  const mine = s.claims[id] === device;
  const claim = who => send(current => {
    if (current.claims[id] && current.claims[id] !== device) return current;
    return { ...current, claims: { ...current.claims, [id]: who } };
  });
  const requests = Object.values(s.requests).filter(r => !r.closed && r.heroes.includes(id) && !r.answers[id] &&
    (r.kind !== 'reaction' || r.turn === turn));
  const pending = Object.values(s.proposals).filter(p => !p.status && p.turn === turn);
  const own = pending.find(p => p.hero === id && !isReaction(p.kind));
  const responding = pending.find(p => p.hero === id && isReaction(p.kind));
  const group = partyCheck?.request;
  const notice = mine && requests[0]?.label;
  useEffect(() => {
    if (notice) toast(notice + ' · ' + hero.name, 'gold');
  }, [notice, hero.name, toast]);
  if (!entry) return null;
  if (!device) return <p>Conectando con la mesa…</p>;
  if (!mine) return <section className="battle-link">
    {s.claims[id] ? <p>{hero.name} está en otro dispositivo. Pide al DM que libere la ficha.</p> :
      <button className="primary" onClick={() => claim(device)}>Jugar como {hero.name}</button>}
    <Chronicle session={s} />
  </section>;
  const spells = SPELLS.filter(sp => hero.preparedSpells?.includes(sp.id) && combatSpellLevel(hero, sp) != null);
  const reactions = spells.filter(sp => /reacci|reaction/i.test(sp.time));
  const inventory = hero.inventory || [];
  const tradable = [...inventory, ...(hero.coins?.po > 0 ? [{ name: 'Monedas de oro', money: true }] : [])];
  const options = choice === 'attack' ? hero.attacks : choice === 'spell' ? spells.filter(sp => !reactions.includes(sp)) :
    choice === 'trade' ? tradable : choice === 'item' ? inventory : null;
  const index = Number(selection || 0);
  const selected = options?.[index];
  const needAlly = ['help','inspire','trade'].includes(choice);
  const field = actionField(choice, selected);
  const unavailable = hero.dead || hero.hp.current <= 0 || effectiveRollMode(hero, 'attack').cannotAct;
  const badAmount = selected?.money && (!Number.isSafeInteger(gold) || gold < 1 || gold > hero.coins.po);
  const reason = unavailable ? 'Tus condiciones impiden actuar. Consulta al DM.' :
    badAmount ? 'Comprueba las monedas disponibles.' : field && entry[field] ? 'Ese recurso ya se usó en este turno.' :
    choice === 'attack' && table.combatants.find(t => t.id === target?.id)?.protectedTarget ? 'Este personaje no es enemigo.' :
    choice === 'attack' && !target ? 'Elige primero un objetivo.' : needAlly && !ally ? 'Hace falta otro personaje presente.' :
    ['other','bonus'].includes(choice) && !note.trim() ? 'Describe tu acción para proponerla.' : '';
  const blocked = busy || reason || own || (field && entry[field]) || (options && !selected) || (needAlly && !ally) ||
    (choice === 'attack' && (!target || !selected)) || (['other','bonus'].includes(choice) && !note.trim()) ||
    (choice === 'spell' && !selected) || (['item','trade'].includes(choice) && !selected);
  async function run(task) {
    if (busy) return;
    setBusy(true);
    try { await task(); } catch { toast('No se completó la tirada. Inténtalo de nuevo.', 'danger'); }
    finally { setBusy(false); }
  }
  function submit(kind, request) {
    return run(async () => {
      const p = { id: crypto.randomUUID(), hero: id, device, kind, turn };
      if (isReaction(kind)) p.request = request.id;
      if (kind === 'reaction') {
        p.note = reactionNote.trim();
        p.spell = reactions.find(r => String(r.id) === String(reactionSpell))?.id || '';
        if (p.spell) p.level = combatSpellLevel(hero, reactions.find(r => r.id === p.spell));
      } else if (!['end','pass'].includes(kind)) {
        p.note = note.trim();
        if (needAlly) p.ally = ally.id;
        if (['attack','trade','item'].includes(kind)) Object.assign(p, { index, name: selected.name });
        if (kind === 'trade' && selected.money) Object.assign(p, { gold, name: gold + ' PO' });
        if (kind === 'item') p.consume = consume;
        if (kind === 'spell') {
          p.spell = selected.id;
          p.level = combatSpellLevel(hero, selected);
          const names = table.combatants.filter(t => affected.includes(t.id)).map(t => t.name);
          if (names.length) p.note = ['Objetivos · ' + names.join(', '), p.note].filter(Boolean).join(' · ');
          setAffected([]);
        }
        if (kind === 'attack') p.target = target.id;
      }
      if (kind === 'attack') {
        const { mode, cannotAct } = effectiveRollMode(hero, 'attack');
        if (cannotAct) return toast('Tu personaje no puede atacar.', 'danger');
        // La crónica compartida anuncia el crítico al aprobarlo el DM.
        const roll = await requestDiceRoll({
          title: hero.name + ' · ' + selected.name, attack: true, deferCritical: true,
          damage: damagePool(selected.dmg),
          mode, dice: mode === 'normal' ? [20] : [20, 20],
        });
        if (!roll) return;
        p.natural = mode === 'dis' ? Math.min(...roll.rolls) : Math.max(...roll.rolls);
        const pool = p.natural === 1 ? null : damagePool(selected.dmg, p.natural === 20);
        p.rolls = [];
        if (pool?.dice.length && pool.dice.length <= 30) {
          const damage = await requestDiceRoll({
            title: 'Daño potencial · ' + selected.name, damage: pool,
            impact: `Ataque ${p.natural + getAttackBonus(hero, selected)} · Pendiente del DM`,
          });
          if (!damage) return;
          p.rolls = damage.rolls;
        }
      }
      send((current, live) => propose(current, live, p));
      if (isReaction(kind)) { setReactionNote(''); setReactionSpell(''); }
      else if (kind !== 'end') setNote('');
    });
  }
  const actionKinds = ['attack','spell','move','dodge','help','item','bonus','other','trade','inspire'].filter(kind =>
    (kind !== 'inspire' || hero.resources?.some(r => /inspiraci/i.test(r.name) && r.current)) &&
    (kind !== 'spell' || spells.length) && (kind !== 'attack' || hero.attacks?.length));
  const signal = message => send(current => ({ ...current, signals: { ...current.signals, [id]: message } }));
  return <section className="battle-link">
    <header><strong className="epic-heading text-accent-gold">{hero.name} · {active ? 'Tu turno' : 'En espera'}</strong>
      <button disabled={!!own || !!responding} onClick={() => claim('')}>Liberar ficha</button></header>
    <div className="flex flex-wrap items-center gap-sm">
      <span className="text-semantic-hp">PG {effectiveCurrentHp(hero)} / {effectiveMaxHp(hero)}</span>
      <span className="inline-flex items-center gap-xs"><Icon name="shield" size={16}/> CA {hero.ac}</span>
      <span>Movimiento · {effectiveSpeedMeters(hero)} m</span>
    </div>
    <div className="h-2 rounded-full bg-surface-2">
      <LifeFill key={hero.id} pct={hpPct(hero)} tone={hpBarClass(hero)} value={effectiveCurrentHp(hero)} />
    </div>
    <Whispers hero={hero} device={device}/>
    {hero.inspiration && <button onClick={() => updateCharacter(hero.id, h => ({ ...h, inspiration: false }))}>Usar inspiración heroica</button>}
    {entry.effects?.map(effect => <p key={effect.id}>{effect.name} · {effect.remainingTurns} turnos</p>)}
    {group?.characterIds.includes(id) && !partyCheck.results.some(r => r.characterId === id) &&
      <button className="primary" disabled={busy} onClick={() => run(async () => {
        const result = await rollCheck({ ...group, skill: group.skillKey }, hero, requestDiceRoll);
        if (result) submitPartyCheckResult(group.id, { ...result, characterId:id, characterName:hero.name,
          success: !result.autoFail && result.total >= group.dc });
      })}>{group.label} · CD {group.dc} · Lanzar d20</button>}
    {requests.map(req => <article key={req.id} className="call">
      <strong>{req.label} {req.dc ? '· CD ' + req.dc : ''}</strong>
      {req.kind === 'reaction' ? <>
        <AppSelect ariaLabel="Reacción" value={reactionSpell} options={[{ value: '', label: 'Reacción libre' }, ...reactions.map(r => ({value:r.id,label:r.name}))]} onChange={setReactionSpell}/>
        <input placeholder="Describe la reacción" aria-label="Describe la reacción" value={reactionNote} maxLength={140} onChange={e => setReactionNote(e.target.value)}/>
        {responding ? <p role="status">Respuesta pendiente del DM</p> :
          <div><button disabled={busy || entry.reactionUsed} onClick={() => submit('reaction', req)}>Reaccionar</button>
          <button disabled={busy} onClick={() => submit('pass', req)}>Dejar pasar</button></div>}
      </> : <button className="primary" disabled={busy} onClick={() => run(async () => {
        const result = await rollCheck(req, hero, requestDiceRoll);
        if (result) send(current => current.claims[id] === device ? answer(current, req.id, id, result) : current);
      })}>Lanzar d{req.sides || 20}</button>}
    </article>)}
    {own && <p role="status">Pendiente · {labels[own.kind]} {own.kind === 'attack' && ' · d20 ' + own.natural}</p>}
    {active && !own && <>
      <div className="flex flex-wrap gap-sm">{Object.entries({actionUsed:'Acción',bonusActionUsed:'Adicional',movementUsed:'Movimiento',reactionUsed:'Reacción'}).map(([key,label]) =>
        <span key={key} className={entry[key] ? 'line-through text-text-muted' : 'text-semantic-hp'}>{label}</span>)}</div>
      <div className="grid grid-cols-2 gap-xs sm:grid-cols-4">{actionKinds.map(k =>
        <button className="action-card" key={k} disabled={k !== 'spell' && !!entry[actionField(k)]} aria-pressed={choice === k} onClick={() => { choose(k); setAffected([]); select(''); setConsume(false); }}><CardArt action={k} /><span>{labels[k]}</span></button>)}</div>
      {options && (options.length ? <AppSelect ariaLabel={labels[choice]} value={index} options={options.map((o,i) => ({value:i,label:o.name + (choice === 'attack' ? ' · ' + signed(getAttackBonus(hero,o)) : '')}))} onChange={select}/> : <p>Sin opciones disponibles.</p>)}
      {choice === 'spell' && selected && <details>
        <summary className="cursor-pointer py-sm text-accent-gold">Efecto y objetivos ({affected.length}) · {selected.level ? 'Espacio ' + combatSpellLevel(hero, selected) : 'Truco'}</summary>
        <p>{selected.range} · {selected.desc}</p>
        {selected.conc && hero.concentration && <p>Al aprobar se reemplazará la concentración en {hero.concentration}.</p>}
        <div className="flex flex-wrap gap-xs">{table.combatants.map(t => <button key={t.id} aria-pressed={affected.includes(t.id)}
          onClick={() => setAffected(ids => ids.includes(t.id) ? ids.filter(id => id !== t.id) : [...ids, t.id])}>{t.name}</button>)}</div>
        <small>El DM resuelve el efecto y las salvaciones.</small>
      </details>}
      {selected?.money && <label>Oro disponible · {hero.coins.po} PO<input type="number" min="1" max={hero.coins.po} value={gold} onChange={e => setGold(Number(e.target.value))}/></label>}
      {reason && <p role="status">{reason}</p>}
      {choice === 'item' && <label><input type="checkbox" checked={consume} onChange={e => setConsume(e.target.checked)}/> Consumir una unidad</label>}
      {needAlly && (ally ? <AppSelect ariaLabel="Aliado" value={ally.id} options={allies.map(a => ({value:a.id,label:a.name}))} onChange={setAlly}/> : <p>No hay aliados presentes.</p>)}
      {choice === 'attack' && <AppSelect ariaLabel="Objetivo del ataque" value={target?.id || ''}
        options={[{value:'', label:'Elegir objetivo'}, ...table.combatants.filter(t => t.kind === 'enemy' && !t.protectedTarget && t.healthStatus !== 'Caído').map(t => ({ value:t.id, label:t.name }))]}
        onChange={value => { if (value !== (target?.id || '')) changeTarget(value || target.id); }}/>}
      <input placeholder="Describe tu acción" aria-label="Descripción de la acción" value={note} maxLength={140} onChange={e => setNote(e.target.value)}/>
      <div className="flex flex-wrap gap-xs">
        <button className="primary grow" disabled={!!blocked} onClick={() => submit(choice)}>{entry[field] ? 'Ya utilizada' : choice === 'attack' ? 'Tirar y proponer' : 'Proponer acción'}</button>
        <button disabled={busy || reactionOpen(s, table)} onClick={() => { if (entry.actionUsed || window.confirm('Todavía tienes tu acción principal. ¿Finalizar el turno?')) submit('end'); }}>Finalizar turno</button>
        {reactionOpen(s, table) && <span>Esperando el cierre de las reacciones.</span>}
      </div>
    </>}
    {!active && <form className="flex flex-wrap gap-xs" onSubmit={e => {
      e.preventDefault();
      send(current => ({ ...current, plans: { ...current.plans, [id]: note.trim() } }));
    }}>
      <input className="grow" value={note} onChange={e => setNote(e.target.value)} maxLength={140} aria-label="Intención" placeholder="¿Qué harás en tu turno?"/>
      <button>{note.trim() ? 'Compartir plan' : 'Borrar plan'}</button>
      {s.plans[id] && <p className="w-full">Tu plan · {s.plans[id]}</p>}
    </form>}
    {pending.filter(p => p.kind === 'trade' && p.ally === id && !p.accepted).map(p =>
      <article key={p.id}>{heroes.find(h => h.id === p.hero)?.name} te ofrece {p.name}
        {[true,false].map(ok => <button key={String(ok)} onClick={() => send(current => {
          const offer = current.proposals[p.id];
          if (!offer || offer.status || current.claims[id] !== device) return current;
          return { ...current, proposals: { ...current.proposals, [p.id]: { ...offer, accepted: ok, status: ok ? '' : 'rechazado' } } };
        })}>{ok ? 'Aceptar' : 'Rechazar'}</button>)}
      </article>)}
    {hero.combatInspiration && <button disabled={busy} onClick={() => run(async () => {
      const roll = await requestDiceRoll({ title:'Inspiración bárdica', dice:[hero.combatInspiration.die] });
      if (!roll) return;
      updateCharacter(id, h => ({ ...h, combatInspiration: null }));
      toast('Inspiración · +' + roll.rolls[0], 'gold');
    })}>Usar inspiración de {hero.combatInspiration.name} · d{hero.combatInspiration.die}</button>}
    <details><summary className="cursor-pointer py-sm">Coordinar con aliados</summary>
      <div className="flex gap-xs flex-wrap">{['Necesito curación','Necesito protección','Listo',target && 'Prioridad · ' + target.name,''].filter(m => m != null).map(m =>
        <button key={m} onClick={() => signal(m)}>{m || 'Quitar aviso'}</button>)}</div>
    </details>
    {heroes.filter(h => s.signals[h.id]).map(h => <p key={h.id}>{h.name} · {s.signals[h.id]}</p>)}
    <Chronicle session={s}/>
  </section>;
}
