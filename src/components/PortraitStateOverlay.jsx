import Icon from './Icon';
import { resolvePortraitStates } from '../utils/portraitStates';
import './PortraitStates.css';

export default function PortraitStateOverlay({ hero, entry, states, concealed = false }) {
  if (concealed) return null;
  const active = Array.isArray(states) ? states : resolvePortraitStates(hero, entry);
  if (!active.length) return null;
  return (
    <span className="portrait-state-layer" aria-hidden="true">
      {active.map((state) => (
        <span key={state.id} className={`portrait-state-fx portrait-state-fx--${state.id}`} />
      ))}
      <span className="portrait-state-badges">
        {active.map((state) => (
          <span
            key={state.id}
            className="portrait-state-badge"
            style={{ color: state.tone }}
            title={state.label}
          >
            <Icon name={state.icon} size={11} />
          </span>
        ))}
      </span>
    </span>
  );
}
