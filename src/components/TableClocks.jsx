import { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { clockLabel } from '../utils/tableClock';
import { playSound } from '../utils/gameSound';
import { useTableClock } from './useTableClock';
import Icon from './Icon';

function remembered(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}

function Countdown({ timer, label, campaign }) {
  const seconds = useTableClock(timer);
  const key = 'dd5e-timer-' + campaign + '-' + label;
  const [dismissed, dismiss] = useState(() => remembered(key) === timer.id);
  const ended = !!timer.endsAt && !seconds;
  useEffect(() => {
    if (!ended || dismissed || remembered(key+'-heard') === timer.id) return;
    try {
      sessionStorage.setItem(key+'-heard',timer.id);
      const prefs = JSON.parse(localStorage.getItem('dd5e-table-alerts-'+campaign) || '{}');
      if (prefs.turnAlerts !== false) playSound('turn');
      if (prefs.haptics) navigator.vibrate?.(35);
    } catch { /* El aviso visual sigue disponible. */ }
  },[campaign,dismissed,ended,key,timer.id]);
  if (dismissed) return null;
  return <div className="pointer-events-auto flex items-center gap-xs rounded-lg border border-accent-gold/50 bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold shadow-lg">
    <Icon name="timer" size={18}/>
    {ended ? <><span role="alert">Tiempo de {label} agotado</span>
      <button type="button" className="min-h-11 min-w-11" aria-label={'Descartar aviso de '+label} onClick={() => {
        dismiss(true);
        try { sessionStorage.setItem(key,timer.id); } catch { /* Sólo esta vista. */ }
      }}><Icon name="close" size={18}/></button></> :
      <span role="timer" aria-live="off" className="py-xs tabular-data">{label === 'turno' ? 'Turno' : 'Escena'} · {clockLabel(seconds)}{!timer.endsAt && ' · Pausa'}</span>}
  </div>;
}

export default function TableClocks() {
  const {activeCampaign,campaignState,isCampaignLoading} = useGame();
  const {playerInfo,liveTable,combatSession} = campaignState;
  const turn = combatSession && liveTable?.timer;
  const scene = playerInfo?.sceneTimer;
  const current = scene?.scene === (playerInfo?.playerBoard?.sceneId || '') && scene;
  if (isCampaignLoading || (!turn && !current)) return null;
  return <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 flex flex-wrap justify-center gap-xs px-sm sm:bottom-6">
    {[[turn,'turno'],[current,'escena']].map(([timer,label]) => timer?.id &&
      <Countdown key={activeCampaign.id+label+timer.id} timer={timer} campaign={activeCampaign.id} label={label}/>)}
  </div>;
}
