import Icon from './Icon';
import { useGame } from '../context/GameContext';
import './TableTools.css';

export default function BeginnerModeToggle({ className = '', showLabel = false }) {
  const { guideLevel, setGuideLevel } = useGame();
  return <label className={`guide-level${showLabel ? ' guide-level--labeled' : ''} ${className}`}>
    <span className="guide-level__label">
      <Icon name="school" size={16} />
      {showLabel && <span className="text-label-sm">Guía</span>}
    </span>
    <select aria-label="Nivel de ayuda" value={guideLevel} onChange={e=>setGuideLevel(e.target.value)}>
      <option value="beginner">Principiante</option>
      <option value="intermediate">Intermedio</option>
      <option value="advanced">Avanzado</option>
    </select>
  </label>;
}
