import { useNavigate } from 'react-router-dom';
import Icon from './Icon';

const LINKS = [
  ['table', 'Mesa', 'groups'],
  ['sheet', 'Ficha', 'person'],
  ['spells', 'Grimorio', 'auto_stories'],
  ['combat', 'Combate', 'swords'],
];

export default function PlayerMobileNav({ characterId, activePage }) {
  const navigate = useNavigate();

  return (
    <nav
      aria-label="Navegación de jugador"
      className="player-mobile-nav fixed inset-x-0 bottom-0 z-30 grid w-full max-w-full grid-cols-4 gap-xs border-t border-outline/40 px-xs md:hidden"
    >
      {LINKS.map(([id, label, icon]) => (
        <button
          key={id}
          type="button"
          aria-current={activePage === id ? 'page' : undefined}
          aria-label={`${label}${activePage === id ? ', página actual' : ''}`}
          onClick={() => {
            if (id === 'table') navigate('/mesa');
            else if (id === 'combat') navigate('/combate');
            else if (characterId) navigate(id === 'sheet' ? `/hoja/${characterId}` : `/grimorio/${characterId}`);
          }}
          disabled={id !== 'table' && id !== 'combat' && !characterId}
          className={`touch-manipulation flex min-h-14 min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded px-1 text-label-sm transition-colors ${
            activePage === id
              ? 'bg-accent-gold/10 text-accent-gold'
              : 'text-text-secondary hover:bg-surface-2'
          } disabled:opacity-40`}
        >
          <Icon name={icon} size={18} />
          <span className="max-w-full truncate">{label}</span>
        </button>
      ))}
    </nav>
  );
}
