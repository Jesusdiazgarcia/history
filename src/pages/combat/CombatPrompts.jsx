import { useEffect, useState } from 'react';
import { useGame } from '../../context/GameContext';
import { effectiveD20Total, effectiveRollMode } from '../../utils/character';
import { monsterCheck } from '../../utils/monsterOptions';
import { actionPlan, resolveSubclassAction } from '../../utils/subclassActions';
import { attackStillHits, modifierLabel, modifierOptionsFor } from '../../utils/subclassReactions';

function SavePrompt({ entry, check, resolve }) {
  const { requestDiceRoll } = useGame();
  const [bonus,setBonus] = useState(monsterCheck(entry,check.ability).bonus ?? 0);
  const [busy,setBusy] = useState(false);
  async function roll() {
    setBusy(true);
    try {
      const {mode,autoFail} = effectiveRollMode(entry,'save','normal',check.ability);
      const result = autoFail ? null : await requestDiceRoll({ title:entry.name+' · '+check.label, mode, dice:mode==='normal'?[20]:[20,20] });
      if (!result && !autoFail) return;
      const total = autoFail ? 0 : effectiveD20Total(entry,
        (mode==='dis' ? Math.min(...result.rolls) : Math.max(...result.rolls)) + Number(bonus));
      resolve(autoFail ? 'Fallo automático' : total+' · '+(total>=check.dc?'Éxito':'Fallo'));
    } finally { setBusy(false); }
  }
  return <div className="table-tool tool-stack" role="status">
    <strong>{entry.name} · {check.label} · CD {check.dc}</strong>
    <div className="tool-row">
      <label>Modificador de {check.ability.toUpperCase()} <input type="number" min="-10" max="30" value={bonus} onChange={e=>setBonus(e.target.value)}/></label>
      <button disabled={busy || bonus==='' || !Number.isInteger(Number(bonus)) || bonus < -10 || bonus > 30} onClick={roll}>Tirar salvación</button>
      <button disabled={busy} onClick={()=>resolve('Resuelta en mesa')}>Ya resuelta</button>
    </div>
  </div>;
}

function PendingHit({ entry, name, session, resolve, entries, recordUndo, setEncounter }) {
  const { characters, updateCharacter, requestDiceRoll, toast } = useGame();
  const hit = entry.pendingImpact;
  const req = session?.requests[hit.requestId];
  const waiting = req && !req.closed && session.mode!=='manual';
  const shield = entry.shieldActive && !hit.critical && hit.total < hit.ac+5;
  const [amount,setAmount] = useState(hit.damage);
  const [busy,setBusy] = useState(false);
  useEffect(() => { setAmount(hit.damage); }, [hit.damage]);

  const attackOptions = [];
  const damageOptions = [];
  for (const heroEntry of entries.filter(item => item.kind === 'hero')) {
    const hero = characters.find(character => character.id === heroEntry.charId);
    if (!hero) continue;
    if (hit.total > 0) {
      for (const option of modifierOptionsFor(hero, { kind: 'attack', self: false, succeeded: true, mode: 'normal' })) {
        if (!['Palabras cortantes', 'Torcer la suerte'].includes(option.action.title)) continue;
        if (option.needsReaction && heroEntry.reactionUsed) continue;
        attackOptions.push({ ...option, hero, heroEntry, heroName: hero.name,
          choice: option.action.title === 'Torcer la suerte' ? 'penalty' : '' });
      }
    }
    if (hit.damage > 0) {
      const self = heroEntry.charId === entry.charId;
      for (const option of modifierOptionsFor(hero, { kind: 'damage', self, incomingAttack: true })) {
        if (option.needsReaction && heroEntry.reactionUsed) continue;
        damageOptions.push({ ...option, hero, heroEntry, heroName: hero.name,
          choice: option.action.title === 'Palabras cortantes' ? 'penalty' : '' });
      }
    }
  }

  const applyOption = async (option, applyTo) => {
    if (busy || waiting) return;
    const { hero, heroEntry, action } = option;
    if (option.needsReaction && heroEntry.reactionUsed) return toast('Ese personaje ya gastó su reacción.', 'gold');
    const plan = actionPlan(hero, action, { count: 1 });
    if (plan.error) return toast(plan.error, 'danger');
    setBusy(true);
    try {
      const diceRoll = plan.dice.length
        ? await requestDiceRoll({ title: option.heroName + ' · ' + action.title, dice: plan.dice })
        : { rolls: [] };
      if (!diceRoll) return;
      const outcome = resolveSubclassAction([hero], hero.id, {
        id: crypto.randomUUID(), key: option.actionKey, rolls: diceRoll.rolls,
        choice: option.choice, mode: 'normal',
        ...(applyTo === 'attack' ? { roll: hit.total } : { damage: hit.damage }),
      }, []);
      if (outcome.error) return toast(outcome.error, 'danger');
      const modifier = outcome.modifier;
      if (!modifier) return;
      const updated = outcome.characters.find(character => character.id === hero.id);
      const currentHero = characters.find(character => character.id === hero.id);
      if (!currentHero || currentHero !== hero) {
        return toast('La ficha cambió durante la tirada. Vuelve a intentarlo.', 'danger');
      }
      recordUndo('reacción · ' + action.title);
      updateCharacter(hero.id, current => current === hero ? updated : current);
      if (option.needsReaction) {
        setEncounter(prev => ({ ...prev, entries: prev.entries.map(item =>
          item.id === heroEntry.id ? { ...item, reactionUsed: true } : item) }));
      }
      let nextHit = { ...hit };
      if (applyTo === 'attack') {
        const stillHit = attackStillHits(hit.natural ?? null, modifier.after, hit.ac, hit.critical);
        nextHit = {
          ...hit, total: modifier.after, damage: stillHit ? hit.damage : 0,
          modifiers: [...(hit.modifiers || []), { id: crypto.randomUUID(), label: modifierLabel(option, option.choice),
            detail: `${modifier.before} → ${modifier.after}${stillHit ? '' : ' · impacto anulado'}` }],
        };
      } else {
        nextHit = {
          ...hit, damage: modifier.after,
          modifiers: [...(hit.modifiers || []), { id: crypto.randomUUID(), label: modifierLabel(option, option.choice),
            detail: modifier.negated ? 'impacto anulado' : `${modifier.before} → ${modifier.after} de daño` }],
        };
      }
      setEncounter(prev => ({ ...prev, entries: prev.entries.map(item =>
        item.id === entry.id ? { ...item, pendingImpact: nextHit } : item) }));
      toast(`${option.heroName} · ${modifierLabel(option, option.choice)}: ${applyTo === 'attack'
        ? `ataque ${modifier.before} → ${modifier.after}${nextHit.damage === 0 ? ' · sin daño' : ''}`
        : modifier.negated ? 'ataque convertido en fallo' : `daño ${modifier.before} → ${modifier.after}`}`, 'gold');
    } finally {
      setBusy(false);
    }
  };

  const hasOptions = attackOptions.length > 0 || damageOptions.length > 0;
  return <div className="table-tool tool-stack" role="status" data-pending-impact="true" tabIndex={-1}>
    <strong>{name} · Ataque {hit.total} contra CA {hit.ac} · {hit.damage} de daño pendiente</strong>
    {hit.modifiers?.map((item, idx) => <small key={item.id || `${item.label}-${idx}`}>{item.label} · {item.detail}</small>)}
    {waiting ? <p>Esperando reacción. Puedes cancelar la solicitud en la mesa compartida.</p> :
      shield ? <button onClick={()=>resolve(0)}>Escudo bloquea el impacto · Cerrar</button> :
        <div className="tool-row">
          <label>Daño tras la reacción <input type="number" min="0" max="9999" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
          <button disabled={busy || amount==='' || !Number.isInteger(Number(amount)) || amount < 0 || amount > 9999}
            onClick={()=>resolve(Number(amount))}>Resolver impacto</button>
        </div>}
    {hasOptions && <div className="tool-stack">
      <small>{waiting ? 'Cuando termine la reacción podrás aplicar estos modificadores.' : 'Reacciones y modificadores de subclase'}</small>
      {attackOptions.length > 0 && <div className="tool-row">
        {attackOptions.map(option => <button key={'attack-' + option.heroId + option.actionKey} disabled={busy || waiting}
          onClick={() => applyOption(option, 'attack')}>
          {option.heroName} · {modifierLabel(option, option.choice)} · ataque
        </button>)}
      </div>}
      {damageOptions.length > 0 && <div className="tool-row">
        {damageOptions.map(option => <button key={'damage-' + option.heroId + option.actionKey} disabled={busy || waiting}
          onClick={() => applyOption(option, 'damage')}>
          {option.heroName} · {modifierLabel(option, option.choice)} · daño
        </button>)}
      </div>}
    </div>}
  </div>;
}

export default function CombatPrompts({entries,session,nameOf,setEncounter,recordUndo,changeHp,addLog}) {
  const {toast} = useGame();
  return entries.map(entry=><div key={entry.id} className="contents">
    {entry.pendingImpact && <PendingHit
      key={entry.pendingImpact.requestId || entry.pendingImpact.impactId || `${entry.id}-${entry.pendingImpact.sourceId || 'hit'}-${entry.pendingImpact.natural ?? 'x'}-${entry.pendingImpact.total}`}
      entry={entry} name={nameOf(entry)}
      session={session} entries={entries} recordUndo={recordUndo} setEncounter={setEncounter} resolve={amount=>{
      const hit = entry.pendingImpact;
      recordUndo('resolver impacto');
      setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===entry.id ? {...e,pendingImpact:null} : e)}));
      if (amount) changeHp(entry,-amount,false,hit.critical,hit.sourceId);
      else addLog(nameOf(entry)+' evitó el daño');
    }}/>}
    {entry.spellChecks?.map(check=><SavePrompt key={check.id} entry={entry} check={check} resolve={result=>{
      const text = entry.name+' · '+check.label+' contra CD '+check.dc+' · '+result;
      setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===entry.id ?
        {...e,spellChecks:e.spellChecks?.filter(c=>c.id!==check.id)} : e)}));
      toast(text,'gold');
      addLog(text);
    }}/>) }
  </div>);
}
