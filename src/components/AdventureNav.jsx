import { hasGrimoire } from '../utils/spellcasting';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useGame } from '../context/GameContext';
import { readHeroId } from '../utils/navigation';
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
      <span aria-live="polite" aria-atomic="true">
        <span className="account-short" aria-hidden={label === short}>{short}</span>
        <span className="account-full">
          <bdi>{label}</bdi>
          <span>{detail}</span>
        </span>
      </span>
    </Link>
  );
}

export default function AdventureNav({ children }) {
  const { activeCampaign, characters, dashboardRole, campaignState, tableHeroId } = useGame();
  const { pathname, hash, key } = useLocation();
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
  const main = [
    ['/', 'Inicio', 'home'],
    ['/#personajes', 'Personajes', 'groups'],
    [myTurn && !onTable ? '/mesa#acciones' : '/mesa', myTurn && !onTable ? (save ? 'Salvación' : 'Tu turno') : 'Mesa', myTurn ? 'bolt' : 'casino'],
    !hero ? ['/forja', 'Crear', 'person_add']
      : hasGrimoire(hero) ? ['/grimorio/' + hero.id, 'Grimorio', 'auto_stories']
        : ['/hoja/' + hero.id, 'Ficha', 'person'],
  ];
  const tools = [['/dm', 'Campaña', 'shield_person'], ['/combate', 'Combate', 'swords']];
  const links = dm ? [main[0], tools[0], main[2], tools[1]] : main;
  const more = [
    ...(hero ? [['/hoja/' + hero.id, 'Ficha de ' + hero.name, 'person']] : []),
    ...(dm ? [main[1], ...(hero ? [main[3]] : [])] : []),
    ...(hero || dm ? [['/forja', 'Crear personaje', 'person_add']] : []),
    ['/#gestion', 'Gestión de campaña', 'inventory_2'],
    ['/aprender', 'Aprender a jugar', 'school'],
  ].filter(([path], i, all) => all.findIndex(([other]) => other === path) === i);
  const active = path => path === (pathname === '/' ? pathname + hash : pathname) ||
    (path === '/#personajes' && pathname.startsWith('/hoja/') && !dm && main[3][0] !== pathname);
  const link = ([path, label, icon]) => (
    <Link key={path} to={path} aria-current={active(path) ? 'page' : undefined}
      className={path === '/mesa#acciones' ? 'turn-link' : ''}
      onClick={() => setOpenKey(null)}>
      <Icon name={icon} size={20} /><span>{label}</span>
    </Link>
  );
  useEffect(() => {
    if (!open) return;
    const outside = e => { if (!bar.current?.contains(e.target)) setOpenKey(null); };
    const escape = e => {
      if (e.key === 'Escape' && !bar.current?.querySelector('[role="dialog"]')) {
        setOpenKey(null);
        trigger.current?.focus();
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
