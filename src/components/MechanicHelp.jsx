import BeginnerTip from './BeginnerTip';
import { CONTEXTUAL_TIPS } from '../data/contextualTips';

export default function MechanicHelp({ ids = Object.keys(CONTEXTUAL_TIPS), title = 'Minitutoriales' }) {
  const tips = ids.map(id => CONTEXTUAL_TIPS[id]).filter(Boolean);
  if (!tips.length) return null;
  return <BeginnerTip compact title={tips.length === 1 ? tips[0].title : title}>
    {tips.length === 1 ? tips[0].text : tips.map(tip =>
      <details className="guide-entry" key={tip.title}>
        <summary>{tip.title}</summary>
        <p>{tip.text}</p>
      </details>
    )}
  </BeginnerTip>;
}
