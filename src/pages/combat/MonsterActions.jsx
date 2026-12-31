import { useState } from 'react';
import AppSelect from '../../components/AppSelect';
import { ATTRS, SKILLS } from '../../data/dndData';
import { damageTypes } from '../../utils/monsterRules';
import { abilityStatus, monsterWeapons, spendAbility, weaponLabel, weaponPatch } from '../../utils/monsterOptions';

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

export function MonsterAbilities({entry,active,profile,configure,patch,requestDiceRoll,run,busy,addLog}) {
  const abilities=profile.abilities || [];
  const [editing,setEditing]=useState('');
  const selected=abilities.find(a=>a.id===editing) || abilities[0];
  const edit = values=>configure('abilities',abilities.map(a=>a===selected?{...a,...values}:a));
  async function use(ability,recharge) {
    const die = recharge ? (await requestDiceRoll({title:'Recarga · '+ability.name,dice:[6]}))?.rolls[0] : undefined;
    if (recharge && !die) return;
    const changes=spendAbility(entry,ability,active?.id,die);
    if (!changes) return;
    patch(changes,'habilidad de monstruo');
    const result = recharge ? 'd6 '+die+(die>=ability.recharge?' · disponible':' · sin recarga') :
      [ability.save && 'Salvación '+ability.save.toUpperCase(),ability.dc && 'CD '+ability.dc,'Resolver en mesa'].filter(Boolean).join(' · ');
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
        <p>Se registran usos y recargas por criatura. El DM resuelve el efecto en la mesa.</p>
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
        </>}
      </div>
    </details>
  </>;
}
