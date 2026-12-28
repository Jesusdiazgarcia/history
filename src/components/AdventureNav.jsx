import { adventureRoutes, playerPrompt } from '../utils/adventureRoutes';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import { useMobileLayout } from '../utils/navigation';
import { isDmArea, resolveDmArea } from '../utils/dmNavigation';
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

function AccountLink({ current, onClick, interactive = true }) {
  const { state, profile } = getSessionIdentity(useGame());
  const { short, detail, icon } = sessionLabels[state];
  const label = profile?.display_name || (state === 'local' ? 'Modo local' : short);
  const content = (
    <>
      <span className="account-symbol">
        {profile ? <UserAvatar profile={profile} size={32} /> : <Icon name={icon} size={21} />}
        {profile && <span className="account-check"><Icon name="check" size={11} /></span>}
      </span>
      <span className="account-full" aria-live="polite" aria-atomic="true">
        <bdi>{label}</bdi>
        <span>{detail}</span>
      </span>
    </>
  );
  const labelText = `${label} · ${detail}`;
  return interactive ? (
    <Link className="adventure-account" data-session={state} to="/cuenta" onClick={onClick}
      aria-current={current ? 'page' : undefined} title={labelText}>
      {content}
    </Link>
  ) : (
    <div className="adventure-account" data-session={state} role="status" aria-label={labelText} title={labelText}>
      {content}
    </div>
  );
}

export default function AdventureNav({ children }) {
  const { activeCampaign, dashboardRole, campaignState, tableSelection, accountPreferences } = useGame();
  const { pathname, hash, key, search, state } = useLocation();
  const mobile = useMobileLayout();
  const touchStart = useRef(null);
  const [openKey, setOpenKey] = useState(null);
  const open = openKey === key;
  const trigger = useRef(null);
  const bar = useRef(null);
  const member = activeCampaign?.role === 'member';
  const dm = dashboardRole === 'dm' && !member;
  const requestedDmArea = new URLSearchParams(search).get('area');
  const dmArea = isDmArea(requestedDmArea)
    ? requestedDmArea
    : resolveDmArea(new URLSearchParams(), activeCampaign?.id, accountPreferences?.last_views?.[activeCampaign?.id]);
  const table = campaignState.liveTable;
  const onTable = pathname === '/mesa';
  const { playing } = tableSelection;
  const prompt = !dm && playerPrompt(campaignState, playing);
  const pending = prompt === 'Responder';
  const save = prompt === 'Salvación';
  const myTurn = save || prompt === 'Tu turno';
  const { links, more } = adventureRoutes({
    mobile, dm, dmArea, member, hero: playing, playing, myTurn, save, pending, onTable, remote: activeCampaign?.isRemote,
  });
  const active = path => {
    if (path === '/cuenta') return pathname.startsWith('/cuenta');
    if (path === '/mesa?preview=dm') return onTable && new URLSearchParams(search).get('preview') === 'dm';
    if (path.startsWith('/dm')) return pathname === '/dm';
    if (path.startsWith('/mesa')) return onTable;
    if (path === '/#personajes' && pathname.startsWith('/hoja/')) return dm || pathname !== links[1][0];
    if (path.endsWith('#equipo')) return path === pathname + hash;
    if (path.endsWith('#salvacion')) return false;
    if (path.startsWith('/hoja/')) return pathname === path && hash !== '#equipo';
    if (path === '/') return pathname === '/' && !['#personajes', '#gestion'].includes(hash);
    return path === pathname + hash || path === pathname;
  };
  const closeMenu = () => {
    setOpenKey(null);
    trigger.current?.focus({ preventScroll: true });
  };
  const link = (item) => {
    const [path, label, icon] = item;
    const central = mobile && item === links[2];
    const target = path === '/mesa?preview=dm'
      ? path
      : path === '/dm' && onTable && new URLSearchParams(search).get('preview') === 'dm' &&
        typeof state?.returnTo === 'string' && /^\/dm(?:\?area=(?:preparar|director|mesa))?$/.test(state.returnTo)
        ? state.returnTo
        : path;
    return (
      <Link key={path} to={target} replace={path.includes('#') ? false : undefined} aria-current={active(path) ? 'page' : undefined}
        state={path === '/mesa?preview=dm' && dm && pathname === '/dm'
          ? { returnTo: '/dm?area=' + dmArea }
          : undefined}
        aria-label={central && dm ? 'Vista de mesa para jugadores' : undefined}
        className={central ? 'table-link' : path === '/mesa#acciones' ? 'turn-link' : ''}
        data-turn={central && (myTurn || pending) ? 'true' : undefined}
        onClick={() => setOpenKey(null)}>
        {central ? <span className="table-die"><Icon name={dm ? "visibility" : "d20"} size={35} /></span> : <Icon name={icon} size={mobile ? 23 : 20} />}
        <span aria-live={central ? 'polite' : undefined}>{label}</span>
      </Link>
    );
  };
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!bar.current?.contains(e.target)) setOpenKey(null); };
    const escape = e => {
      if (e.key === 'Escape' && !bar.current?.querySelector('dialog[open]')) {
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
      <AccountLink current={pathname === '/cuenta'} onClick={() => setOpenKey(null)} interactive={!mobile} />
    </div>
    <div role="status" className="turn-notice">
      {(myTurn || pending) && !onTable && pathname !== '/combate' &&
        <Link to={links[2][0]}><Icon name="bolt" size={17}/>{playing.name} · {pending ? 'El DM espera tu respuesta' : save ? 'Salvación contra muerte' : 'Es tu turno'} · Ronda {table.round} <Icon name="arrow_forward" size={16}/></Link>}
    </div>
  </div>;
}
