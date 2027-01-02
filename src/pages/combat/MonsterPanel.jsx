import { useState } from 'react';
import { useGame } from '../../context/GameContext';
import { canRecharge, damageTypes, monsterHint, monsterProfile } from '../../utils/monsterRules';
import { damagePool, parseAndRollFormula, effectiveRollMode } from '../../utils/character';
import { selectedWeapon, validMonsterDamage, weaponLabel } from '../../utils/monsterOptions';
import MonsterChecks from './MonsterChecks';
import { MonsterAbilities, MonsterAttacks } from './MonsterActions';
import AppSelect from '../../components/AppSelect';
import { isEncounterEnemy } from '../../utils/combatNavigation';
import { SRD_MONSTERS } from '../../data/dndData';

export default function MonsterPanel({ creatures, entry, active, encounter, setEncounter, recordUndo, addLog, strike, changeHp, heroes, heroId, setHero, toggleCondition }) {
  const { requestDiceRoll, toast } = useGame();
  const [busy,setBusy] = useState(false);
  const [type,setType] = useState('Fuego');
  const [amount,setAmount] = useState(5);
  const [adjust,setAdjust] = useState(null);
  if (!entry) return null;
  const profile = monsterProfile(entry);
  const alive = entry.hp > 0 && !effectiveRollMode(entry,'attack').cannotAct;
  const canAct = alive && active?.id === entry.id;
  const used = entry.strikesUsed || 0;
  const target = heroes.find(h => h.id === heroId);
  const targetEntry = encounter.entries.find(e => e.kind === 'hero' && e.charId === target?.id);
  const lair = creatures.find(e => e.lairOwner === entry.id);
  const inLair = lair && active?.id === lair.id;
  function patch(values, reason) {
    if (reason) recordUndo(reason);
    setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===entry.id ? {...e,...values}:e)}));
  }
  function configure(key,value) {
    patch({profile:{...entry.profile,[key]:value},...(key === 'recharge' ? {spentSkill:false,rechargeRolled:false} : {})});
  }
  function toggleLair() {
    if (lair && inLair) return toast('Avanza el turno antes de retirar la guarida.','gold');
    recordUndo('vincular guarida');
    const token = {kind:'npc', id:crypto.randomUUID(), name:'Guarida de '+entry.name, lair:true, lairOwner:entry.id, hp:1,maxHp:1,ac:0,init:20,initBonus:0,xp:0};
    setEncounter(prev=>({...prev,entries:lair ? prev.entries.filter(e=>e.id!==lair.id) : [...prev.entries,token]}));
  }
  async function run(task) {
    if (busy) return;
    setBusy(true);
    try { await task(); } finally { setBusy(false); }
  }
  async function recharge() {
    if (!canAct || !canRecharge(entry)) return;
    const roll = await requestDiceRoll({ title:'Recarga · ' + entry.name, dice:[6] });
    if (!roll) return;
    const ready = roll.rolls[0] >= profile.recharge;
    patch({spentSkill:!ready,rechargeRolled:true},'tirar recarga');
    addLog(entry.name + ' · recarga ' + roll.rolls[0] + ' · ' + (ready ? 'disponible' : 'sin recarga'));
    toast(ready ? 'Habilidad recuperada' : 'No se recargó este turno','gold');
  }
  async function useSkill() {
    let damage;
    if (profile.skillDamage?.trim()) {
      const pool = damagePool(profile.skillDamage);
      if (!pool?.dice.length || pool.dice.length > 30 || !target) return toast('Indica un objetivo y una fórmula válida, por ejemplo 2d6.','danger');
      const roll = await requestDiceRoll({ title: profile.skill, damage: pool });
      if (!roll) return;
      damage = parseAndRollFormula(profile.skillDamage,false,roll.rolls);
      if (!damage) return;
    }
    patch({skillUsed:true,spentSkill:!!profile.recharge,actionUsed:true},'habilidad especial');
    if (damage?.total > 0) changeHp(encounter.entries.find(e=>e.charId===target.id),-damage.total,false,false,entry.id);
    addLog(entry.name+' · '+profile.skill+(damage ? ' → '+target.name+' · '+damage.total+' de daño' : ' · resolver efecto en mesa'));
  }
  const base=selectedWeapon(entry);
  const weapon={...base,...adjust};
  const valid=validMonsterDamage(weapon.damage);
  const attack = legendary=>run(async ()=>{
    await strike(entry,target,legendary,weapon);
    setAdjust(null);
  });
  const options={entry,configure,patch,profile,run,busy,requestDiceRoll,addLog,toast,
    encounter,target,targetEntry,changeHp,toggleCondition};
  return <div className="tool-stack">
    <p>{monsterHint(entry)}</p>
    <AppSelect ariaLabel="Objetivo del monstruo" value={heroId || ''} onChange={setHero}
      options={[{value:'',label:'Elige personaje'},...heroes.map(h=>({value:h.id,label:h.name+' · CA '+h.ac}))]}/>
    <MonsterAttacks {...{entry,patch,base,adjust,setAdjust}}/>
    {!valid && <p role="status">Indica una fórmula válida, por ejemplo 2d6+4, con hasta 30 dados.</p>}
    <div className="tool-row">
      <button disabled={busy || !canAct || !target || entry.actionUsed || used>=profile.strikes || !valid}
        onClick={()=>attack(false)}>{weaponLabel(entry,weapon)} · {used}/{profile.strikes} usados</button>
      {profile.skill && (entry.spentSkill && profile.recharge ?
        <button disabled={busy || !canAct || !canRecharge(entry)} onClick={()=>run(recharge)}>
          {entry.skillUsed || entry.rechargeRolled ? 'Recarga el próximo turno' : 'Recargar d6 · '+profile.recharge+'+'}
        </button> :
        <button disabled={busy || !canAct || entry.actionUsed || entry.skillUsed || used>0} onClick={()=>run(useSkill)}>{profile.skill} {profile.skillDamage}</button>)}
      {profile.legendary > 0 && <button disabled={busy || !alive || !active || canAct || inLair || entry.lastLegendaryTurn===encounter.turnId ||
        (entry.legendaryUsed || 0)>=profile.legendary || !target || !valid}
        onClick={()=>attack(true)}>Ataque legendario · {profile.legendary-(entry.legendaryUsed || 0)} restantes</button>}
      {inLair && <button disabled={busy || !alive || lair.actionUsed || !target} onClick={()=>{
        recordUndo('acción de guarida');
        const hero = encounter.entries.find(e=>e.charId===target.id);
        if (!target.conditions?.includes('Derribado') && !hero.conditions?.includes('Derribado')) toggleCondition(hero.id,'Derribado',false);
        setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===lair.id?{...e,actionUsed:true}:e)}));
        addLog('Guarida de '+entry.name+' · temblor · '+target.name+' derribado');
      }}>Temblor · derribar tras fallar salvación</button>}
    </div>
    {profile.skill && <p>{profile.skillNote || 'La habilidad consume la acción. Resuelve los efectos narrativos en mesa.'}</p>}
    {profile.legendary > 0 && <p>Usa un ataque al terminar el turno de otro combatiente. Los usos se recuperan al iniciar el turno del jefe.</p>}
    <MonsterChecks {...options}/>
    <MonsterAbilities {...options} active={active} turnId={encounter.turnId}/>
    <div className="tool-row">
      <input aria-label="Cantidad de daño por tipo" type="number" min="1" max="9999" value={amount} onChange={e=>setAmount(e.target.value)} />
      <select aria-label="Tipo de daño al monstruo" value={type} onChange={e=>setType(e.target.value)}>
        {damageTypes.map(t=><option key={t}>{t}</option>)}
      </select>
      <button disabled={!Number.isInteger(+amount) || amount<1 || amount>9999} onClick={()=>changeHp(entry,-amount,true,false,null,type)}>Aplicar daño</button>
    </div>
    <details>
      <summary>Configurar habilidades, defensas y jefe</summary>
      <div className="tool-stack">
        <p>Perfil editable de esta criatura. Los ataques múltiples se tiran uno por uno para poder cambiar de objetivo.</p>
        {isEncounterEnemy(entry) && !lair && !profile.legendary && !profile.phase &&
          <label className="flex items-center gap-sm"><input type="checkbox" checked={!!profile.boss}
            onChange={e => configure('boss', e.target.checked)} /> Destacar como jefe de encuentro</label>}
        <div className="tool-fields">
          {[['strikes','Ataques por acción',[1,2,3,4,5,6]],['recharge','Recarga en d6',[0,2,3,4,5,6]],['legendary','Usos legendarios',[0,1,2,3,4,5]],['phase','Fase 2 al llegar a',[0,25,50,75]],['phaseBonus','Bono de ataque en fase 2',[0,1,2,3,4,5]]].map(([key,label,values])=>
            <label key={key}>{label}<select value={profile[key]} onChange={e=>configure(key,Number(e.target.value))}>
              {values.map(n=><option key={n} value={n}>{n ? n+(key==='phase'?'%':key==='recharge'?'+':'') : 'Sin efecto'}</option>)}
            </select></label>)}
        </div>
        {[['skill','Habilidad especial'],['skillNote','Descripción'],['skillDamage','Daño directo opcional (2d6)'],['phaseName','Nombre de la fase 2']].map(([key,label])=>
          <label key={key}>{label}<input value={profile[key] || ''} maxLength={key==='skillNote'?240:50} onChange={e=>configure(key,e.target.value)}/></label>)}
        {isEncounterEnemy(entry) && profile.phase>0 && <fieldset disabled={!!entry.phaseStarted} className="tool-stack">
          <legend className="text-accent-gold">{entry.phaseStarted ? 'Fase activada' : 'Al bajar a '+Math.floor(entry.maxHp*profile.phase/100)+' PG o menos'}</legend>
          <p>Se activa una sola vez si sobrevive al golpe. La forma cambia la CA y el arma, conserva los PG y la experiencia.</p>
          <div className="tool-fields">
            <label>Comportamiento<select value={profile.behavior || ''} onChange={e=>configure('behavior',e.target.value)}>
              <option value="">Mantener táctica</option><option value="guard">Defensa · +2 CA</option>
              <option value="assault">Asalto · +1 ataque</option><option value="recharge">Recuperar habilidad</option>
            </select></label>
            {[['form','Transformarse en'],['reinforcement','Pedir refuerzos']].map(([key,label])=>
              <label key={key}>{label}<select value={profile[key] || ''} onChange={e=>configure(key,e.target.value)}>
                <option value="">Sin cambio</option>{SRD_MONSTERS.map(m=><option key={m.name}>{m.name}</option>)}
              </select></label>)}
            {profile.reinforcement && <label>Cantidad<select value={profile.reinforcementCount || 1} onChange={e=>configure('reinforcementCount',Number(e.target.value))}>
              {[1,2,3,4].map(n=><option key={n}>{n}</option>)}</select></label>}
          </div>
        </fieldset>}
        {isEncounterEnemy(entry) && <button onClick={toggleLair}>{lair ? 'Retirar guarida' : 'Vincular guarida · iniciativa 20'}</button>}
        <p>El temblor de la guarida se aplica a un objetivo después de resolver la salvación. Deja de actuar si cae su dueño.</p>
        {[['resist','Resistencias · mitad'],['immune','Inmunidades · sin daño'],['weak','Vulnerabilidades · doble']].map(([key,label])=>
          <details key={key}><summary>{label} · {profile[key].join(', ') || 'Ninguna'}</summary>
            <div className="tool-row">{damageTypes.map(t=><button key={t} aria-pressed={profile[key].includes(t)} onClick={()=>
              configure(key,profile[key].includes(t)?profile[key].filter(x=>x!==t):[...profile[key],t])}>{t}</button>)}</div>
          </details>)}
      </div>
    </details>
  </div>;
}
