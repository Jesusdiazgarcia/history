import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { playSound, proposalSound } from '../utils/gameSound';
import { announceCritical } from '../utils/gameArt';
import { canCommitOperation, completeOperation, reserveOperation } from '../utils/combatIntegrity';
import { appendAttack, attackRecord, attackReview, describeDamage } from '../utils/attackRecord';
import { applyPlayerMove } from '../utils/playerMovement';
import { areSyncValuesEqual } from '../utils/syncStatus';
import { useGame } from '../context/GameContext';
import { ATTRS, SKILLS, SPELLS } from '../data/dndData';
import { resolveDeathSave, bardInspirationDie, parseClassLevels } from '../utils/character';
import { appendDeed } from '../utils/deeds';
import { advanceTeam, normalizeCooperativeActions, reviewTeam, teamProblem, disconnectGrace, missingParticipant } from '../utils/cooperativeActions';
import { applyAttack } from '../utils/turnOptions';
import { modeWarning, proposalCosts, publicActionLabel } from '../utils/combatGuidance';
import MechanicHelp from './MechanicHelp';
import { matchesConcentration, pendingConcentration, resolveConcentration } from '../utils/combatRules';
import { checks, modes, labels, answer, rollCheck, turnId, evaluateProposal, spend, logEvent, resolveDamage, completeCriticalDamage, isReaction, closeRequest, releaseHero } from '../utils/combatSession';
import { Chronicle } from './CombatLink';
import { spellRequests } from '../utils/combatRequests';
import { useLink } from './useLink';
import Whispers from './Whispers';
import AppSelect from './AppSelect';

const options = map => Object.entries(map).map(([value,label]) => ({value,label}));
const named = list => list.map(item => ({ value: item.key, label: item.name }));
const uid = () => crypto.randomUUID();
const approvalKey = (session, op) => 'dd5e-approval-' + session.id + '-' + op.token;

export default function CombatDirector({ heroes, entries, setEncounter, recordUndo, changeHp, stepTurn, initiative, near, receiptIds, dcById, terrain, attackRecords = [] }) {
  const { session:s, send, table, requestDiceRoll, toast } = useLink();
  const { updateCharacter, updateCampaignState, syncStatus, isCampaignLoading, activeCampaign, campaignState, onlineUsers } = useGame();
  const [kind, setKind] = useState('initiative');
  const [recipient, setRecipient] = useState('');
  const [dc, setDc] = useState(12);
  const [hidden, setHidden] = useState(false);
  const [skill, setSkill] = useState(SKILLS[0].key);
  const [ability, setAbility] = useState('des');
  const [description, setDescription] = useState('');
  const [sides, setSides] = useState(20);
  const [bonus, setBonus] = useState(0);
  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState({});
  const handled = useRef(new Set());
  const running = useRef(null);
  const latest = useRef(null);
  const [device] = useState(() => {
    const key = 'dd5e-dm-controller';
    const value = sessionStorage.getItem(key) || uid();
    sessionStorage.setItem(key, value);
    return value;
  });
  const synced = !isCampaignLoading && (!activeCampaign?.isRemote || syncStatus === 'synced');
  const reservations = s.reservations || {};
  useLayoutEffect(() => {
    latest.current = { session: s, receiptIds, synced, turn: turnId(table) };
    return () => { latest.current = null; };
  });
  const notified = useRef(new Set());
  const heroList = Object.values(heroes).filter(h => entries.some(e => e.charId === h.id));
  const turn = turnId(table);
  const waiting = Object.values(s.requests).filter(r => !r.closed && !receiptIds.includes(r.id) && (r.kind !== 'reaction' || r.turn === turn));
  const proposals = Object.values(s.proposals).filter(p => p.turn === turn && !p.status && !receiptIds.includes(p.id));
  const withDc = !['reaction','initiative','death'].includes(kind);
  const selected = heroList.filter(h => !recipient || h.id === recipient);
  const review = p => evaluateProposal(s, table, p, entries, heroes, SPELLS, near, terrain);
  const event = (text, icon, id = uid()) => ({ id, text, icon, round: table.round });
  function reserve(item, type, accept) {
    if (reservations[item.id] || handled.current.has(item.id)) return;
    const operation = { id: item.id, token: uid(), type, device, turn };
    // Solo esta pestaña conserva la decisión y los ajustes privados del DM.
    const adjust = accept ? changes[item.id] || {} : {};
    sessionStorage.setItem(approvalKey(s, operation), JSON.stringify({
      operation, item, accept, adjust,
      inventoryItem: accept && item.kind === 'item' ? review(item).item : undefined,
      move: accept && item.kind === 'move' ? review(item).move : undefined,
      attack: accept && type === 'proposal' && item.kind === 'attack' ? attackReview(review(item), adjust) : undefined,
      cost: accept && type === 'proposal' ? review(item).cost : undefined,
    }));
    send(current => reserveOperation(current, operation));
  }
  function release(operation) {
    sessionStorage.removeItem(approvalKey(s, operation));
    send(current => completeOperation(current, operation, session => session));
  }
  function receipt(operation) {
    const { id } = operation;
    const state = latest.current;
    if (!state || handled.current.has(id) || state.turn !== operation.turn ||
        !canCommitOperation(state.session, operation, device, state.receiptIds, state.synced)) return false;
    handled.current.add(id);
    sessionStorage.removeItem(approvalKey(s, operation));
    setEncounter(prev => ({ ...prev, receipts: [...(prev.receipts || []), id].slice(-200) }));
    return true;
  }
  function request(e) {
    e.preventDefault();
    const id = uid();
    const subject = kind === 'skill' ? SKILLS.find(x => x.key === skill)?.name :
      kind === 'save' ? ability.toUpperCase() : '';
    const req = { id, kind, turn, heroes: selected.map(h => h.id), answers: {}, ability, skill,
      label: [checks[kind],subject,description.trim()].filter(Boolean).join(' · '),
      sides: kind === 'custom' ? Number(sides) : 20, bonus: Number(bonus),
      advantage: entries.filter(entry => entry.initAdv).map(entry => entry.charId).filter(Boolean),
      dc: withDc && !hidden ? Number(dc) : null };
    if (kind==='concentration') {
      req.checkIds={};
      req.castIds={};
      for (const h of selected) {
        req.castIds[h.id]=h.concentrationId ?? null;
        const check=pendingConcentration(entries.find(e=>e.charId===h.id),h,Number(dc));
        if (check) req.checkIds[h.id]=check.id;
      }
    }
    if (withDc && hidden) setEncounter(prev => ({ ...prev, privateDC: { ...prev.privateDC, [id]: Number(dc) } }));
    send(current => ({ ...current, requests: { ...current.requests, [id]: req } }));
    setDescription('');
    toast('Solicitud enviada a ' + selected.length + ' jugadores', 'gold');
  }
  async function finish(req, operation) {
    const cancel = !operation.accept;
    if (running.current || handled.current.has(req.id)) return;
    running.current = req.id;
    setBusy(true);
    try {
      if (!cancel && req.kind === 'initiative') {
        if (!await initiative(req.answers, () => receipt(operation), req.id)) {
          release(operation);
          return;
        }
      } else if (!receipt(operation)) return;
      const difficulty = req.dc ?? dcById[req.id];
      if (!cancel && ['death','concentration'].includes(req.kind)) {
        recordUndo(req.label, req.id);
        for (const [id, roll] of Object.entries(req.answers)) {
          if (!heroes[id] || !req.heroes.includes(id)) continue;
          if (req.kind === 'death') updateCharacter(id, h => resolveDeathSave(h,roll.natural).character);
          else if (difficulty) {
            const checkId=req.checkIds?.[id];
            const entry=entries.find(e=>e.charId===id);
            const current=entry?.pendingSaves?.find(check=>check.id===checkId);
            if (req.castIds && req.castIds[id] !== (heroes[id].concentrationId ?? null)) continue;
            if (checkId && !matchesConcentration(entry,heroes[id],current)) continue;
            const passed=!roll.autoFail && roll.total>=difficulty;
            if (!passed) updateCharacter(id, h => ({ ...h, concentration: '', concentrationId:null, conditions:(h.conditions || []).filter(c=>c!=='Concentración') }));
            if (passed && !checkId) continue;
            setEncounter(prev => ({ ...prev, entries: prev.entries.map(e => e.charId === id ?
              resolveConcentration(e,checkId,passed) : e) }));
          }
        }
      }
      const line = event((cancel ? 'Cancelada · ' : 'Resuelta · ') + req.label, 'casino', req.id);
      send(current => completeOperation(current, operation, state => logEvent(closeRequest(state, req), line)));
    } finally {
      running.current = null;
      setBusy(false);
    }
  }
  function decide(p, operation) {
    const { accept, adjust } = operation;
    const result = review(p);
    if (accept && !areSyncValuesEqual(operation.cost, result.cost)) {
      release(operation);
      return toast('Cambió la ranura disponible. Revisa el coste antes de aprobar.', 'gold');
    }
    if (accept && (result.error || (p.kind === 'trade' && !p.accepted))) return release(operation);
    if (accept && p.kind === 'item' && !areSyncValuesEqual(operation.inventoryItem, result.item)) {
      release(operation);
      return toast('Cambió el objeto. Revisa las unidades y cargas antes de aprobar.', 'gold');
    }
    if (accept && p.kind === 'move' && !areSyncValuesEqual(operation.move,result.move)) {
      release(operation);
      setChanges(current => ({...current,[p.id]:{reviewRequired:true}}));
      return toast('Revisa el movimiento. El recorrido ha cambiado.', 'gold');
    }
    if (accept && p.kind === 'attack' && !areSyncValuesEqual(operation.attack, attackReview(result, adjust))) {
      release(operation);
      setChanges(current => ({ ...current, [p.id]: { reviewRequired: true } }));
      return toast('El ataque cambió. Revisa el resultado antes de aplicarlo.', 'gold');
    }
    const { actor, hero, target, field, ally, label } = result;
    const { hit, damage, error } = resolveDamage(result, adjust);
    if (accept && p.kind === 'attack' && error) {
      release(operation);
      return toast(error, 'danger');
    }
    if (!receipt(operation)) return;
    const name = heroes[p.hero]?.name || 'Héroe';
    let text = name + ' · ' + publicActionLabel(p.kind, label, accept);
    if (!accept) text += ' · Anulada';
    else if (p.kind === 'end') stepTurn(1, p.id);
    else if (p.kind !== 'pass') {
      recordUndo(text, p.id);
      if (result.move) {
        setEncounter(prev=>applyPlayerMove(prev,actor.id,result.move));
        if (result.move.trap) toast('Movimiento detenido por una trampa. Resuelve el efecto.', 'danger');
      }
      if (p.kind === 'attack') setEncounter(prev => ({ ...prev, entries: prev.entries.map(e =>
        e.id === actor.id ? applyAttack(e,result.pool,hit,table.turnId) : e) }));
      else if (field) setEncounter(prev => ({ ...prev, entries: prev.entries.map(e => e.id === actor.id ? {
        ...e, [field]: true,
        ...(p.kind === 'reaction' && result.spell?.id === 8 ? {shieldActive:true} : {}),
      } : e) }));
      if (p.kind === 'attack') {
        const enemy = table.combatants.find(c => c.id === target.id)?.name || 'Enemigo';
        const bonus = result.total - p.natural;
        text += ' contra ' + enemy + ' · d20 (' + p.natural + ') ' + (bonus<0?'− ':'+ ') + Math.abs(bonus) + ' = ' + result.total;
        text += hit ? (result.critical?' · Crítico':' · Impacto')+' · '+damage+' de daño' : ' · Fallo';
        if (hit && damage) changeHp(target, -damage, false, result.critical, actor.id, null, {
          operationId: p.id, heroId: hero.id, publicName: enemy,
        });
        if (hit && result.pool?.extras.length) text += ' · '+result.pool.notation;
      }
      if (['help', 'inspire'].includes(p.kind)) {
        updateCampaignState(current => ({
          deedsByCharacter: appendDeed(current.deedsByCharacter, hero.id, {
            type: 'assist',
            operationId: p.id,
            label: `${labels[p.kind]} a ${ally.name}`,
          }),
        }));
      }
      if (result.gold || result.item || result.spell || result.resource) updateCharacter(hero.id, h => spend(h,p,result));
      if (result.gold) updateCharacter(ally.id, h => ({ ...h, coins: { ...h.coins, po: Number(h.coins?.po || 0) + result.gold } }));
      else if (p.kind === 'trade') updateCharacter(ally.id, h => ({ ...h, inventory: [...(h.inventory || []), { ...result.item, quantity: 1 }] }));
      if (p.kind === 'inspire') updateCharacter(ally.id, h => ({ ...h, combatInspiration: {
        name, die: bardInspirationDie(parseClassLevels(hero.classLine, ['Bardo', 'Barda'])[0]?.level ?? hero.level), remaining: 600,
      } }));
      if (['help','trade','inspire'].includes(p.kind)) text += ' → ' + ally.name;
      if (p.note) text += ' · ' + p.note;
    }
    const line = event(text, accept ? 'check_circle' : 'cancel', p.id);
    if (accept) line.costs = proposalCosts(p, result, hit);
    const cue = accept && proposalSound(p, result);
    if (cue) {
      line.cue = cue;
      playSound(cue);
    }
    if (accept && p.kind === 'attack' && hit && result.critical) {
      line.critical = true;
      announceCritical();
    }
    if (accept && p.kind === 'attack') {
      const record = attackRecord({
        id: p.id, round: table.round, actor: name, weapon: label, target,
        natural: p.natural, total: result.total, hit, damage, critical: result.critical,
        detail: describeDamage(result, adjust),
        recovery: { session: s.id, token: operation.token, line, defeated: hit && damage >= target.hp },
      });
      setEncounter(prev => appendAttack(prev, record));
    }
    const {request,npcChecks} = accept ? spellRequests(result,p) : {};
    if (npcChecks?.length) setEncounter(prev=>({...prev,entries:prev.entries.map(e=>{
      const check = npcChecks.find(c=>c.target===e.id);
      return check ? {...e,spellChecks:[...(e.spellChecks || []),check]} : e;
    })}));
    send(current => completeOperation(current, operation, state => {
      const progressed = accept ? advanceTeam(state, p, hit && damage >= target?.hp) : state;
      const next = { ...progressed, proposals: { ...state.proposals, [p.id]: { ...p, status: accept ? 'aprobada' : 'anulada' } } };
      if (request) next.requests = {...next.requests,[request.id]:request};
      if (accept && isReaction(p.kind)) {
        const answered = answer(next,p.request,p.hero,{ action: label, proposalId: p.id });
        const req = answered.requests[p.request];
        return logEvent(req.trigger && req.heroes.every(id=>req.answers[id]) ? closeRequest(answered,req) : answered,line);
      }
      return logEvent(next,line);
    }));
    toast(text, accept ? 'heal' : 'gold');
  }
  const automatic = proposals.find(p => {
    if (reservations[p.id] || changes[p.id]?.reviewRequired) return false;
    const evaluation = review(p);
    return !evaluation.error && !evaluation.manual && (p.kind !== 'trade' || p.accepted) &&
      !(p.kind === 'end' && waiting.some(r => r.kind === 'reaction'));
  });
  const automaticAttack = proposals.find(p => p.kind==='attack' && !reservations[p.id] &&
    !changes[p.id]?.reviewRequired && (() => {
      const result=review(p);
      return !result.error && !result.manual;
    })());
  useEffect(() => {
    if (busy || !synced || s.mode === 'manual') return;
    const operation = Object.values(reservations).find(op => op.device === device);
    if (operation) {
      if (receiptIds.includes(operation.id)) {
        const key = operation.type === 'proposal' ? 'proposals' : 'requests';
        const id = operation.id;
        send(current => completeOperation(current, operation, state => {
          const existing = state[key][id];
          if (!existing || existing.status || existing.closed) return state;
          const saved = attackRecords.find(item => item.id === id)?.recovery;
          if (existing.kind === 'attack' && saved?.session === s.id && saved.token === operation.token) {
            const next = advanceTeam(state, existing, saved.defeated);
            return logEvent({ ...next, proposals: { ...next.proposals, [id]: { ...existing, status:'aprobada' } } }, saved.line);
          }
          const patch = key === 'requests' ? { closed: true } : { status: 'procesada' };
          return { ...state, [key]: { ...state[key], [id]: { ...existing, ...patch } } };
        }));
        return;
      }
      if (operation.turn !== turn) return release(operation);
      const item = (operation.type === 'proposal' ? proposals : waiting).find(item => item.id === operation.id);
      const approval = JSON.parse(sessionStorage.getItem(approvalKey(s, operation)) || 'null');
      if (!item || !areSyncValuesEqual(approval?.operation, operation) || !areSyncValuesEqual(approval.item, item)) {
        release(operation);
        return toast('La solicitud cambió o perdió su confirmación. Revísala de nuevo.', 'gold');
      }
      const decision = { ...operation, accept: approval.accept, adjust: approval.adjust, cost: approval.cost, attack: approval.attack, move:approval.move, inventoryItem: approval.inventoryItem };
      if (operation.type === 'proposal') decide(item, decision);
      else finish(item, decision);
    } else if (automaticAttack) reserve(automaticAttack,'proposal',true);
    else if (s.mode === 'auto' && automatic) reserve(automatic, 'proposal', true);
  });
  const manual = s.mode === 'manual';
  const team = s.teamPlan?.status === 'aprobada' ? s.teamPlan : null;
  const offline = activeCampaign?.isRemote && onlineUsers && !isCampaignLoading && syncStatus !== 'error'
    ? missingParticipant(s, onlineUsers) : null;
  const deviceMissing = offline && s.claims[offline];
  const planId = team?.id;
  useEffect(() => disconnectGrace(s.id, planId, offline, deviceMissing, updateCampaignState),
    [deviceMissing, offline, planId, s.id, updateCampaignState]);
  const plans = normalizeCooperativeActions(campaignState.cooperativeActions)
    .filter(a => a.sessionId === s.id && a.status === 'lista' && a.id !== s.teamPlan?.id && !s.teamReviewed?.[a.id]);
  const decideTeam = (plan, accept) => updateCampaignState(state => {
    const current = state.combatSession;
    if (current?.id !== s.id || !state.liveTable) return {};
    const latestPlan = current.teamPlan?.id === plan.id ? current.teamPlan
      : normalizeCooperativeActions(state.cooperativeActions).find(item => item.id === plan.id);
    if (!areSyncValuesEqual(latestPlan, plan)) return {};
    return { combatSession: reviewTeam(current, latestPlan, accept, entries, heroes) };
  });
  useEffect(() => {
    if (manual) return;
    for (const p of proposals) {
      if (notified.current.has(p.id) || automaticAttack?.id===p.id || (s.mode === 'auto' && automatic?.id === p.id)) continue;
      notified.current.add(p.id);
      toast((heroes[p.hero]?.name || 'Jugador') + ' · ' + labels[p.kind], 'gold', {
        label: 'Revisar', onClick: () => document.getElementById('proposal-' + p.id)?.scrollIntoView({ block: 'center' }),
      });
    }
  });
  return <section className="battle-link">
    <header>
      <strong className="epic-heading text-accent-gold">Mesa compartida · {heroList.filter(h => s.claims[h.id]).length}/{heroList.length} fichas</strong>
      <MechanicHelp ids={['help','reaction','saving-throw','concentration']} title="Dirigir el combate" />
      <AppSelect ariaLabel="Modo de combate" disabled={busy || !synced} options={options(modes)} value={s.mode} onChange={mode => {
        if (mode === s.mode) return;
        const warning = modeWarning(mode, { proposals:proposals.length, requests:waiting.length, team });
        if (warning && !window.confirm(warning)) return;
        send(current => {
          if (mode !== 'manual') return { ...current, mode };
          const proposals = Object.fromEntries(Object.entries(current.proposals).map(([id, p]) =>
            [id, p.status ? p : { ...p, status: 'anulada' }]));
          const requests = Object.fromEntries(Object.entries(current.requests).map(([id, r]) =>
            [id, { ...r, closed: true }]));
          return { ...current, mode, proposals, requests, reservations: {},
            ...(current.teamPlan?.status === 'aprobada' ? { teamPlan: { ...current.teamPlan, status: 'cancelada' } } : {}) };
        });
      }}/>
    </header>
    {!synced && <p role="status">Espera a que la mesa se sincronice para cambiar de modo o aprobar acciones.</p>}
    {!manual && <>
      {team && <article className="call">
        <strong>{team.title} · {Object.keys(team.done).length}/2 acciones</strong>
        <p>{team.leaderName} + {team.allyName} {team.targetName && '→ ' + team.targetName}</p>
        <p role="status">{deviceMissing ? (heroes[offline]?.name || 'Jugador') + ' sin conexión. El plan se cancelará si no vuelve en 30 s.'
          : teamProblem(team, s, entries, heroes) || 'Cada participante usa su acción durante su turno.'}</p>
        <button disabled={busy || !synced} onClick={() => decideTeam(team, false)}>Cancelar plan</button>
      </article>}
      {plans.map(plan => {
          const problem = teamProblem(plan, s, entries, heroes) || (team ? 'Termina o cancela el plan en curso para aprobar otro.' : '');
        return <article className="call" key={plan.id}>
          <strong>{plan.title} · {plan.leaderName} {plan.allyName && '+ ' + plan.allyName}</strong>
          <p>{plan.targetName} {plan.detail}</p>
          {problem && <p>{problem}</p>}
          <button disabled={!!team || !!problem || busy || !synced} onClick={() => decideTeam(plan, true)}>Aprobar plan</button>
          <button disabled={busy || !synced} onClick={() => decideTeam(plan, false)}>Descartar plan</button>
        </article>;
      })}
      <Whispers heroes={heroList}/>
      <details><summary className="py-sm cursor-pointer text-accent-gold">Inspiración heroica</summary>
        {heroList.map(h => <button key={h.id} disabled={h.inspiration} onClick={() => {
          recordUndo('otorgar inspiración');
          updateCharacter(h.id, current => ({ ...current, inspiration: true }));
          toast('Inspiración para ' + h.name, 'gold');
        }}>{h.name}{h.inspiration ? ' · Activa' : ' · Otorgar'}</button>)}
      </details>
      {Object.values(reservations).filter(op => op.device !== device).map(op =>
        <p key={op.id}>Otra pestaña del DM está resolviendo una operación.
          <button onClick={() => { if (window.confirm('¿La otra pestaña se cerró sin resolver? Comprueba el estado antes de volver a aprobar.')) release(op); }}>Liberar operación</button>
        </p>)}
      {s.mode === 'auto' && <p>Se resuelven acciones compatibles. Revisa los conjuros, objetos y acciones libres.</p>}
      {proposals.map(p => {
        const r = review(p);
        const edit = changes[p.id] || {};
        const modify = patch => setChanges(current => ({ ...current, [p.id]: { ...current[p.id], ...patch } }));
        const resolved = p.kind === 'attack' && !r.error && resolveDamage(r,edit);
        const extra = r.missingCriticalDice && completeCriticalDamage(r, edit.extraRolls);
        return <article className="call" key={p.id} id={'proposal-' + p.id}>
          <strong>{heroes[p.hero]?.name} · {r.label || labels[p.kind]} {p.note}</strong>
          {r.error && <p>{r.error}</p>}
          {p.kind === 'attack' && r.target && <p>Objetivo · {r.target.name}</p>}
          {['trade','help','inspire'].includes(p.kind) && <p>Aliado · {r.ally?.name} {p.kind === 'trade' && !p.accepted && '· Esperando aceptación'}</p>}
          {r.charge ? <p>Se gastará 1 carga. Quedarán {(r.item.uses ?? r.item.maxUses) - 1} de {r.item.maxUses}.</p>
            : p.kind === 'item' && p.consume && !r.error && <p>Se consumirá una unidad.</p>}
          {r.cost && <p>{r.cost.label}{r.spell.conc && ' · Concentración'}</p>}
          {!!r.targets?.length && <p>Objetivos · {r.targets.map(t=>heroes[t.charId]?.name || t.name).join(', ')}</p>}
          {r.save && <p>Al aprobar · Salvación de {r.save.ability.toUpperCase()} contra CD {r.save.dc}</p>}
          {!!r.pool?.extras.length && <p>Daño · {r.pool.notation} · {r.pool.extras.map(e=>e.label).join(', ')}
            {r.pool.sneak && ' · Verifica la ventaja o el aliado cercano antes de aprobar.'}</p>}
          {r.move && <p>{r.move.trap ? 'Trampa en el recorrido. La miniatura se detendrá en esa casilla.' : 'Al aprobar se mueve la miniatura y se descuentan los metros.'}</p>}
          {r.manual && !r.move && p.kind === 'move' && <p>Tras aprobar, mueve la miniatura en la mesa táctica. Se descontará el recorrido real.</p>}
          {r.manual && !['attack','move'].includes(p.kind) && <p>La aprobación registra el uso. Aplica los efectos especiales en la mesa.</p>}
          {p.kind === 'attack' && !r.error && <div className="flex flex-wrap items-center gap-sm">
            <span>d20 {p.natural} · Total {r.total} contra CA {r.effectiveArmorClass}</span>
            {p.natural === 1 && <b className="rounded bg-semantic-danger/15 px-xs py-0.5 text-label-sm text-semantic-danger">Pifia (1 natural)</b>}
            <button onClick={() => modify({hit: !(edit.hit ?? r.hit)})}>{(edit.hit ?? r.hit) ? 'Impacto' : 'Fallo'} · Cambiar</button>
            {(edit.hit ?? r.hit) && <>
              {r.critical && <b className="rounded bg-accent-gold/15 px-xs py-0.5 text-label-sm text-accent-gold">Crítico (dados ×2)</b>}
              <span className="w-full break-words">{r.pool.formula} · {extra?.detail || r.damageDetail || r.baseDetail || 'Sin dados válidos'}</span>
              {extra && <small>Daño crítico calculado · {extra.total}</small>}
              {r.missingCriticalDice && !extra && <button type="button" disabled={busy || !!reservations[p.id]} onClick={async () => {
                setBusy(true);
                try {
                  const roll = await requestDiceRoll({ title:'Dados adicionales del crítico', dice:r.missingCriticalDice });
                  if (!roll) return;
                  const complete = completeCriticalDamage(r,roll.rolls);
                  if (complete) modify({extraRolls:roll.rolls, damage:Math.max(0,complete.total)});
                } finally { setBusy(false); }
              }}>Tirar solo los dados adicionales del crítico</button>}
              <label>Daño antes de defensas <input type="number" min="0" max="9999" value={edit.damage ?? (r.needsDamage ? '' : r.damage)} onChange={e => modify({ damage:e.target.value })}/></label>
              {resolved.error ? <p>{resolved.error}</p> :
                <small>{r.damageType && r.damageType + ' · '}{resolved.damage} de daño · {r.target.hp} → {Math.max(0,r.target.hp - resolved.damage)} PG</small>}
            </>}
          </div>}
          <div className="flex gap-xs">
            <button className="primary" disabled={busy || !synced || !!reservations[p.id] || !!r.error || !!resolved?.error || (p.kind === 'trade' && !p.accepted)} onClick={() => reserve(p,'proposal',true)}>{reservations[p.id] ? 'Procesando…' : resolved?.hit && !resolved.error ? `Aplicar ${resolved.damage} de daño` : 'Aprobar'}</button>
            <button disabled={!!reservations[p.id]} onClick={() => reserve(p,'proposal',false)}>Anular</button>
          </div>
        </article>;
      })}
      {waiting.map(req => {
        const difficulty = req.dc ?? dcById[req.id];
        const count = Object.keys(req.answers).length;
        return <article className="call" key={req.id}>
          <strong>{req.label} · {count}/{req.heroes.length} {difficulty ? '· CD ' + difficulty : ''}</strong>
          {req.heroes.map(id => {
            const result = req.answers[id];
            return <header key={id}><span>{heroes[id]?.name || 'Ausente'}</span>
              {result ? <b>{result.action || result.total} {difficulty ? result.autoFail || result.total < difficulty ? '· Fallo' : '· Éxito' : ''}</b> :
                req.kind !== 'reaction' && heroes[id] ? <button disabled={busy} onClick={async () => {
                  setBusy(true);
                  try {
                    const roll = await rollCheck(req,heroes[id],requestDiceRoll);
                    if (roll) send(current => answer(current,req.id,id,roll));
                  } finally { setBusy(false); }
                }}>Tirar por {heroes[id].name}</button> : 'Esperando'}
            </header>;
          })}
          <div className="flex flex-wrap gap-xs">
            <button disabled={busy || !!reservations[req.id] || (req.kind !== 'initiative' && count !== req.heroes.length)} className="primary" onClick={() => reserve(req,'request',true)}>
              {req.kind === 'initiative' ? 'Tirar restantes y comenzar' : 'Resolver y cerrar'}</button>
            <button disabled={busy || !!reservations[req.id]} onClick={() => reserve(req,'request',false)}>Cancelar</button>
          </div>
        </article>;
      })}
      {heroList.filter(h => s.signals[h.id] || s.plans[h.id]).map(h => <p key={h.id}>{h.name} · {[s.signals[h.id],s.plans[h.id]].filter(Boolean).join(' · ')}</p>)}
      <details>
        <summary className="cursor-pointer py-sm text-accent-gold">Pedir iniciativa, tirada o reacción</summary>
        <form onSubmit={request} className="grid gap-sm sm:grid-cols-2 lg:grid-cols-4">
          <AppSelect ariaLabel="Solicitud" options={options(checks)} value={kind} onChange={setKind}/>
          <AppSelect ariaLabel="Destinatario" options={[{ value:'',label:'Todos los presentes' },...heroList.map(h => ({ value:h.id,label:h.name }))]} value={recipient} onChange={setRecipient}/>
          {kind === 'skill' && <AppSelect ariaLabel="Habilidad" options={named(SKILLS)} value={skill} onChange={setSkill}/>}
          {kind === 'save' && <AppSelect ariaLabel="Atributo" options={named(ATTRS)} value={ability} onChange={setAbility}/>}
          {kind === 'custom' && <>
            <label>Dado d<input type="number" required min="2" max="100" value={sides} onChange={e => setSides(e.target.value)}/></label>
            <label>Modificador <input type="number" required min="-50" max="50" value={bonus} onChange={e => setBonus(e.target.value)}/></label>
          </>}
          {withDc && <div className="flex flex-wrap items-center gap-xs">
            <label>CD <input type="number" required min="1" max="99" value={dc} onChange={e => setDc(e.target.value)}/></label>
            <label><input type="checkbox" checked={hidden} onChange={e => setHidden(e.target.checked)}/> Oculta</label>
          </div>}
          <input aria-label="Motivo público" placeholder="Motivo público (opcional)" value={description} maxLength={100} onChange={e => setDescription(e.target.value)}/>
          <button type="submit" className="primary" disabled={!selected.length || waiting.some(r => r.kind === kind && r.heroes.some(id => selected.some(h => h.id === id)))}>Solicitar</button>
        </form>
      </details>
      <details><summary className="cursor-pointer py-sm">Dispositivos y fichas</summary>
        {heroList.map(h => <header key={h.id}>{h.name}
          {s.claims[h.id] ? <button onClick={() => {
            if ((proposals.some(p=>p.hero===h.id) || (team && [team.leaderId,team.allyId].includes(h.id) && !team.done[h.id]))
              && !window.confirm('Liberar esta ficha cancelará su participación pendiente. ¿Continuar?')) return;
            send(current => releaseHero(current, h.id));
          }}>Liberar ficha</button> : 'Disponible'}
        </header>)}
      </details>
    </>}
    <Chronicle session={s}/>
  </section>;
}
