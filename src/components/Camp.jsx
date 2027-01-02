import { useLayoutEffect, useRef, useState } from 'react';
import { playSound } from '../utils/gameSound';
import { supabase } from '../lib/supabase';
import { useGame } from '../context/GameContext';
import { applyRest, canStartRest, effectiveMaxHp, mod, signed } from '../utils/character';
import { campDice, campEvents, campStats, restSummary, spendCampDie, validateCampRoll } from '../utils/camp';
import { hasFeat } from '../utils/featRules';
import './TableTools.css';

function CampSky() {
  return <svg viewBox="0 0 420 92" className="camp-sky" aria-hidden="true" style={{background:'#222b43'}}>
    <rect width="420" height="92" fill="#222b43"/>
    {Array.from({length:48},(_,i)=><circle key={i} cx={i*137%420} cy={i*17%60} r={i%3===0?1:.45} fill="#f6ead3"/>)}
    <circle cx="290" cy="30" r="17" fill="#f4deb6"/>
    <path d="M0 64L68 21 100 48 135 34 184 69 254 40 285 49 318 24 388 71 420 45V92H0" fill="#38405a"/>
    <path d="M0 33Q128 96 233 65T420 38V92H0" fill="#0c111d"/>
    {[58,83,107,122,282,310,328,358].map((x,i)=><path key={x} transform={'translate('+x+' 76) scale('+(1-i%3*.2)+')'} d="M0 -65L-12 -35H-7L-18 -18H-11L-20 -4H20L11 -18H18L7 -35H12Z" fill="#0c111d"/>)}
    <path d="M127 75L153 36 190 43 206 72 163 77Z" fill="#835a3e"/>
    <path d="M127 75L153 36 163 77Z" fill="#c39258"/><path d="M140 75L152 51 156 76Z" fill="#302535"/>
    <circle cx="228" cy="65" r="32" fill="#ef9743" opacity=".09"/>
    <ellipse cx="228" cy="77" rx="25" ry="3" fill="#9f572c"/>
    <path d="M228 77Q212 76 221 54L224 60Q231 49 227 40Q239 51 234 65L239 58Q244 75 228 77" fill="#ef8439"/>
    <path d="M228 77Q219 72 230 58Q229 66 233 68Q237 76 228 77" fill="#ffdb88"/>
  </svg>;
}

export default function Camp({ dm=false, heroes, hero }) {
  const { campaignState,activeCampaign,updateCampaignState,updateCharacter,combatUserId,requestDiceRoll,toast } = useGame();
  const [rolling,setRolling] = useState(false);
  const finishedCamp=useRef('');
  const {camp,campReport:report,combatSession,liveTable} = campaignState;
  const latest = useRef(null);
  useLayoutEffect(()=>{
    latest.current = {camp,heroes,hero,updateCharacter,campaignId:activeCampaign?.id};
    return ()=>{latest.current=null;};
  });
  if (dm && activeCampaign?.role==='member') return null;
  if (!dm && !camp && !report) return null;
  const eligible = heroes.filter(canStartRest);
  const unavailable = heroes.filter(h=>!canStartRest(h));
  const party = eligible.filter(h=>camp?.members.includes(h.id));
  const ready = party.filter(h=>camp.confirmations[h.id]?.ready);
  const actor = combatUserId || 'local';
  function start(type) {
    if (!eligible.length) return toast('Nadie tiene al menos 1 PG para iniciar un descanso.','gold');
    updateCampaignState(state=>state.camp ? {} : {camp:{
      id:crypto.randomUUID(),type,members:eligible.map(h=>h.id),confirmations:{},
      start:Object.fromEntries(eligible.map(h=>[h.id,campStats(h)])),
      watches:['','','',''],event:'',
    }});
  }
  function patch(change) {
    updateCampaignState(state=>state.camp?.id===camp.id ? {camp:{...state.camp,...change(state.camp)}} : {});
  }
  async function rollDie(h,sides) {
    setRolling(true);
    try {
      const chef = h && camp?.type==='short' && hasFeat(h,'chef');
      const roll=await requestDiceRoll({title:h ? h.name+' · dado de golpe'+(chef?' · Chef d8':'') : 'Suceso nocturno',dice:chef?[sides,8]:[sides]});
      if (!roll) return;
      if (!h) {
        patch(()=>({event:campEvents[roll.rolls[0]-1]}));
        return;
      }
      const currentCamp=()=>{
        const state=latest.current;
        if (!state || state.campaignId!==activeCampaign?.id || (!dm && state.hero?.id!==h.id) ||
            !state.heroes.some(member=>member.id===h.id && canStartRest(member))) return null;
        return state.camp;
      };
      const readRemote=async()=>{
        const result=await supabase.rpc('get_campaign_camp',{cid:activeCampaign.id});
        if (!result.error) return result.data;
        if (!['PGRST202','42883'].includes(result.error.code)) throw result.error;
        const {data,error}=await supabase.from('campaigns').select('state->camp').eq('id',activeCampaign.id).maybeSingle();
        if (error) throw error;
        return data?.camp;
      };
      // Members may finish a roll before the DM's cancellation reaches this device.
      const verifyRemote=activeCampaign?.isRemote && activeCampaign.role==='member';
      const valid=await validateCampRoll(camp.id,h.id,currentCamp,verifyRemote ? readRemote : null);
      if (!valid || !currentCamp()) {
        toast('El descanso cambió. No se gastó el dado de golpe.','gold');
        return;
      }
      const member = latest.current.heroes.find(person => person.id === h.id);
      if (!canStartRest(member)) {
        toast('El personaje ya no tiene 1 PG. No se gastó el dado de golpe.','gold');
        return;
      }
      const accepted = latest.current.updateCharacter(h.id, current => spendCampDie(current, sides, roll.rolls[0], chef ? roll.rolls[1] : null));
      if (accepted && spendCampDie(member, sides, roll.rolls[0], chef ? roll.rolls[1] : null).hp.current > member.hp.current) playSound('heal');
    } catch {
      toast('No se pudo verificar el descanso. El dado de golpe sigue disponible.','danger');
    } finally { setRolling(false); }
  }
  function finish() {
    if (!dm || !camp || finishedCamp.current===camp.id || !party.length || ready.length!==party.length) return;
    finishedCamp.current=camp.id;
    const rows = restSummary(camp,party);
    const speaker = party.find(h => hasFeat(h,'lider-inspirador'));
    const inspirationAbility = speaker?.traits?.find(t => t.featId === 'lider-inspirador')?.featChoices?.spellAbility || 'car';
    const temporaryHp = speaker ? Math.max(1, Number(speaker.level)||1) + mod(speaker.stats?.[inspirationAbility] ?? speaker.stats?.car ?? 10) : 0;
    const inspiredIds = new Set(speaker ? [speaker.id, ...party.filter(h=>h.id!==speaker.id).slice(0,5).map(h=>h.id)] : []);
    let healed = false;
    for (const h of party) {
      const next = applyRest(h, camp.type);
      const inspired = inspiredIds.has(h.id);
      const result = inspired ? { ...next, hp: { ...next.hp, temp: Math.max(Number(next.hp?.temp)||0, temporaryHp) } } : next;
      const accepted = updateCharacter(h.id, () => result);
      if (accepted && result.hp.current > h.hp.current) healed = true;
    }
    if (healed) playSound('heal');
    updateCampaignState(state=>state.camp?.id===camp.id
      ? {camp:null,campReport:{id:camp.id,type:camp.type,rows,event:camp.event}}
      : {});
    toast('Descanso completado. Resumen en Descanso y Botín y en Mesa.','heal');
  }
  return <details className="table-tool camp-tool" open={!!camp}>
    <summary>Campamento <small>{camp ? ready.length+' de '+party.length+' listos' : report ? 'Último descanso' : 'Reunir al grupo'}</small></summary>
    <CampSky/>
    <div className="tool-stack">
      {!camp && dm && <>
        <p>{eligible.length} {eligible.length===1?'personaje puede':'personajes pueden'} descansar. Cada participante confirma desde Mesa.</p>
        {!!unavailable.length && <p role="status">Fuera del descanso · {unavailable.map(h=>`${h.name} (${h.dead || h.deathSaves?.dead?'muerto':'0 PG'})`).join(', ')}. Necesitan al menos 1 PG para empezar.</p>}
        <div className="tool-row">
          <button disabled={!eligible.length} onClick={()=>start('short')}>Iniciar descanso corto</button>
          <button disabled={!eligible.length} onClick={()=>start('long')}>Iniciar descanso largo</button>
        </div>
      </>}
      {!camp && report && <>
        <strong>Último descanso {report.type==='long'?'largo':'corto'}</strong>
        {report.rows.map(r=><p key={r.id}>{r.name} · {signed(r.hp)} PG · {signed(r.slots)} espacios · {signed(r.dice)} dados · {signed(r.resources)} recursos</p>)}
        {report.event && <p>{report.event}</p>}
      </>}
      {camp && <>
        <strong>Descanso {camp.type==='long'?'largo':'corto'}</strong>
        <p>{camp.type==='short'?'Cada dado de golpe se gasta al tirar. El DM recupera los recursos del grupo al terminar.':'Al terminar, se recuperan los PG, los espacios y los recursos de la ficha.'}</p>
        {!!unavailable.length && <p role="status">Fuera del descanso · {unavailable.map(h=>`${h.name} (${h.dead || h.deathSaves?.dead?'muerto':'0 PG'})`).join(', ')}. Necesitan al menos 1 PG para empezar.</p>}
        {party.map(h=>{
          const check=camp.confirmations[h.id];
          const linked=activeCampaign?.role==='member' && combatSession && combatSession.mode!=='manual' &&
            liveTable?.combatants?.some(e=>e.characterId===h.id);
          const canEdit=dm || (h.id===hero?.id && (!linked || combatSession.claims?.[h.id]===actor) && (!check?.ready || check.by===actor));
          return <div className="tool-row" key={h.id}>
            <strong>{h.name} · {h.hp.current}/{effectiveMaxHp(h)} PG</strong>
            {canEdit && !check?.ready && camp.type==='short' && campDice(h).map(d=>
              <button key={d.sides} disabled={rolling || h.hp.current>=effectiveMaxHp(h)} onClick={()=>rollDie(h,d.sides)}>Gastar d{d.sides}{hasFeat(h,'chef')?' + Chef d8':''} · {d.left} disp.</button>)}
            {canEdit ? <button aria-pressed={!!check?.ready} disabled={rolling} onClick={()=>patch(c=>({
              confirmations:{...c.confirmations,[h.id]:{by:actor,ready:!check?.ready}},
            }))}>{check?.ready?'Listo ✓':'Confirmar descanso'}</button> :
              <span>{check?.ready?'Listo ✓':linked && h.id===hero?.id?'Vincula tu ficha':'Pendiente'}</span>}
          </div>;
        })}
        {camp.type==='long' && <>
          <div className="tool-fields">
            {camp.watches.map((id,i)=><label key={i}>Guardia {i+1}
              {dm ? <select value={id} onChange={e=>{
                const value=e.target.value;
                patch(c=>({watches:c.watches.map((w,j)=>i===j?value:w)}));
              }}><option value="">Sin asignar</option>{party.map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select>
                : <strong>{party.find(h=>h.id===id)?.name || 'Sin asignar'}</strong>}
            </label>)}
          </div>
          {dm && <button disabled={rolling} onClick={()=>rollDie(null,6)}>Tirar suceso nocturno · d6</button>}
          {camp.event && <p>{camp.event}</p>}
        </>}
        {dm && <div className="tool-row">
          <button disabled={rolling || !party.length || ready.length!==party.length} onClick={finish}>Completar descanso</button>
          <button disabled={rolling} onClick={()=>{if(window.confirm('¿Cerrar sin aplicar el descanso? Se conservan los dados de golpe gastados y sus curaciones.')) updateCampaignState({camp:null});}}>Cancelar</button>
        </div>}
      </>}
    </div>
  </details>;
}
