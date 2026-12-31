import { useState } from 'react';
import Icon from '../../components/Icon';
import { useGame } from '../../context/GameContext';
import { TacticalBoard } from '../../components/TacticalBoard';
import { canRecharge, monsterHint, monsterProfile } from '../../utils/monsterRules';
import { measure, obstructed, barriers, validCell, validSurface, withBoardSurface } from '../../utils/tactics';
import { extraDamage, remainingMovement, opportunityTargets, turnActions } from '../../utils/turnOptions';
import { turnSpells, labels } from '../../utils/combatSession';
import { SPELLS } from '../../data/dndData';
import { isEncounterEnemy } from '../../utils/combatNavigation';
import CombatPrompts from './CombatPrompts';
import MonsterPanel from './MonsterPanel';
import { effectiveRollMode } from '../../utils/character';
import { isLairAction, matchesConcentration } from '../../utils/combatRules';
import { hasFeat } from '../../utils/featRules';

export default function DmTools({ entries, active, encounter, heroes, heroById, nameOf, setEncounter, offerReaction, session, mapSignal, onSignal,
  recordUndo, setCover, selectArea, setQuick, quick, strike, addLog, changeHp, heroId, setHero, toggleCondition, save }) {
  const { toast, activeCampaign } = useGame();
  const [selection, setSelection] = useState(null);
  const pick = selection?.turn===encounter.turnId ? selection?.id : null;
  const setPick = id=>setSelection({id,turn:encounter.turnId});
  const creatures = entries.filter(e=>e.kind==='npc' && e.side!=='scenery');
  const monsters = creatures.filter(e=>!isLairAction(e));
  const monster = monsters.find(e=>e.id===pick) || monsters.find(e=>e.id===(active?.lairOwner || active?.id)) || monsters[0];
  const saves = entries.flatMap(e=>(e.pendingSaves || []).filter(check=>
    (e.kind==='npc' ? e.hp : heroById[e.charId]?.hp.current)>0 &&
    matchesConcentration(e,heroById[e.charId],check)).map(check=>({e,check})));
  const target = active?.kind==='hero' ? entries.find(e=>e.id===quick.targetId) : heroId && entries.find(e=>e.charId===heroId);
  const distance = measure(active?.tile,target?.tile,encounter.terrain);
  const conditions = [...(target?.conditions || []),...(heroById[target?.charId]?.conditions || [])];
  const hints = [];
  if (active) {
    const hero=heroById[active.charId];
    const actor=hero ? {...hero,conditions:[...(hero.conditions || []),...(active.conditions || [])]} : active;
    const {cannotAct,mode}=effectiveRollMode(actor,'attack');
    if (active.lair) hints.push(active.actionUsed?'Guarida resuelta':'Resuelve la guarida antes de pasar el turno');
    else if (cannotAct) hints.push('No puede atacar en su estado actual');
    else {
      if (hero) {
        const spells = turnSpells(hero,active,SPELLS).filter(sp=>!/reacci|reaction/i.test(sp.time));
        const actions = turnActions(hero,active,{spells,enemies:monsters.some(e=>e.hp>0 && isEncounterEnemy(e)),
          allies:entries.some(e=>e.kind==='hero' && e.id!==active.id),tradable:hero.coins?.po ? ['gold'] : hero.inventory || []});
        if (actions.length) hints.push('Opciones · '+actions.map(key=>labels[key]).join(' · '));
        if (spells.length) hints.push('Conjuros disponibles · '+spells.map(sp=>sp.name).join(', '));
      } else if (!active.actionUsed) hints.push('Acción disponible');
      if (!active.bonusActionUsed) hints.push('Acción adicional disponible');
      const remaining = remainingMovement(hero,active);
      if (remaining) hints.push('Movimiento restante · '+remaining.toLocaleString('es-ES')+' m');
      if (!active.reactionUsed) hints.push('Reacción disponible');
      if (mode==='dis') hints.push('El atacante tiene desventaja. Revisa si alguna ventaja la cancela.');
    }
    if (!cannotAct && canRecharge(active)) hints.push('Tira recarga de '+monsterProfile(active).skill);
    if (heroById[active.charId]?.hp.current===0) hints.push('Revisa salvación contra muerte');
    for (const effect of active.effects || []) if (effect.remainingTurns===1) hints.push(effect.name+' termina este turno');
    if (!active.lair && !cannotAct && target && target.id!==active.id) {
      if (conditions.some(c=>['Paralizado','Aturdido','Restringido','Inconsciente','Cegado'].includes(c))) hints.push('Ventaja contra '+nameOf(target));
      if (conditions.includes('Paralizado') || conditions.includes('Inconsciente')) hints.push('Impactar a 1,5 m o menos provoca crítico');
      if (conditions.includes('Derribado')) hints.push('Derribado · ventaja a 1,5 m o menos, desventaja desde más lejos');
      if (target.cover) hints.push('Cobertura · +'+target.cover+' CA');
      if (distance != null) hints.push('Objetivo a '+distance.toLocaleString('es-ES')+' m');
      if (obstructed(active.tile,target.tile,barriers(encounter.terrain),encounter.terrain)) hints.push('Revisa la línea de visión');
    }
  }
  const update = (terrain,positions,move) => {
    recordUndo('editar mapa táctico');
    const mover = move && entries.find(e=>e.id===move.id);
    if (move?.cost && isEncounterEnemy(mover)) {
      const leaving = opportunityTargets(entries,move,encounter.terrain);
      const entering = entries.filter(heroEntry => {
        if (heroEntry.kind !== 'hero' || heroEntry.reactionUsed) return false;
        const hero = heroById[heroEntry.charId];
        const hasReachWeapon = hero?.attacks?.some(attack => /alabarda|lanza|pica|tridente|bast[oó]n|glaive|quarterstaff/i.test(attack.name));
        if (!hasFeat(hero, 'maestro-astil') || !hasReachWeapon || !validCell(heroEntry.tile,encounter.terrain)) return false;
        const route = [move.positions.get(move.id), ...(move.route?.path || [])];
        return route.slice(1).some((tile, index) =>
          measure(heroEntry.tile, route[index],encounter.terrain) > 3 && measure(heroEntry.tile, tile,encounter.terrain) <= 3);
      });
      const candidates = [...new Map([...leaving, ...entering].map(entry => [entry.id, entry])).values()];
      if (candidates.length) offerReaction(candidates,'opportunity','Hay un ataque de oportunidad disponible (movimiento o alcance de arma de asta).');
    }
    setEncounter(prev=>({...prev,terrain:terrain ? {...terrain,enabled:true} : undefined,entries:prev.entries.map(e=>{
      if (!positions.has(e.id)) return e;
      const next = {...e,tile:positions.get(e.id)};
      if (move?.id===e.id && move.cost) {
        next.movedMeters = (e.movedMeters || 0)+move.cost;
        next.movementUsed = move.exhausted;
        next.lastMoveRoute = [move.positions.get(move.id), ...(move.route?.path || [])];
      }
      return next;
    })}));
    if (move) addLog(move.message);
    if (move?.route.trap!=null) toast(move.message,'danger');
  };
  function aim(origin,dest) {
    if (origin.kind==='hero' && dest.kind==='npc') {
      setQuick(form=>({...form,kind:'attack',actorId:origin.charId,targetId:dest.id,attackIndex:0,damage:''}));
      toast('Objetivo seleccionado en Tirada rápida','gold');
    } else if (origin.kind==='npc' && dest.kind==='hero') {
      setPick(origin.id); setHero(dest.charId);
      toast('Objetivo seleccionado en Monstruos','gold');
    } else toast('Elige un personaje y una criatura.','gold');
  }
  function changeSurface(surface) {
    if (!validSurface(surface)) return;
    recordUndo('cambiar el acabado del tablero');
    setEncounter(prev => ({
      ...prev,
      terrain: withBoardSurface(prev.terrain, surface),
    }));
  }
  return <div className="dm-toolset">
    <CombatPrompts {...{entries,session,nameOf,setEncounter,recordUndo,changeHp,addLog}} />
    <TacticalBoard sharing={!!session} campaignId={activeCampaign?.id} entries={entries} activeId={active?.id} heroes={heroById} terrain={encounter.terrain} changeSurface={changeSurface}
      turnId={encounter.turnId} round={encounter.round} sceneRef={encounter.sceneRef}
      {...{nameOf,update,aim,setCover,mapSignal,onSignal}} selectArea={ids=>{selectArea(ids);toast(ids.length+' objetivos seleccionados','gold');}} />
    <details className="table-tool">
      <summary><Icon name="lightbulb" size={19}/> Asistente del DM <small>{saves.length ? (saves.length === 1 ? '1 salvación pendiente' : saves.length+' salvaciones pendientes') : active ? nameOf(active) : 'Sin turno'}</small></summary>
      <div className="tool-stack">
        {saves.map(({e,check})=><button key={check.id} onClick={()=>save(e,check)}>Concentración · {nameOf(e)} · Tirar CON contra CD {check.dc}</button>)}
        {active ? <>
          <strong>{nameOf(active)} · {monsterHint(active) || 'Recursos de turno'}</strong>
          <ul>{hints.map((h,i)=><li key={i}>• {h}</li>)}</ul>
          {heroById[active.charId]?.attacks?.length > 0 && <details key={active.id}>
            <summary>Daño de armas encantadas</summary>
            <p>Solo durante el encuentro. Añade el bono que aún no figure en el daño del arma.</p>
            {heroById[active.charId].attacks.map((attack,i)=><label key={i}>{attack.name}
              <input placeholder="Ej. 2 o 1d6" maxLength={6} defaultValue={active.weaponBonuses?.[attack.name] || ''}
                onBlur={event=>{
                  const raw = event.target.value.trim();
                  const formula = extraDamage(raw);
                  if (raw && !formula) {
                    event.target.value = active.weaponBonuses?.[attack.name] || '';
                    return toast('Usa un bono como 2 o 1d6.', 'danger');
                  }
                  if (formula === (active.weaponBonuses?.[attack.name] || '')) return;
                  recordUndo('modificar arma');
                  setEncounter(prev=>({...prev,entries:prev.entries.map(e=>e.id===active.id ?
                    {...e,weaponBonuses:{...e.weaponBonuses,[attack.name]:formula}} : e)}));
                }}/>
            </label>)}
          </details>}
        </> : <p>Elige un combatiente activo para ver sugerencias de turno.</p>}
        {monsters.filter(e=>e.hp>0 && !e.reactionUsed && e.id!==active?.id).length>0 &&
          <p>Con reacción · {monsters.filter(e=>e.hp>0 && !e.reactionUsed && e.id!==active?.id).map(nameOf).join(', ')}</p>}
        <p>Las sugerencias dependen de las condiciones registradas. El DM decide si se aplican.</p>
      </div>
    </details>
    {!!monsters.length && <details className="table-tool">
      <summary><Icon name="swords" size={19}/> Monstruos <small>{monster?.name}</small></summary>
      <div className="tool-stack">
        <label>Criatura<select value={monster.id} onChange={e=>setPick(e.target.value)}>
          {monsters.map(m=><option value={m.id} key={m.id}>{m.name} · {m.hp}/{m.maxHp} PG</option>)}
        </select></label>
        <MonsterPanel key={monster.id} entry={monster} {...{creatures,active,encounter,setEncounter,recordUndo,addLog,strike,changeHp,heroes,heroId,setHero,toggleCondition}}/>
      </div>
    </details>}
  </div>;
}
