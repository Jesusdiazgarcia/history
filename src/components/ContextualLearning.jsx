import { useEffect, useState } from 'react';
import { useGame } from '../context/GameContext';
import { CONTEXTUAL_TIPS } from '../data/contextualTips';
import { markMechanicLearned, queueTip, readLearnedMechanics } from '../utils/contextualLearning';
import Icon from './Icon';
import './ContextualLearning.css';

export default function ContextualLearning() {
  const { guideLevel, activeCampaign } = useGame();
  const campaignId = activeCampaign?.id || 'baldur';
  return guideLevel === 'advanced' ? null : <TipQueue key={campaignId} campaignId={campaignId} />;
}

function TipQueue({ campaignId }) {
  const [queue, setQueue] = useState([]);
  const [learned, setLearned] = useState(() => readLearnedMechanics(campaignId));
  const tip = CONTEXTUAL_TIPS[queue[0]];

  useEffect(() => {
    const receive = (event) => {
      const id = event.detail;
      const known = readLearnedMechanics(campaignId);
      setQueue(current => queueTip(current, known, id));
    };
    window.addEventListener('game-mechanic', receive);
    return () => window.removeEventListener('game-mechanic', receive);
  }, [campaignId]);

  if (!tip) return null;

  const dismiss = () => {
    const known = markMechanicLearned(campaignId, queue[0]);
    setLearned(known);
    setQueue(current => current.filter(id => !known.includes(id)));
  };

  return (
    <aside className="contextual-learning" role="status" aria-label="Aprendizaje contextual">
      <div className="contextual-learning__head">
        <span className="contextual-learning__icon">
          <Icon name={tip.icon || 'school'} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">
            Primera vez · {learned.length} conceptos aprendidos
          </p>
          <h2 className="text-body-md font-semibold text-text-primary">{tip.title}</h2>
        </div>
        <button type="button" onClick={dismiss} aria-label="Cerrar explicación" className="min-h-9 min-w-9 text-text-secondary">
          <Icon name="close" size={17} />
        </button>
      </div>
      <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">{tip.text}</p>
      <button
        type="button"
        onClick={dismiss}
        className="mt-sm min-h-11 w-full rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
      >
        {queue.length > 1 ? 'Entendido · Siguiente' : 'Entendido'}
      </button>
    </aside>
  );
}
