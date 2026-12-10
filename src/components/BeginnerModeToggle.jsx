import Icon from './Icon';
import { useGame } from '../context/GameContext';

export default function BeginnerModeToggle({ className = '', showLabel = false }) {
  const { beginnerMode, setBeginnerMode } = useGame();

  return (
    <button
      type="button"
      aria-pressed={beginnerMode}
      aria-label={`Modo guiado ${beginnerMode ? 'activado' : 'desactivado'}`}
      onClick={() => setBeginnerMode((enabled) => !enabled)}
      className={`inline-flex min-h-11 items-center justify-center gap-xs rounded border px-sm ${
        showLabel ? 'text-body-sm' : 'text-label-sm'
      } font-semibold transition-colors ${
        beginnerMode
          ? 'border-accent-gold/50 bg-accent-gold/10 text-accent-gold'
          : 'border-subtle bg-surface-2 text-text-secondary'
      } ${className}`}
    >
      <Icon name="school" size={16} />
      <span className={showLabel ? '' : 'hidden sm:inline'}>
        {beginnerMode ? 'Guía activada' : 'Modo guiado'}
      </span>
    </button>
  );
}
