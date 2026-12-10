import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GameProvider, useGame } from './context/GameContext';
import Icon from './components/Icon';
import RosterPage from './pages/RosterPage';
import SheetPage from './pages/SheetPage';
import BuilderPage from './pages/BuilderPage';
import GrimorioPage from './pages/GrimorioPage';
import CombatPage from './pages/CombatPage';
import DmPage from './pages/DmPage';
import TablePage from './pages/TablePage';
import PracticePage from './pages/PracticePage';
import { searchCampaign } from './utils/campaignSearch';

const TOAST_BORDER = {
  gold: 'border-accent-gold',
  heal: 'border-semantic-hp',
  danger: 'border-semantic-danger',
  magic: 'border-semantic-magic',
};

const TOAST_ICON = {
  gold: 'casino',
  heal: 'favorite',
  danger: 'swords',
  magic: 'auto_awesome',
};

const TOAST_ICON_COLOR = {
  gold: 'text-accent-gold',
  heal: 'text-semantic-hp',
  danger: 'text-semantic-danger',
  magic: 'text-semantic-magic',
};

const ACCESSIBILITY_KEY = 'dd5e-accessibility-v1';
const DEFAULT_ACCESSIBILITY = { textScale: 100, highContrast: false };

function readAccessibilitySettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCESSIBILITY_KEY) || 'null');
    const textScale = [100, 110, 120].includes(saved?.textScale) ? saved.textScale : 100;
    return { textScale, highContrast: Boolean(saved?.highContrast) };
  } catch (error) {
    console.error('No se pudieron cargar las preferencias de accesibilidad.', error);
    return DEFAULT_ACCESSIBILITY;
  }
}

function AccessibilityControls() {
  const location = useLocation();
  const isProjector = location.pathname === '/mesa' &&
    new URLSearchParams(location.search).get('projector') === '1';
  const [settings, setSettings] = useState(readAccessibilitySettings);
  const [isOpen, setIsOpen] = useState(false);
  const playerNavVisible = location.pathname === '/mesa'
    ? new URLSearchParams(location.search).get('projector') !== '1' &&
      new URLSearchParams(location.search).get('preview') !== 'dm'
    : /^\/(hoja|grimorio)\/[^/]+/.test(location.pathname) || location.pathname === '/combate';

  useEffect(() => {
    document.documentElement.style.fontSize = `${settings.textScale}%`;
    document.documentElement.dataset.highContrast = String(settings.highContrast);
    try {
      localStorage.setItem(ACCESSIBILITY_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('No se pudieron guardar las preferencias de accesibilidad.', error);
    }
  }, [settings]);

  if (isProjector) return null;

  return (
    <div className={`fixed ${playerNavVisible ? 'bottom-[5.5rem]' : 'bottom-md'} right-md z-40`}>
      {isOpen && (
        <section
          id="accessibility-settings"
          aria-label="Preferencias de accesibilidad"
          className="mb-xs w-[min(20rem,calc(100vw-2rem))] rounded-lg border-subtle bg-surface-1 p-md shadow-xl"
        >
          <div className="flex items-center justify-between gap-sm">
            <h2 className="text-label-lg font-semibold text-text-primary">Accesibilidad</h2>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Cerrar preferencias de accesibilidad"
              className="min-h-11 min-w-11 rounded bg-surface-2 text-text-secondary"
            >
              ×
            </button>
          </div>
          <fieldset className="mt-sm">
            <legend className="text-label-sm text-text-secondary">Tamaño del texto</legend>
            <div className="mt-xs grid grid-cols-3 gap-xs">
              {[100, 110, 120].map((textScale) => (
                <button
                  key={textScale}
                  type="button"
                  aria-pressed={settings.textScale === textScale}
                  onClick={() => setSettings((current) => ({ ...current, textScale }))}
                  className={`min-h-11 rounded text-label-sm font-semibold ${
                    settings.textScale === textScale ? 'bg-accent-gold text-on-accent-gold' : 'bg-surface-2 text-text-primary'
                  }`}
                >
                  {textScale}%
                </button>
              ))}
            </div>
          </fieldset>
          <label className="mt-sm flex min-h-11 items-center gap-sm text-body-sm text-text-primary">
            <input
              type="checkbox"
              checked={settings.highContrast}
              onChange={(event) => setSettings((current) => ({ ...current, highContrast: event.target.checked }))}
            />
            Más contraste
          </label>
        </section>
      )}
      <button
        type="button"
        aria-label="Abrir preferencias de accesibilidad"
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'accessibility-settings' : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className="ml-auto flex min-h-11 min-w-11 items-center justify-center rounded-full border border-accent-gold/50 bg-surface-1 text-accent-gold shadow-lg"
      >
        <Icon name="accessibility_new" size={20} />
      </button>
    </div>
  );
}

function GlobalSearch() {
  const { characters, campaignState, privateCampaignState } = useGame();
  const location = useLocation();
  const isProjector = location.pathname === '/mesa' &&
    new URLSearchParams(location.search).get('projector') === '1';
  const navigate = useNavigate();
  const inputRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const playerNavVisible = location.pathname === '/mesa'
    ? new URLSearchParams(location.search).get('projector') !== '1' &&
      new URLSearchParams(location.search).get('preview') !== 'dm'
    : /^\/(hoja|grimorio)\/[^/]+/.test(location.pathname) || location.pathname === '/combate';
  const includePrivate = location.pathname === '/dm';
  const results = useMemo(() => searchCampaign(query, {
    characters,
    campaignState,
    privateCampaignState,
    includePrivate,
  }), [campaignState, characters, includePrivate, privateCampaignState, query]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen(true);
      }
      if (event.key === 'Escape') {
        setIsOpen(false);
        setQuery('');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    if (isOpen) inputRef.current?.focus();
  }, [isOpen]);

  const close = () => {
    setIsOpen(false);
    setQuery('');
  };

  if (isProjector) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Buscar en la campaña"
        aria-keyshortcuts="Control+K Meta+K"
        onClick={() => setIsOpen(true)}
        className={`fixed ${playerNavVisible ? 'bottom-[5.5rem]' : 'bottom-md'} left-md z-40 flex min-h-11 items-center gap-xs rounded-full border border-outline/50 bg-surface-1 px-md text-label-sm text-text-primary shadow-lg hover:border-accent-gold/50`}
      >
        <Icon name="search" size={18} />
        <span className="hidden sm:inline">Buscar</span>
      </button>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 px-sm py-[10vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-search-title"
            className="w-full max-w-2xl rounded-xl border border-outline/50 bg-surface-1 p-sm shadow-2xl sm:p-md"
          >
            <div className="flex items-center justify-between gap-sm">
              <h2 id="global-search-title" className="epic-heading text-title-md text-accent-gold">
                Buscar en la campaña
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label="Cerrar búsqueda"
                className="min-h-11 min-w-11 rounded bg-surface-2 text-text-secondary"
              >
                ×
              </button>
            </div>
            <label className="mt-sm flex flex-col gap-xs text-label-sm text-text-secondary">
              Nombre, objeto, misión, pista o sesión
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Escribe para buscar…"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-md text-text-primary"
              />
            </label>
            <div className="mt-xs max-h-[60vh] overflow-y-auto">
              {query.trim() && results.length > 0 && (
                <ul className="flex flex-col gap-xs">
                  {results.map((result) => (
                    <li key={result.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(result.href);
                          close();
                        }}
                        className="min-h-11 w-full rounded bg-surface-2 px-sm py-xs text-left hover:bg-surface-hover"
                      >
                        <span className="flex flex-wrap items-center justify-between gap-xs">
                          <span className="text-body-sm font-semibold text-text-primary">{result.title}</span>
                          <span className="text-label-sm text-accent-gold">{result.category}</span>
                        </span>
                        <span className="mt-xs block text-label-sm text-text-secondary">{result.detail}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {query.trim() && results.length === 0 && (
                <p className="py-md text-center text-body-sm text-text-secondary">No hay resultados para «{query}».</p>
              )}
              {!query.trim() && (
                <p className="py-md text-center text-body-sm text-text-secondary">
                  Busca personajes, misiones, PNJ y registros de campaña. Atajo: Ctrl+K.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function ToastViewport() {
  const { toasts, dismissToast } = useGame();
  return (
    <div
      aria-live="polite"
      className="fixed top-lg right-lg z-50 flex flex-col gap-sm pointer-events-none max-w-[22rem] w-full"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`glass-panel border ${TOAST_BORDER[t.tone] || TOAST_BORDER.gold} rounded-lg px-md py-sm text-body-sm text-text-primary shadow-xl pointer-events-auto flex items-center justify-between gap-sm animate-[toastIn_0.22s_cubic-bezier(0.2,0,0,1)]`}
        >
          <div className="flex items-center gap-sm min-w-0">
            <Icon
              name={TOAST_ICON[t.tone] || TOAST_ICON.gold}
              size={16}
              className={`${TOAST_ICON_COLOR[t.tone] || TOAST_ICON_COLOR.gold} shrink-0`}
            />
            <span className="truncate">{t.message}</span>
          </div>
          {t.action?.length > 0 && (
            <div className="flex shrink-0 flex-wrap justify-end gap-xs">
              {t.action.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => {
                    action.onClick();
                    dismissToast(t.id);
                  }}
                  className="min-h-11 px-sm py-0.5 rounded bg-accent-gold/20 border border-accent-gold/50 text-accent-gold text-label-sm font-semibold hover:bg-accent-gold/30"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const updateNetworkState = () => setIsOnline(navigator.onLine);
    window.addEventListener('online', updateNetworkState);
    window.addEventListener('offline', updateNetworkState);
    return () => {
      window.removeEventListener('online', updateNetworkState);
      window.removeEventListener('offline', updateNetworkState);
    };
  }, []);

  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-md left-1/2 z-[80] flex w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 items-center gap-sm rounded-lg border border-semantic-warning/50 bg-surface-1 px-md py-sm text-body-sm text-text-primary shadow-xl"
    >
      <Icon name="cloud_off" size={18} className="shrink-0 text-semantic-warning" />
      Sin conexión. Los cambios se guardan en este dispositivo y se sincronizarán al volver a conectarte.
    </div>
  );
}

export default function App() {
  return (
    <GameProvider>
      <div className="min-h-screen bg-canvas text-text-primary antialiased">
        <ToastViewport />
        <OfflineBanner />
        <GlobalSearch />
        <AccessibilityControls />
        <Routes>
          <Route path="/" element={<RosterPage />} />
          <Route path="/hoja/:id" element={<SheetPage />} />
          <Route path="/forja" element={<BuilderPage />} />
          <Route path="/grimorio/:id" element={<GrimorioPage />} />
          <Route path="/combate" element={<CombatPage />} />
          <Route path="/dm" element={<DmPage />} />
          <Route path="/mesa" element={<TablePage />} />
          <Route path="/aprender" element={<PracticePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </GameProvider>
  );
}
