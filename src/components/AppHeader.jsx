import { Link } from 'react-router-dom';
import logoHorizontal from '../../brand/death-and-plays/arcane-header.png';

export function BrandMark({ subtitle = 'D&D 5e · Campañas y personajes' }) {
  return (
    <div className="flex min-w-0 flex-col gap-xs">
      <Link to="/" className="flex items-center" aria-label="Death y Plays — inicio">
        <img src={logoHorizontal} alt="Death & Plays" width="648" height="216"
          className="h-auto w-[180px] max-w-full sm:w-[216px]" />
      </Link>
      {subtitle && <p className="text-label-sm text-text-secondary">{subtitle}</p>}
    </div>
  );
}

export default function AppHeader({ children }) {
  return (
    <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
      <div className="max-w-[1440px] mx-auto flex flex-col gap-sm px-md py-md lg:flex-row lg:items-center lg:justify-between lg:px-lg">
        {children}
      </div>
    </header>
  );
}
