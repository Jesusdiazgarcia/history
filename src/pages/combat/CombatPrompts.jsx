import { useState } from 'react';
import { useGame } from '../../context/GameContext';
import { effectiveRollMode } from '../../utils/character';
import { monsterProfile } from '../../utils/monsterRules';

function SavePrompt({ entry, check, resolve }) {
  const { requestDiceRoll } = useGame();
  const [bonus,setBonus] = useState(check.ability === 'con' ? monsterProfile(entry).conSave || 0 : 0);
  const [busy,setBusy] = useState(false);
  async function roll() {
    setBusy(true);
    try {
      const {mode,autoFail} = effectiveRollMode(entry,'save','normal',check.ability);
      const result = autoFail ? null : await requestDiceRoll({ title:entry.name+' · '+check.label, mode, dice:mode==='normal'?[20]:[20,20] });
      if (!result && !autoFail) return;
      const total = autoFail ? 0 : (mode==='dis' ? Math.min(...result.rolls) : Math.max(...result.rolls)) + Number(bonus);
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

function PendingHit({entry, name, session, resolve}) {
  const hit = entry.pendingImpact;
  const req = session?.requests[hit.requestId];
  const waiting = req && !req.closed && session.mode!=='manual';
  const shield = entry.shieldActive && !hit.critical && hit.total < hit.ac+5;
  const [amount,setAmount] = useState(hit.damage);
  return <div className="table-tool tool-stack" role="status">
    <strong>{name} · Ataque {hit.total} contra CA {hit.ac} · {hit.damage} de daño pendiente</strong>
    {waiting ? <p>Esperando reacción. Puedes cancelar la solicitud en la mesa compartida.</p> :
      shield ? <button onClick={()=>resolve(0)}>Escudo bloquea el impacto · Cerrar</button> :
        <div className="tool-row">
          <label>Daño tras la reacción <input type="number" min="0" max="9999" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
          <button disabled={amount==='' || !Number.isInteger(Number(amount)) || amount < 0 || amount > 9999}
            onClick={()=>resolve(Number(amount))}>Resolver impacto</button>
        </div>}
  </div>;
}

export default function CombatPrompts({entries,session,nameOf,setEncounter,recordUndo,changeHp,addLog}) {
  const {toast} = useGame();
  return entries.map(entry=><div key={entry.id} className="contents">
    {entry.pendingImpact && <PendingHit key={entry.pendingImpact.requestId} entry={entry} name={nameOf(entry)} session={session} resolve={amount=>{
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
    }}/>)}
  </div>);
}
