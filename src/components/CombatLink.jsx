import { useEffect, useRef, useState } from 'react';
import { combatDeviceId } from '../utils/combatDevice';
import { createCombatEventReader, playSound } from '../utils/gameSound';
import { CardArt, LifeFill } from './GameArt';
import { announceCritical } from '../utils/gameArt';
import { useGame } from '../context/GameContext';
import { SPELLS } from '../data/dndData';
import { attackCriticalMinimum, damagePool, effectiveCurrentHp, effectiveD20Total, effectiveMaxHp, effectiveRollMode, spellStats, getAttackBonus, hpBarClass, hpPct, signed } from '../utils/character';
import { answer, labels, propose, rollCheck, turnId, actionField, actionCostLabel, reactionOpen, isReaction } from '../utils/combatSession';
import Icon from './Icon';
import AppSelect from './AppSelect';
import ConfirmDialog from './ConfirmDialog';
import './CombatLink.css';

import { useLink } from './useLink';
import { teamStep } from '../utils/cooperativeActions';
import { turnSpells, spellCosts } from '../utils/combatSession';
import { attackDamage, canAct, remainingAttacks, sneakDice, spellSave, turnActions, visibleTargets } from '../utils/turnOptions';
import { announceMechanic } from '../utils/contextualLearning';
import Whispers from './Whispers';
import MechanicHelp from './MechanicHelp';
import { actionGroups, actionProblem, turnPrompt } from '../utils/combatGuidance';
import TurnBudget from './TurnBudget';

export function Chronicle({ session }) {
  return session.log.length > 0 && <details>
    <summary className="cursor-pointer py-sm text-label-sm text-text-secondary">Crónica · {session.log[0].text}</summary>
    <ol className="battle-log max-h-72 overflow-auto">{session.log.map(event => {
      const reversed = session.log.some(item => item.reverses === event.id);
      return <li className="flex items-start gap-sm border-t border-outline/30 py-sm" key={event.id}>
        <span className="shrink-0 text-accent-gold">R{event.round}</span>
        <div><span className={reversed ? 'line-through text-text-muted' : ''}>{event.text}</span>
          {reversed ? <small className="block text-accent-gold">Acción deshecha</small>
            : !!event.costs?.length && <small className="block text-text-secondary">Utilizado · {event.costs.join(' · ')}</small>}
        </div>
      </li>;
    })}</ol>
  </details>;
}

export function PlayerCombat({ hero, heroes, target, changeTarget, initialAttack = 0, pickDestination }) {
  const { updateCharacter, partyCheck, submitPartyCheckResult, activeCampaign, combatUserId } = useGame();
  const { session: s, table, send, requestDiceRoll, toast } = useLink();
  const [readEvents] = useState(() => createCombatEventReader(s.log));
  useEffect(() => {
    const fresh = readEvents(s.log);
    const cues = fresh.map(event => event.cue).filter(Boolean);
    if (cues.length) playSound(cues);
    if (fresh.some(event => event.critical)) announceCritical();
  }, [s.log, readEvents]);
  const [localDevice] = useState(combatDeviceId);
  const device = activeCampaign?.isRemote ? combatUserId : localDevice;
  const [busy, setBusy] = useState(false);
  const [gold, setGold] = useState(1);
  const [affected, setAffected] = useState([]);
  const [preferred, choose] = useState('attack');
  const [slot, setSlot] = useState('');
  const [sneak, setSneak] = useState(false);
  const [note, setNote] = useState('');
  const [selection, select] = useState(String(initialAttack));
  const more = useRef(null);
  const [allyId, setAlly] = useState('');
  const [consume, setConsume] = useState(false);
  const [reactionSpell, setReactionSpell] = useState('');
  const [reactionNote, setReactionNote] = useState('');
  const [confirmEndMessage, setConfirmEndMessage] = useState('');
  const [confirmReleaseOpen, setConfirmReleaseOpen] = useState(false);
  const id = hero.id;
  const turn = turnId(table);
  const active = table.activeCharacterId === id;
  const step = teamStep(s, id);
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
  const latestResolvedOwn = Object.values(s.proposals)
    .filter(p => p.turn === turn && p.hero === id && Boolean(p.status) && !isReaction(p.kind))
    .at(-1) || null;
  const group = partyCheck?.request;
  const notice = mine && requests[0]?.label;
  useEffect(() => {
    if (notice) toast(notice + ' · ' + hero.name, 'gold');
  }, [notice, hero.name, toast]);
  const pendingTip = useRef(null);
  useEffect(() => {
    const proposal = s.proposals[pendingTip.current?.id];
    if (!proposal || proposal.hero !== id || proposal.device !== device) return;
    const { kind } = proposal;
    if (kind === 'attack') {
      announceMechanic('attack-roll');
      if (proposal.rolls?.length) announceMechanic('damage-roll');
    }
    else if (kind === 'help') announceMechanic('help');
    else if (kind === 'reaction') announceMechanic('reaction');
    else if (kind === 'spell' && pendingTip.current.concentration) announceMechanic('concentration');
    pendingTip.current = null;
  }, [s.proposals, id, device]);
  if (!entry) return null;
  if (!device) return <p>Conectando con la mesa…</p>;
  if (!mine) return <section className="battle-link">
    {s.claims[id] ? <p>{hero.name} está en otro dispositivo. Pide al DM que libere la ficha.</p> :
      <button className="primary" onClick={() => claim(device)}>Jugar como {hero.name}</button>}
    <Chronicle session={s} />
  </section>;
  const spells = turnSpells(hero,entry,SPELLS);
  const reactions = spells.filter(sp => /reacci|reaction/i.test(sp.time)).flatMap(sp =>
    spellCosts(hero,sp).map(cost => ({sp,cost,value:[sp.id,cost.level,cost.pact].join('-'),label:sp.name+' · '+cost.label})));
  const castable = spells.filter(sp => !/reacci|reaction/i.test(sp.time));
  const inventory = hero.inventory || [];
  const tradable = [...inventory, ...(hero.coins?.po > 0 ? [{ name: 'Monedas de oro', money: true }] : [])];
  const { visible, enemies } = visibleTargets(table);
  const actionKinds = turnActions(hero,entry,{enemies:enemies.length, allies:allies.length, spells:castable, tradable});
  const choice = actionKinds.includes(preferred) ? preferred : actionKinds[0];
  const options = choice === 'attack' ? hero.attacks : choice === 'spell' ? castable :
    choice === 'trade' ? tradable : choice === 'item' ? inventory : null;
  const index = choice === preferred && options?.[Number(selection)] ? Number(selection) : 0;
  const selected = options?.[index];
  const costs = choice === 'spell' && selected ? spellCosts(hero,selected) : [];
  const slotKey = c => [selected.id,c.level,c.pact].join('-');
  const cost = costs.find(c => slotKey(c) === slot) || costs[0];
  const save = cost && spellSave(selected);
  const targetIds = affected.filter(id => visible.some(t => !t.scenery && t.id === id));
  // Revelar una ficha después no debe volver a marcarla para el conjuro.
  if (targetIds.length !== affected.length) setAffected(targetIds);
  const attacksLeft = remainingAttacks(hero,entry);
  const extra = choice === 'attack' && attackDamage(hero,entry,selected,sneak,table.map,table.turnId,target?.id);
  const chargedItem = choice === 'item' && selected?.maxUses > 0;
  const needAlly = ['help','inspire','trade'].includes(choice);
  const field = choice === 'attack' && attacksLeft ? null : actionField(choice, selected);
  const unavailable = !canAct(hero,entry);
  const badAmount = selected?.money && (!Number.isSafeInteger(gold) || gold < 1 || gold > hero.coins.po);
  const reason = unavailable ? actionProblem(hero,entry) :
    !choice ? 'Has agotado tus acciones. Puedes finalizar el turno.' :
    save && !targetIds.length ? 'Marca quién debe tirar la salvación.' :
    badAmount ? 'Escribe una cantidad entera de 1 a ' + hero.coins.po + ' PO.' : field && entry[field] ? 'Ese recurso ya se usó. Elige otra acción.' :
    chargedItem && (selected.uses ?? selected.maxUses) <= 0 ? 'No quedan cargas. Elige otro objeto.' :
    choice === 'item' && (selected?.quantity ?? 1) < 1 ? 'No quedan unidades. Elige otro objeto.' :
    choice === 'attack' && table.combatants.find(t => t.id === target?.id)?.protectedTarget ? 'Este personaje no es enemigo.' :
    choice === 'attack' && !enemies.some(t=>t.id===target?.id) ? 'Elige primero un objetivo.' : needAlly && !ally ? 'Hace falta otro personaje presente.' :
    ['other','bonus'].includes(choice) && !note.trim() ? 'Describe tu acción para proponerla.' : '';
  const blocked = busy || reason || own || (field && entry[field]) || (options && !selected) || (needAlly && !ally) ||
    (choice === 'attack' && (!target || !selected)) || (['other','bonus'].includes(choice) && !note.trim()) ||
    (choice === 'spell' && !selected) || (['item','trade'].includes(choice) && !selected);

  const groupDue = group?.characterIds.includes(id) && !partyCheck.results.some(r => r.characterId === id);
  const reactionDue = requests.some(req => req.kind === 'reaction') && !responding;
  const planned = step && actionKinds.includes(step.kind) ? step : null;
  const involved = s.teamPlan?.status === 'aprobada' && !s.teamPlan.done[id] &&
    [s.teamPlan.leaderId,s.teamPlan.allyId].includes(id);
  const prompt = turnPrompt({ reaction:reactionDue, request:requests.some(req => req.kind !== 'reaction'),
    group:groupDue, own, active, step:planned, problem:reason, choice, target:target?.name, actor:table.activeName });
  const actions = actionGroups(actionKinds, choice, planned?.kind);
  const actionCost = kind => {
    if (kind === 'attack' && entry.actionUsed) return 'Ataque extra';
    if (kind === 'move') return 'Movimiento';
    if (kind === 'bonus' || kind === 'inspire') return 'Acción adicional';
    if (kind === 'trade') return 'Sin coste de acción';
    if (kind === 'spell') return 'Según el conjuro';
    return 'Acción principal';
  };
  const selectAction = kind => {
    choose(kind); setAffected([]); select(''); setSlot(''); setSneak(false); setConsume(false);
    if (more.current?.open) {
      more.current.open = false;
      more.current.querySelector('summary')?.focus();
    }
    if (kind === 'move') pickDestination?.();
  };
  const card = kind => <button type="button" className="action-card" key={kind} aria-pressed={choice === kind}
    onClick={() => selectAction(kind)}><CardArt action={kind}/><span className="action-card__title">{labels[kind]}</span><small className="action-card__cost">{actionCost(kind)}</small></button>;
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
        const reaction = request.trigger!=='opportunity' && reactions.find(r => r.value === reactionSpell);
        if (request.trigger!=='opportunity' && reactionSpell && !reaction) return toast('Revisa la ranura de reacción.', 'gold');
        if (reaction) Object.assign(p,{ spell:reaction.sp.id,level:reaction.cost.level,target:{pact:reaction.cost.pact} });
      } else if (!['end','pass'].includes(kind)) {
        p.note = note.trim();
        if (needAlly) p.ally = ally.id;
        if (['attack','trade','item'].includes(kind)) Object.assign(p, { index, name: selected.name });
        if (kind === 'trade' && selected.money) Object.assign(p, { gold, name: gold + ' PO' });
        if (kind === 'item') p.consume = !chargedItem && consume;
        if (kind === 'spell') {
          p.spell = selected.id;
          p.level = cost.level;
          p.target = { ids:targetIds, pact:cost.pact };
          setAffected([]);
        }
        if (kind === 'attack') p.target = extra.sneak || step?.advantage ?
          { id: target.id, sneak: !!extra.sneak, ...(step?.advantage ? { assist: step.advantage } : {}) } : target.id;
      }
      if (kind === 'attack') {
        const { mode, cannotAct } = effectiveRollMode(hero, 'attack', step?.advantage || hero.subclassEffects?.vow?.enemy === target.id ? 'adv' : 'normal');
        if (cannotAct) return toast('Tu personaje no puede atacar.', 'danger');
        // La crónica compartida anuncia el crítico al aprobarlo el DM.
        const roll = await requestDiceRoll({
          title: hero.name + ' · ' + selected.name, attack: true, deferCritical: true,
          damage: damagePool(extra.formula),
          mode, dice: mode === 'normal' ? [20] : [20, 20],
        });
        if (!roll) return;
        p.natural = mode === 'dis' ? Math.min(...roll.rolls) : Math.max(...roll.rolls);
        const pool = p.natural === 1 ? null : damagePool(extra.formula, p.natural >= attackCriticalMinimum(hero, selected));
        setSneak(false);
        p.rolls = [];
        if (pool?.dice.length && pool.dice.length <= 30) {
          const damage = await requestDiceRoll({
            title: 'Daño potencial · ' + selected.name, damage: pool,
            impact: `Ataque ${effectiveD20Total(hero, p.natural + getAttackBonus(hero, selected))} · Pendiente del DM`,
          });
          if (!damage) return;
          p.rolls = damage.rolls;
        }
      }
      pendingTip.current = { id: p.id, concentration: selected?.conc };
      send((current, live) => propose(current, live, p));
      if (isReaction(kind)) { setReactionNote(''); setReactionSpell(''); }
      else if (kind !== 'end') setNote('');
    });
  }
  const signal = message => send(current => ({ ...current, signals: { ...current.signals, [id]: message } }));
  return <section className="battle-link">
    <header><strong className="epic-heading text-accent-gold">{hero.name} · {active ? 'Tu turno' : 'En espera'}</strong>
      <MechanicHelp ids={['attack-roll','damage-roll','saving-throw','reaction','help','concentration','conditions','death-save']} title="Tu turno" /></header>
    <p role="status" className="turn-prompt">{prompt}</p>
    <div className="flex flex-wrap items-center gap-sm">
      <span className="text-semantic-hp">PG {effectiveCurrentHp(hero)} / {effectiveMaxHp(hero)}</span>
      <span className="inline-flex items-center gap-xs"><Icon name="shield" size={16}/> CA {hero.ac}</span>
      {entry.shieldActive && <span>Escudo activo · +5 CA</span>}
    </div>
    <div className="h-2 rounded-full bg-surface-2">
      <LifeFill key={hero.id} pct={hpPct(hero)} tone={hpBarClass(hero)} value={effectiveCurrentHp(hero)} />
    </div>
    <Whispers hero={hero} device={device}/>
    {hero.inspiration && <button onClick={() => updateCharacter(hero.id, h => ({ ...h, inspiration: false }))}>Usar inspiración heroica</button>}
    {entry.effects?.map(effect => <p key={effect.id}>{effect.name} · {effect.remainingTurns} turnos</p>)}
    {groupDue &&
      <button className="primary" disabled={busy} onClick={() => run(async () => {
        const result = await rollCheck({ ...group, skill: group.skillKey }, hero, requestDiceRoll);
        if (result) submitPartyCheckResult(group.id, { ...result, characterId:id, characterName:hero.name,
          success: !result.autoFail && result.total >= group.dc });
      })}>{group.label} · CD {group.dc} · Lanzar d20</button>}
    {requests.map(req => <article key={req.id} className="call">
      <strong>{req.label} {req.dc ? '· CD ' + req.dc : ''}</strong>
      {req.kind === 'reaction' ? <>
        {req.trigger !== 'opportunity' && <AppSelect ariaLabel="Reacción" value={reactionSpell} options={[{ value: '', label: 'Reacción libre' }, ...reactions.filter(r=>!req.trigger || r.sp.id===8)]} onChange={setReactionSpell}/>}
        <input placeholder="Describe la reacción" aria-label="Describe la reacción" value={reactionNote} maxLength={140} onChange={e => setReactionNote(e.target.value)}/>
        {(entry.reactionUsed || unavailable) && <small>{entry.reactionUsed ? 'Ya usaste tu reacción. Se recupera al comenzar tu próximo turno.' : actionProblem(hero,entry)}</small>}
        {responding ? <p role="status">Respuesta pendiente del DM</p> :
          <div><button disabled={busy || entry.reactionUsed || unavailable} onClick={() => submit('reaction', req)}>Reaccionar</button>
          <button disabled={busy} onClick={() => submit('pass', req)}>Dejar pasar</button></div>}
      </> : <button className="primary" disabled={busy} onClick={() => run(async () => {
        const result = await rollCheck(req, hero, requestDiceRoll);
        if (result) send(current => current.claims[id] === device ? answer(current, req.id, id, result) : current);
      })}>Lanzar d{req.sides || 20}</button>}
    </article>)}
    {own && <p role="status" className="rounded border border-semantic-magic/40 bg-semantic-magic/10 p-sm text-label-sm text-text-primary">
      <strong>Enviada · pendiente del DM:</strong> {labels[own.kind]}{own.kind === 'attack' ? ` · d20 ${own.natural}` : ''}. No se ha ejecutado ni se han gastado recursos todavía.
    </p>}
    {active && <TurnBudget hero={hero} entry={entry} />}
    {!own && latestResolvedOwn && (
      <p role="status" className={`rounded border p-sm text-label-sm ${
        latestResolvedOwn.status === 'aprobada' || latestResolvedOwn.status === 'procesada'
          ? 'border-semantic-hp/40 bg-semantic-hp/10 text-semantic-hp'
          : latestResolvedOwn.status === 'deshecha'
            ? 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning'
            : 'border-semantic-danger/40 bg-semantic-danger/10 text-semantic-danger'
      }`}>
        {latestResolvedOwn.status === 'aprobada'
          ? (latestResolvedOwn.kind === 'attack' && s.log.find(event => event.id === latestResolvedOwn.id)?.text) ||
            `Última acción aprobada: ${labels[latestResolvedOwn.kind] || 'Acción'}.`
          : latestResolvedOwn.status === 'procesada'
            ? `Última acción procesada: ${labels[latestResolvedOwn.kind] || 'Acción'}.`
            : latestResolvedOwn.status === 'deshecha'
              ? `Última acción deshecha por el DM: ${labels[latestResolvedOwn.kind] || 'Acción'}.`
              : `Última acción anulada o rechazada: ${labels[latestResolvedOwn.kind] || 'Acción'}${latestResolvedOwn.reason ? ` (${latestResolvedOwn.reason})` : ''}. No se gastaron recursos; puedes intentar otra opción.`}
      </p>
    )}
    {active && !own && <>
      {planned && <div className="text-accent-gold">
        {prompt !== step.text && <p>{step.text}</p>}
        <button onClick={() => {
          selectAction(step.kind);
          if (step.allyId) setAlly(step.allyId);
          if (step.targetId && step.targetId !== target?.id) changeTarget(step.targetId);
        }}>Preparar acción del plan</button>
      </div>}
      {choice === 'attack' && (
        <ol aria-label="Pasos del ataque" className="grid grid-cols-2 gap-xs text-label-sm sm:grid-cols-4">
          {[
            ['1. Objetivo', Boolean(target)],
            ['2. Tirada', Boolean(target && selected && !blocked)],
            ['3. Resolución DM', false],
            ['4. Fin turno', !attacksLeft],
          ].map(([label, ready]) => (
            <li key={label} className={`rounded border px-xs py-1 text-center ${
              ready ? 'border-accent-gold/50 bg-accent-gold/10 text-accent-gold font-semibold' : 'border-outline/30 bg-surface-2 text-text-secondary'
            }`}>
              {label}
            </li>
          ))}
        </ol>
      )}
      {!!actions.main.length && <div role="group" aria-label="Acciones del turno" className="action-grid">{actions.main.map(card)}</div>}
      {!!actions.other.length && <details ref={more} className="extra-actions">
        <summary className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-sm">
          <span>Más opciones ({actions.other.length})</span>
          <span className="text-label-sm text-text-secondary">{actions.other.map(kind => `${labels[kind]} · ${actionCost(kind)}`).join(' · ')}</span>
        </summary>
        <div className="action-grid">{actions.other.map(card)}</div>
      </details>}
      {options && (options.length ? <AppSelect ariaLabel={labels[choice]} value={index} options={options.map((o,i) => ({
        value: i,
        label: o.name + (choice === 'attack' ? ' · ' + signed(getAttackBonus(hero,o)) : ''),
        ...(choice === 'spell' && { description: actionCostLabel('spell', o) }),
      }))} onChange={v=>{choose(choice); select(v); setSlot(''); setAffected([]);setSneak(false);}}/> : <p>Sin opciones disponibles.</p>)}
      {extra && <div>
        {sneakDice(hero,entry,selected) && <label><input type="checkbox" checked={sneak} onChange={e=>setSneak(e.target.checked)}/> Furtivo · con ventaja o un aliado junto al objetivo, sin desventaja</label>}
        <p className="text-accent-gold">Daño · {extra.notation || 'Manual'} {extra.extras.map(x=>x.label).join(' · ')}</p>
      </div>}
      {choice === 'spell' && selected && <>
        {costs.length > 1 ? <AppSelect ariaLabel="Ranura a consumir" value={slotKey(cost)} options={costs.map(c=>({value:slotKey(c),label:c.label}))} onChange={setSlot}/> : <p>{cost.label}</p>}
        <details key={selected.id} open={!!save}>
        <summary className="cursor-pointer py-sm text-accent-gold">Efecto y objetivos ({targetIds.length})</summary>
        <p>{selected.range} · {selected.desc}</p>
        {cost.level>selected.level && selected.upcast && <p className="text-accent-gold">{selected.upcast}</p>}
        {selected.conc && hero.concentration && <p>Al aprobar se reemplazará la concentración en {hero.concentration}.</p>}
        <div className="flex flex-wrap gap-xs">{visible.filter(t=>!t.scenery).map(t => <button key={t.id} aria-pressed={affected.includes(t.id)}
          onClick={() => setAffected(ids => ids.includes(t.id) ? ids.filter(id => id !== t.id) : [...ids, t.id])}>{t.name}</button>)}</div>
        <small>{save ? 'Al aprobar se solicitará '+save.toUpperCase()+' contra CD '+spellStats(hero, selected).dc+' a los objetivos marcados. El DM aplica el efecto.' : 'El DM resuelve el efecto.'}</small>
      </details></>}
      {selected?.money && <label>Oro disponible · {hero.coins.po} PO<input type="number" min="1" max={hero.coins.po} value={gold} onChange={e => setGold(Number(e.target.value))}/></label>}
      {reason && prompt !== reason && <p role="status">{reason}</p>}
      {choice==='move' && table.map && !pickDestination && <p>Describe el destino. El DM mueve la miniatura y el mapa descuenta el recorrido.</p>}
      {chargedItem ? <p>Quedan {selected.uses ?? selected.maxUses} de {selected.maxUses} cargas.
        {(selected.uses ?? selected.maxUses) > 0 && ' Al aprobar se gastará 1 carga.'}</p>
        : choice === 'item' && <label><input type="checkbox" checked={consume} onChange={e => setConsume(e.target.checked)}/> Consumir una unidad</label>}
      {needAlly && (ally ? <AppSelect ariaLabel="Aliado" value={ally.id} options={allies.map(a => ({value:a.id,label:a.name}))} onChange={setAlly}/> : <p>No hay aliados presentes.</p>)}
      {choice === 'attack' && <AppSelect ariaLabel="Objetivo del ataque" value={target?.id || ''}
        options={[{value:'', label:'Elegir objetivo'}, ...enemies.map(t => ({ value:t.id, label:t.name }))]}
        onChange={value => { if (value !== (target?.id || '')) { const nextId = value || target?.id; if (nextId) changeTarget(nextId); } }}/>}
      {!(choice==='move' && pickDestination) && <input placeholder="Describe tu acción" aria-label="Descripción de la acción" value={note} maxLength={140} onChange={e => setNote(e.target.value)}/>}
      <div className="flex flex-wrap gap-xs">
        {choice==='move' && pickDestination ? <button className="primary grow" onClick={pickDestination}>Elegir destino en el tablero</button> :
          choice && <button className="primary grow" disabled={!!blocked} onClick={() => submit(choice)}>{field && entry[field] ? 'Ya utilizada' : choice === 'attack' ? 'Tirar y proponer' : 'Proponer acción'}</button>}
        <button disabled={busy || reactionOpen(s, table)} onClick={() => {
          const warning = step?.advantage ? 'La ventaja por ayuda caducará.' : !entry.actionUsed && !unavailable ? 'Todavía tienes tu acción principal.' :
            attacksLeft ? 'Todavía puedes atacar.' : '';
          if (warning) setConfirmEndMessage(`${warning} ¿Finalizar el turno?`);
          else submit('end');
        }}>Finalizar turno</button>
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
    <details><summary>Gestionar ficha</summary>
      <p className="text-label-sm text-text-secondary">{own || responding ? 'Espera la respuesta del DM antes de liberar la ficha.' : 'Libérala si vas a continuar en otro dispositivo.'}</p>
      <button disabled={busy || !!own || !!responding} onClick={() => {
        if (involved) setConfirmReleaseOpen(true);
        else claim('');
      }}>Liberar ficha</button>
    </details>
    {heroes.filter(h => s.signals[h.id]).map(h => <p key={h.id}>{h.name} · {s.signals[h.id]}</p>)}
    <Chronicle session={s}/>
    <ConfirmDialog
      open={Boolean(confirmEndMessage)}
      title="¿Finalizar el turno?"
      message={confirmEndMessage}
      confirmLabel="Finalizar turno"
      variant="info"
      onConfirm={() => { setConfirmEndMessage(''); submit('end'); }}
      onCancel={() => setConfirmEndMessage('')}
    />
    <ConfirmDialog
      open={confirmReleaseOpen}
      title="¿Liberar la ficha?"
      message="Liberar tu ficha cancelará el plan cooperativo en curso."
      confirmLabel="Liberar ficha"
      variant="danger"
      onConfirm={() => { setConfirmReleaseOpen(false); claim(''); }}
      onCancel={() => setConfirmReleaseOpen(false)}
    />
  </section>;
}
