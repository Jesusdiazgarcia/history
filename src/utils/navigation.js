import { useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useGame } from '../context/GameContext';

const mobileQuery = window.matchMedia('(max-width: 959px)');
function subscribeMobile(notify) {
  mobileQuery.addEventListener('change', notify);
  return () => mobileQuery.removeEventListener('change', notify);
}

export function useMobileLayout() {
  return useSyncExternalStore(subscribeMobile, () => mobileQuery.matches);
}

const visits = new Map();
let previous;

// Solo se recuerda el recorrido de esta pestaña. Un enlace externo vuelve al inicio.
export function useRouteMemory() {
  const location = useLocation();
  const navigationType = useNavigationType();
  const { activeCampaign, isCampaignLoading, tableSelection } = useGame();
  const campaign = activeCampaign?.id;
  const waiting = isCampaignLoading || (location.hash === '#acciones' && tableSelection.status === 'loading');
  useLayoutEffect(() => {
    const { key, hash } = location;
    const saved = visits.get(key);
    if (waiting && hash && !saved) return;
    const visit = saved && saved.campaign === campaign ? saved : {
      campaign, key, y: 0,
      from: previous && previous.campaign === campaign && previous.key !== key
        ? (navigationType === 'PUSH' ? previous.key : navigationType === 'REPLACE' ? previous.from : undefined)
        : undefined,
    };
    visits.set(key, visit);
    previous = visit;
    if (visits.size > 80) visits.delete(visits.keys().next().value);
    const old = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const remember = () => { visit.y = window.scrollY; };
    const restore = () => {
      const anchor = hash && (!saved || navigationType !== 'POP') && document.getElementById(hash.slice(1));
      if (anchor) {
        if (anchor.tagName === 'DETAILS') anchor.setAttribute('open', '');
        if (anchor.hasAttribute('tabindex')) anchor.focus({ preventScroll: true });
        anchor.scrollIntoView({block:'start',behavior:'instant'});
        const header = anchor.closest('.travel-shell > div')?.querySelector('header.sticky');
        if (header && ['#progreso', '#equipo', '#salvacion', '#acciones'].includes(hash)) {
          const overlap = header.getBoundingClientRect().bottom + 12 - anchor.getBoundingClientRect().top;
          if (overlap > 0) window.scrollBy({ top: -overlap, behavior: 'instant' });
        }
      } else window.scrollTo({top:visit.y,behavior:'instant'});
      remember();
    };
    restore();
    window.addEventListener('scroll', remember, {passive:true});
    return () => {
      window.removeEventListener('scroll', remember);
      history.scrollRestoration = old;
    };
  }, [location, navigationType, campaign, waiting]);
}

export function useReturn(fallback = '/') {
  const { key } = useLocation();
  const navigate = useNavigate();
  return () => {
    const visit = visits.get(key);
    if (visit?.from && visits.has(visit.from) && visits.get(visit.from).campaign === visit.campaign) navigate(-1);
    else navigate(fallback);
  };
}

export function useVisitState(name, initial, resetOnVisit = false) {
  const { key } = useLocation();
  const { activeCampaign } = useGame();
  const campaign = activeCampaign?.id;
  const resolve = () => {
    const visit = visits.get(key);
    if (visit?.campaign === campaign && visit && Object.hasOwn(visit, name)) return visit[name];
    return typeof initial === 'function' ? initial() : initial;
  };
  const [value, setValue] = useState(resolve);
  // Un cambio de ancla mantiene montada la página. Activar la sección antes de desplazarla.
  const [origin, setOrigin] = useState({ key, campaign });
  if (resetOnVisit && (origin.key !== key || origin.campaign !== campaign)) {
    setOrigin({ key, campaign });
    setValue(resolve);
  }
  useLayoutEffect(() => {
    // Las páginas se montan antes de que se registre la visita en el contenedor.
    return () => {
      const visit = visits.get(key);
      if (visit) visit[name] = value;
    };
  }, [key, name, value]);
  return [value, setValue];
}

export function readRecentHeroId(campaignId) {
  try {
    return JSON.parse(localStorage.getItem('dd5e-recent-characters-v1') || '{}')?.[campaignId];
  } catch { return null; }
}
