import { adventureRoutes } from '../utils/adventureRoutes';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import { readHeroId, useMobileLayout } from '../utils/navigation';
import { getSessionIdentity } from '../utils/userProfile';
import Icon from './Icon';
import UserAvatar from './UserAvatar';
import logo from '../../brand/death-and-plays/arcane-header.png';
import './AdventureNav.css';

const sessionLabels = {
  'signed-in': { short: 'Mi cuenta', detail: 'Sesión iniciada' },
  guest: { short: 'Invitado', detail: 'Entrar o registrarte', icon: 'person_outline' },
  local: { short: 'Local', detail: 'Solo en este dispositivo', icon: 'devices' },
  checking: { short: 'Sesión…', detail: 'Comprobando sesión', icon: 'hourglass_bottom' },
  unknown: { short: 'Sin verificar', detail: 'Revisar sesión', icon: 'warning' },
};

function AccountLink({ current, onClick }) {
  const { state, profile } = getSessionIdentity(useGame());
  const { short, detail, icon } = sessionLabels[state];
  const label = profile?.display_name || (state === 'local' ? 'Modo local' : short);
  return (
    <Link className="adventure-account" data-session={state} to="/cuenta" onClick={onClick}
      aria-current={current ? 'page' : undefined} title={`${label} · ${detail}`}>
      <span className="account-symbol">
        {profile ? <UserAvatar profile={profile} size={32} /> : <Icon name={icon} size={21} />}
        {profile && <span className="account-check"><Icon name="check" size={11} /></span>}
      </span>
      <span className="account-full" aria-live="polite" aria-atomic="true">
        <bdi>{label}</bdi>
        <span>{detail}</span>
      </span>
    </Link>
  );
}

export default function AdventureNav({ children }) {
  const { activeCampaign, characters, dashboardRole, campaignState, tableHeroId } = useGame();
  const { pathname, hash, key } = useLocation();
  const mobile = useMobileLayout();
  const touchStart = useRef(null);
  const [openKey, setOpenKey] = useState(null);
  const open = openKey === key;
  const trigger = useRef(null);
  const bar = useRef(null);
  const campaign = activeCampaign?.id || 'baldur';
  const member = activeCampaign?.role === 'member';
  const dm = dashboardRole === 'dm' && !member;
  const table = campaignState.liveTable;
  const onTable = pathname === '/mesa';
  const routeHero = pathname.match(/^\/(?:hoja|grimorio)\/([^/]+)/)?.[1];
  const tableId = tableHeroId || readHeroId(campaign, true);
  const present = characters.filter(c => campaignState.playerInfo?.attendance?.[c.id] !== false);
  const playing = present.find(c => c.id === tableId) || present[0];
  const preferred = routeHero || (onTable ? playing?.id : tableHeroId || readHeroId(campaign));
  const hero = characters.find(c => c.id === preferred) || playing || characters[0];
  const myTurn = !dm && table?.activeCharacterId && table.activeCharacterId === playing?.id;
  const save = myTurn && playing.hp?.current === 0 && !playing.dead && !playing.deathSaves?.stable;
  const { links, more } = adventureRoutes({
    mobile, dm, hero, playing, myTurn, save, onTable, remote: activeCampaign?.isRemote,
  });
  const active = path => {
    if (path === '/cuenta') return pathname.startsWith('/cuenta');
    if (path.endsWith('#equipo')) return path === pathname + hash;
    if (path.startsWith('/mesa')) return onTable;
    if (path.endsWith('#salvacion')) return false;
    if (path === '/#personajes' && pathname.startsWith('/hoja/')) {
      return !mobile && !dm && links[3][0] !== pathname;
    }
    return path === (pathname === '/' ? pathname + hash : pathname);
  };
  const closeMenu = () => {
    setOpenKey(null);
    trigger.current?.focus({ preventScroll: true });
  };
  const link = (item) => {
    const [path, label, icon] = item;
    const central = mobile && item === links[2];
    return (
      <Link key={path} to={path} aria-current={active(path) ? 'page' : undefined}
        className={central ? 'table-link' : path === '/mesa#acciones' ? 'turn-link' : ''}
        data-turn={central && myTurn ? 'true' : undefined}
        onClick={() => setOpenKey(null)}>
        {central ? <span className="table-die"><Icon name="d20" size={35} /></span> : <Icon name={icon} size={mobile ? 23 : 20} />}
        <span aria-live={central ? 'polite' : undefined}>{label}</span>
      </Link>
    );
  };
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!bar.current?.contains(e.target)) setOpenKey(null); };
    const escape = e => {
      if (e.key === 'Escape' && !bar.current?.querySelector('[role="dialog"]')) {
        closeMenu();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  return <div className="adventure-bar" ref={bar}>
    <div className="adventure-inner">
      <Link to="/" className="adventure-logo" aria-label="Death & Plays · Inicio">
        <img src={logo} width="648" height="216" alt="Death & Plays"/>
      </Link>
      {mobile && open && <div className="adventure-scrim" aria-hidden="true" onPointerDown={closeMenu} />}
      <nav aria-label="Navegación principal" className="adventure-links">
        {links.map(link)}
        <button type="button" ref={trigger} aria-controls="extra-routes" aria-expanded={open}
          className={!links.some(([p]) => active(p)) && more.some(([p]) => active(p)) ? 'current-extra' : ''}
          onClick={() => setOpenKey(open ? null : key)}>
          <Icon name={open ? 'close' : 'more_horiz'} size={21}/><span>Más</span>
        </button>
      </nav>
      <div className="adventure-extra" data-open={open}>
        <nav id="extra-routes" aria-label="Más destinos" hidden={!open}>
          {mobile && <div className="extra-heading"
            onTouchStart={event => { touchStart.current = event.touches[0].clientY; }}
            onTouchEnd={event => {
              if (touchStart.current !== null && event.changedTouches[0].clientY - touchStart.current > 45) closeMenu();
              touchStart.current = null;
            }}>
            <span>Más opciones</span>
            <button type="button" aria-label="Cerrar opciones" onClick={closeMenu}><Icon name="close" size={22} /></button>
          </div>}
          <strong>{activeCampaign?.name || 'Campaña'}</strong>
          {more.map(link)}
        </nav>
        <div className="adventure-tools">{children}</div>
      </div>
      <AccountLink current={pathname === '/cuenta'} onClick={() => setOpenKey(null)} />
    </div>
    <div role="status" className="turn-notice">
      {myTurn && !onTable && pathname !== '/combate' &&
        <Link to="/mesa#acciones"><Icon name="bolt" size={17}/>{playing.name} · {save ? 'Salvación contra muerte' : 'Es tu turno'} · Ronda {table.round} <Icon name="arrow_forward" size={16}/></Link>}
    </div>
  </div>;
}
