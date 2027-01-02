import { useLayoutEffect, useRef, useState } from 'react';
import AppSelect from '../../components/AppSelect';
import { ATTRS, SKILLS } from '../../data/dndData';
import { damagePool, effectiveD20Total, parseAndRollFormula, saveTotal } from '../../utils/character';
import { damageTypes } from '../../utils/monsterRules';
import { abilityStatus, monsterWeapons, spendAbility, validMonsterAbility, weaponLabel, weaponPatch } from '../../utils/monsterOptions';
import { CONDITIONS } from './combatData';

function AttackFields({weapon,change}) {
  return <div className="tool-fields">
    <label>Bonificador<input type="number" min="-20" max="50" value={weapon.bonus ?? 0}
      onChange={e=>change({bonus:Math.max(-20,Math.min(50,Math.trunc(+e.target.value)))})}/></label>
    <label>Dados de daño<input value={weapon.damage} maxLength={40} placeholder="2d6+4" onChange={e=>change({damage:e.target.value})}/></label>
  </div>;
}

export function MonsterAttacks({entry,patch,base,adjust,setAdjust}) {
  const list=monsterWeapons(entry);
  const extras=list.slice(1);
  const edit = values=>patch(weaponPatch(entry,{...base,...values}));
  function select(id) {
    setAdjust(null);
    patch({selectedAttackId:id});
  }
  function add(weapon) {
    const id=crypto.randomUUID();
    setAdjust(null);
    patch({selectedAttackId:id,profile:{...entry.profile,attacks:[...extras,{...weapon,id}]}},'añadir ataque');
  }
  return <>
    {list.length>1 && <AppSelect ariaLabel="Ataque del monstruo" value={base.id}
      options={list.map(a=>({value:a.id,label:weaponLabel(entry,a)}))} onChange={select}/>}
    {(base.type || base.range) && <p>{[base.type,base.range].filter(Boolean).join(' · ')}</p>}
    <details onToggle={e=>{if (e.target===e.currentTarget && !e.currentTarget.open) setAdjust(null);}}>
      <summary>Ajustar solo esta tirada</summary>
      <AttackFields weapon={{...base,...adjust}} change={values=>setAdjust({...adjust,...values})}/>
      <p>Cierra para descartar los ajustes. El perfil se conserva.</p>
    </details>
    <details>
      <summary>Editar ataques · {list.length}</summary>
      <div className="tool-stack">
        <div className="tool-row">
          <button onClick={()=>add({name:'Nuevo ataque',bonus:0,damage:''})}>Añadir ataque</button>
          <button onClick={()=>add({...base,name:base.name+' (copia)'})}>Duplicar ataque</button>
          {base.id!=='base' && <button onClick={()=>{
            setAdjust(null);
            patch({selectedAttackId:'base',profile:{...entry.profile,attacks:extras.filter(a=>a.id!==base.id)}},'quitar ataque');
          }}>Quitar ataque</button>}
        </div>
        <label>Nombre del ataque<input value={base.name} maxLength={60} onChange={e=>edit({name:e.target.value})}/></label>
        <AttackFields weapon={base} change={edit}/>
        <div className="tool-fields">
          <AppSelect ariaLabel="Tipo de ataque" value={base.type || ''} options={[{value:'',label:'Tipo sin indicar'},'Cuerpo a cuerpo','A distancia','Mixto']} onChange={type=>edit({type})}/>
          <label>Alcance<input maxLength={40} placeholder="Ej. 9/36 m" value={base.range || ''} onChange={e=>edit({range:e.target.value})}/></label>
          <AppSelect ariaLabel="Daño del ataque" value={base.damageType || ''} options={[{value:'',label:'Daño sin tipo'},...damageTypes]} onChange={damageType=>edit({damageType})}/>
        </div>
        <p>El alcance es orientativo. Cambiar de arma conserva los golpes usados.</p>
      </div>
    </details>
  </>;
}

const types = [{value:'action',label:'Acción'},{value:'reaction',label:'Reacción'},{value:'passive',label:'Rasgo pasivo'}];

export function MonsterAbilities({entry,active,profile,configure,patch,requestDiceRoll,run,busy,addLog,turnId,
  target,targetEntry,changeHp,toggleCondition,toast}) {
  const abilities=profile.abilities || [];
  const [editing,setEditing]=useState('');
  const latest=useRef({entry,active,profile,turnId});
  useLayoutEffect(()=>{latest.current={entry,active,profile,turnId};},[entry,active,profile,turnId]);
  const selected=abilities.find(a=>a.id===editing) || abilities[0];
  const edit = values=>configure('abilities',abilities.map(a=>a===selected?{...a,...values}:a));
  async function use(ability,recharge) {
    if (!validMonsterAbility(ability)) return toast('Revisa el nombre, el efecto, la fórmula de dados y la salvación/CD de esta habilidad.', 'danger');
    const startedOnTurn=turnId;
    const die = recharge ? (await requestDiceRoll({title:'Recarga · '+ability.name,dice:[6]}))?.rolls[0] : undefined;
    if (recharge && !die) return;
    if (recharge) {
      const current=latest.current;
      const currentAbility=current?.profile.abilities?.find(item=>item.id===ability.id);
      if (!current || current.turnId!==startedOnTurn || !currentAbility ||
          !abilityStatus(current.entry,currentAbility,current.active?.id).canRecharge) {
        toast('El turno o la habilidad cambió. No se aplicó la recarga.','gold');
        return;
      }
      const changes = spendAbility(current.entry,currentAbility,current.active?.id,die);
      if (!changes) {
        toast('La habilidad ya no puede recargarse en este turno.','gold');
        return;
      }
      patch(changes,'recarga de habilidad');
      const after=abilityStatus({...current.entry,...changes},currentAbility,current.active?.id);
      const result = 'd6 '+die+(after.remaining===0?' · sin usos':die>=currentAbility.recharge?' · disponible':' · sin recarga');
      addLog(entry.name+' · '+ability.name+' · '+result);
      return;
    }
    let rolledDamage = null;
    let rolledHealing = null;
    let saveResult = null;
    const effect = ability.effect || 'narrative';
    if (['damage','saveDamage'].includes(effect)) {
      const pool = damagePool(ability.formula);
      if (!pool?.dice.length || pool.dice.length > 30 || !targetEntry) {
        return toast(!targetEntry ? 'Elige un personaje objetivo.' : 'Indica una fórmula de daño válida, por ejemplo 2d6+3.', 'danger');
      }
      if (effect === 'saveDamage' && (!ability.save || !Number(ability.dc))) {
        return toast('Completa la salvación y su CD en el rasgo.', 'danger');
      }
      const damageRoll = await requestDiceRoll({ title: ability.name+' · daño', damage: pool });
      if (!damageRoll) return;
      rolledDamage = parseAndRollFormula(ability.formula, false, damageRoll.rolls);
      if (!rolledDamage) return toast('No se pudo resolver la fórmula de daño.', 'danger');
      if (effect === 'saveDamage') {
        const saveRoll = await requestDiceRoll({ title: target.name+' · salvación '+ability.save.toUpperCase(), dice:[20] });
        if (!saveRoll) return;
        const total = effectiveD20Total(target, saveRoll.rolls[0] + saveTotal(target, ability.save));
        saveResult = { total, success: total >= Number(ability.dc) };
        if (saveResult.success) rolledDamage.total = Math.floor(rolledDamage.total / 2);
      }
    }
    if (effect === 'heal') {
      const pool = damagePool(ability.formula);
      if (!pool?.dice.length || pool.dice.length > 30) return toast('Indica una fórmula de curación válida, por ejemplo 2d6+3.', 'danger');
      const healingRoll = await requestDiceRoll({ title: ability.name+' · curación', damage: pool });
      if (!healingRoll) return;
      rolledHealing = parseAndRollFormula(ability.formula, false, healingRoll.rolls);
      if (!rolledHealing) return toast('No se pudo resolver la fórmula de curación.', 'danger');
    }
    if (effect === 'condition') {
      if (!targetEntry || !ability.condition) return toast('Elige objetivo y condición para el rasgo.', 'danger');
      if (Boolean(ability.save) !== Boolean(Number(ability.dc))) {
        return toast('Completa tanto la salvación como su CD, o deja ambos vacíos.', 'danger');
      }
      if ([...(targetEntry.conditions || []), ...(target.conditions || [])].includes(ability.condition)) {
        return toast(`${target.name} ya tiene la condición «${ability.condition}».`, 'gold');
      }
      if (ability.save) {
        const saveRoll = await requestDiceRoll({ title: target.name+' · salvación '+ability.save.toUpperCase(), dice:[20] });
        if (!saveRoll) return;
        const total = effectiveD20Total(target, saveRoll.rolls[0] + saveTotal(target, ability.save));
        saveResult = { total, success: total >= Number(ability.dc) };
      }
    }
    const changes=spendAbility(entry,ability,active?.id);
    if (!changes) return;
    patch(changes,'habilidad de monstruo');
    if (rolledDamage && targetEntry) {
      changeHp(targetEntry,-rolledDamage.total,false,false,entry.id,ability.damageType || null);
    } else if (rolledHealing) {
      changeHp(entry,rolledHealing.total,false,false,entry.id);
    } else if (effect === 'condition' && !saveResult?.success) {
      const alreadyApplied = [...(targetEntry.conditions || []), ...(target.conditions || [])].includes(ability.condition);
      if (!alreadyApplied) toggleCondition(targetEntry.id,ability.condition,false);
    }
    const result = [rolledDamage && target.name+' · '+rolledDamage.total+' de daño',
        rolledHealing && 'Curó '+rolledHealing.total+' PG',
        effect==='condition' && (saveResult?.success ? 'Salvación superada' : ability.condition+' '+
          ([...(targetEntry?.conditions || []), ...(target?.conditions || [])].includes(ability.condition) ? 'ya estaba aplicado' : 'aplicado')),
        saveResult && 'Salvación '+saveResult.total+' contra CD '+ability.dc,
        !rolledDamage && !rolledHealing && effect!=='condition' && 'Resolver en mesa'].filter(Boolean).join(' · ');
    addLog(entry.name+' · '+ability.name+' · '+result);
  }
  return <>
    {abilities.map(a=>{
      const {remaining,reason,canRecharge}=abilityStatus(entry,a,active?.id);
      return <div key={a.id} className="border-t border-outline/30 pt-sm break-words">
        <strong>{a.name || 'Sin nombre'}</strong> · {types.find(t=>t.value===a.kind)?.label}
        {a.note && <p>{a.note}</p>}
        {a.kind!=='passive' && <div className="tool-row mt-xs">
          <button disabled={busy || !!reason || !a.name.trim()} onClick={()=>run(()=>use(a,canRecharge))}>
            {canRecharge?'Recargar d6 · '+a.recharge+'+':'Usar '+a.name}
          </button>
          <small>{[remaining!=null && remaining+' restantes',a.save && a.save.toUpperCase(),a.dc && 'CD '+a.dc,reason].filter(Boolean).join(' · ')}</small>
        </div>}
      </div>;
    })}
    <details>
      <summary>Editar rasgos y habilidades adicionales</summary>
      <div className="tool-stack">
        <p>Los efectos de daño, curación y condiciones se aplican desde aquí. Elige «Efecto narrativo» cuando el DM deba resolverlo en la mesa.</p>
        <div className="tool-row">
          <button onClick={()=>{
            const id=crypto.randomUUID();
            configure('abilities',[...abilities,{id,name:'Nueva habilidad',kind:'action'}]);
            setEditing(id);
          }}>Añadir habilidad</button>
          {selected && <button onClick={()=>patch({profile:{...entry.profile,abilities:abilities.filter(a=>a!==selected)}},'quitar habilidad')}>Quitar habilidad</button>}
        </div>
        {selected && <>
          {abilities.length>1 && <AppSelect ariaLabel="Habilidad a editar" options={abilities.map(a=>({value:a.id,label:a.name}))}
            value={selected.id} onChange={setEditing}/>}
          <label>Nombre de habilidad<input value={selected.name} maxLength={60} onChange={e=>edit({name:e.target.value})}/></label>
          <AppSelect ariaLabel="Tipo de habilidad" value={selected.kind} options={types} onChange={kind=>edit({kind})}/>
          <label>Descripción o condición<input value={selected.note || ''} maxLength={240} onChange={e=>edit({note:e.target.value})}/></label>
          {selected.kind==='passive' ? <AppSelect ariaLabel="Ventaja condicional en" value={selected.skill || ''}
            options={[{value:'',label:'Sin ventaja en pruebas'},...SKILLS.map(s=>({value:s.key,label:'Ventaja en '+s.name}))]}
            onChange={skill=>edit({skill})}/> :
            <div className="tool-fields">
              {[['uses','Usos por encuentro'],['dc','CD']].map(([key,label])=><label key={key}>{label}
                <input value={selected[key] ?? ''} placeholder="Sin límite" type="number" min="1" max="99"
                  onChange={e=>edit({[key]:e.target.value===''?'':Math.min(99,Math.max(1,Math.trunc(+e.target.value)))})}/></label>)}
              <AppSelect ariaLabel="Recarga de habilidad" value={selected.recharge || 0}
                options={[{value:0,label:'Sin recarga'},...[2,3,4,5,6].map(n=>({value:n,label:'Recarga d6 · '+n+'+'}))]}
                onChange={v=>edit({recharge:Number(v)})}/>
              <AppSelect ariaLabel="Salvación de habilidad" value={selected.save || ''}
                options={[{value:'',label:'Sin salvación'},...ATTRS.map(a=>({value:a.key,label:a.name}))]}
                onChange={save=>edit({save})}/>
            </div>}
          {selected.kind!=='passive' && <>
            <AppSelect ariaLabel="Efecto de habilidad" value={selected.effect || 'narrative'} options={[
              {value:'narrative',label:'Efecto narrativo · resolver manualmente'},
              {value:'damage',label:'Daño directo'},
              {value:'saveDamage',label:'Daño con salvación · mitad con éxito'},
              {value:'heal',label:'Curar al monstruo'},
              {value:'condition',label:'Aplicar condición'},
            ]} onChange={effect=>edit({effect})}/>
            {['damage','saveDamage','heal'].includes(selected.effect) && <label>{selected.effect==='heal'?'Fórmula de curación':'Fórmula de daño'}
              <input value={selected.formula || ''} placeholder="2d6+3" maxLength={40}
                onChange={event=>edit({formula:event.target.value})}/></label>}
            {['damage','saveDamage'].includes(selected.effect) && <AppSelect ariaLabel="Tipo de daño de habilidad"
              value={selected.damageType || ''} options={[{value:'',label:'Daño sin tipo'},...damageTypes]}
              onChange={damageType=>edit({damageType})}/>}
            {selected.effect==='condition' && <AppSelect ariaLabel="Condición de habilidad" value={selected.condition || ''}
              options={[{value:'',label:'Elige una condición'},...CONDITIONS]} onChange={condition=>edit({condition})}/>}
          </>}
        </>}
      </div>
    </details>
  </>;
}
