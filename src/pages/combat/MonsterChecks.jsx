import { useState } from 'react';
import AppSelect from '../../components/AppSelect';
import { ATTRS, SKILLS } from '../../data/dndData';
import { effectiveD20Total, exhaustionD20Penalty, signed } from '../../utils/character';
import { monsterCheck, monsterCheckMode } from '../../utils/monsterOptions';

const modes = [{value:'normal',label:'Normal'},{value:'adv',label:'Ventaja'},{value:'dis',label:'Desventaja'}];

function NumberField({label,value,min=-10,max=30,change}) {
  return <label>{label}<input type="number" min={min} max={max} placeholder="Sin dato"
    value={value ?? ''} onChange={e=>change(e.target.value==='' ? '' :
      Math.max(min,Math.min(max,Math.trunc(Number(e.target.value)))))}/></label>;
}

export default function MonsterChecks({entry,configure,patch,profile,run,busy,requestDiceRoll,addLog,toast}) {
  const [key,setKey] = useState('percepcion');
  const [requested,setRequested] = useState('normal');
  const [reason,setReason] = useState('');
  const [traitId,setTrait] = useState('');
  const skill = SKILLS.find(s=>s.key===key) || SKILLS[0];
  const traits = (profile.abilities || []).filter(a=>a.kind==='passive' && a.skill===skill.key);
  const trait = traits.find(t=>t.id===traitId);
  const {mode,cancelled,natural} = monsterCheckMode(entry,skill,requested,trait);
  const {bonus,source} = monsterCheck(entry,skill.attr,skill.key);
  const modeLabel = modes.find(m=>m.value===mode).label;
  const update = (group,key,value)=>configure(group,{...profile[group],[key]:value});
  const training = (key,label) => <label className="tool-check">
    <input type="checkbox" checked={!!profile.trained?.[key]} onChange={e=>update('trained',key,e.target.checked)}/>
    Competente en {label}
  </label>;
  async function check() {
    const roll = await requestDiceRoll({title:entry.name+' · '+skill.name,mode,dice:mode==='normal'?[20]:[20,20]});
    if (!roll) return;
    const chosen=mode==='dis' ? Math.min(...roll.rolls) : Math.max(...roll.rolls);
    const total=effectiveD20Total(entry,chosen+bonus);
    const penalty=exhaustionD20Penalty(entry);
    const details=[entry.name,skill.name,cancelled ? 'Ventaja y desventaja anuladas' : modeLabel,
      natural!=='normal' && 'Condiciones',trait?.name,reason.trim(),'d20 ('+roll.rolls.join(', ')+')',
      chosen+' '+signed(bonus)+(penalty?' −'+penalty+' por agotamiento':'')+' = '+total].filter(Boolean).join(' · ');
    addLog(details);
    toast(details,'gold');
  }
  return <>
    <details>
      <summary>Tirar prueba · {skill.name}{bonus!=null && ' '+signed(bonus)}</summary>
      <div className="tool-stack">
        <AppSelect ariaLabel="Prueba del monstruo" value={skill.key} options={SKILLS.map(s=>({value:s.key,label:s.name}))}
          onChange={value=>{setKey(value);setTrait('');setRequested('normal');setReason('');}}/>
        <div className="tool-fields">
          <NumberField label={'Total manual de '+skill.name} value={profile.skills?.[skill.key]} change={v=>update('skills',skill.key,v)}/>
          {training(skill.key,skill.name)}
        </div>
        <p>{source}{bonus!=null && ' · '+signed(bonus)}. El total manual sustituye el cálculo.</p>
        {traits.map(t=><label className="tool-check" key={t.id}>
          <input type="checkbox" checked={traitId===t.id} onChange={e=>setTrait(e.target.checked?t.id:'')}/>
          ¿Aplica {t.name}? {t.note} (+ ventaja)
        </label>)}
        <div className="tool-fields">
          <AppSelect ariaLabel="Modo de prueba" value={requested} options={modes} onChange={setRequested}/>
          <input aria-label="Motivo de la prueba" placeholder="Motivo (opcional)" maxLength={100} value={reason} onChange={e=>setReason(e.target.value)}/>
        </div>
        {cancelled && <p>La ventaja y la desventaja se anulan.</p>}
        <button disabled={busy || bonus==null} onClick={()=>run(check)}>Tirar {skill.name} {bonus!=null && signed(bonus)} · {modeLabel}</button>
      </div>
    </details>
    <details>
      <summary>Características, sentidos y salvaciones</summary>
      <div className="tool-stack">
        <p>Deja vacíos los datos que desconozcas. Las competencias de habilidad se configuran en Tirar prueba.</p>
        <div className="tool-fields">
          <NumberField label="Bono de competencia" min={0} value={profile.proficiency} change={v=>configure('proficiency',v)}/>
          <label>Velocidad (m)<input type="number" min="0.5" step="0.5" max="300" value={entry.speed ?? ''} placeholder="9"
            onChange={e=>patch({speed:e.target.value==='' ? undefined : Math.max(.5,Math.min(300,Number(e.target.value)))})}/></label>
          <label>Sentidos<input maxLength={160} placeholder="Visión en la oscuridad…" value={profile.senses || ''} onChange={e=>configure('senses',e.target.value)}/></label>
        </div>
        <p>Una salvación manual sustituye el modificador y la competencia.</p>
        {ATTRS.map(a=>{
          const save=monsterCheck(entry,a.key).bonus;
          return <div className="tool-fields border-t border-outline/30 pt-xs" key={a.key}>
            <NumberField label={a.name} min={1} value={profile.stats?.[a.key]} change={v=>update('stats',a.key,v)}/>
            <NumberField label={'Salvación de '+a.label} value={a.key==='con'?profile.conSave:profile.saves?.[a.key]}
              change={v=>a.key==='con'?configure('conSave',v):update('saves',a.key,v)}/>
            <div>{training(a.key,a.label)}<small>Total · {save==null?'Sin dato':signed(save)}</small></div>
          </div>;
        })}
      </div>
    </details>
  </>;
}
