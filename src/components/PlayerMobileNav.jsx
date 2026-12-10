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
      className="player-mobile-nav fixed inset-x-0 bottom-0 z-30 border-t border-outline/40 bg-surface-1/95 backdrop-blur md:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4 gap-xs px-xs pt-xs">
        {LINKS.map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            aria-current={activePage === id ? 'page' : undefined}
            onClick={() => {
              if (id === 'table') navigate('/mesa');
              else if (id === 'combat') navigate('/combate');
              else if (characterId) navigate(id === 'sheet' ? `/hoja/${characterId}` : `/grimorio/${characterId}`);
            }}
            disabled={id !== 'table' && id !== 'combat' && !characterId}
            className={`flex min-h-11 flex-col items-center justify-center gap-0.5 rounded px-1 text-label-sm ${
              activePage === id ? 'text-accent-gold' : 'text-text-secondary'
            } disabled:opacity-40`}
          >
            <Icon name={icon} size={18} />
            <span>{label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
