import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { remainingAttacks } from '../utils/turnOptions';
import RuleHint from './RuleHint';
import './TableTools.css';

const topics = {
  sheet: ['Tu ficha','Prueba una habilidad tocando su bonificador. La ficha suma los modificadores a tu d20.', ['PG','CA','CON','Dados de golpe','Ventaja']],
  combat: ['Dirigir un turno','Elige el objetivo en la mesa táctica y revisa las condiciones en Asistente del DM antes de tirar.', ['Acción','Reacción','Ventaja','CA','CD','Cobertura','Concentración']],
  spells: ['Lanzar un conjuro','Comprueba el alcance y los espacios disponibles. Si ya mantienes un conjuro, revisa la concentración antes de lanzar otro.', ['Truco','Ranuras','Concentración','CD','CON']],
  table: ['Participar en la mesa','Elige tu ficha. Cuando el DM comparta el combate, vincúlala para proponer acciones y responder a tiradas.', ['Acción','Reacción','Ventaja','PG','CA','CD']],
};

export default function PlayGuide({topic,hero}) {
  const {guideLevel,campaignState} = useGame();
  const key='dd5e-hint-'+topic;
  const [learned,setLearned]=useState(()=>{
    try { return localStorage.getItem(key)==='yes'; } catch { return false; }
  });
  const [open,setOpen]=useState(false);
  if (guideLevel==='advanced') return null;
  const [title,intro,terms] = topics[topic];
  const turn=hero && campaignState.liveTable?.combatants?.find(e=>e.characterId===hero.id && e.active);
  const tip = hero?.hp.current===0 ? 'Estás a 0 PG. Revisa tu estado con el DM antes de actuar.' :
    turn?.actionUsed && remainingAttacks(hero,turn) ? 'Todavía puedes atacar. Puedes cambiar de objetivo o de arma.' :
    turn ? (turn.actionUsed ? 'Ya usaste tu acción. Revisa el movimiento y las acciones adicionales antes de pasar.' :
      'Es tu turno. Elige un objetivo y propón tu acción al DM.') : intro;
  const show = open || (guideLevel==='beginner' && !learned);
  function toggle() {
    if(show && guideLevel==='beginner') {
      setLearned(true);
      try { localStorage.setItem(key,'yes'); } catch { /* Mantener solo durante esta visita. */ }
    }
    setOpen(!show);
  }
  return <aside className="play-guide">
    <button type="button" onClick={toggle} aria-expanded={show}>
      <span aria-hidden="true">?</span> {title} {show && (learned || guideLevel!=='beginner'?' · Cerrar':' · Entendido')}
    </button>
    {show && <div>
      <p>{tip}</p>
      <div className="flex flex-wrap gap-x-sm">{terms.map(term=><RuleHint key={term} term={term}/>)}</div>
    </div>}
  </aside>;
}
