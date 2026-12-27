import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BeginnerModeToggle from './components/BeginnerModeToggle';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import Atmosphere, { SoundControls } from './components/Atmosphere';
import { GameProvider, useGame } from './context/GameContext';
import Icon from './components/Icon';
import AdventureNav from './components/AdventureNav';
import { useRouteMemory } from './utils/navigation';
import PageSkeleton from './components/PageSkeleton';
import ContextualLearning from './components/ContextualLearning';
import MechanicHelp from './components/MechanicHelp';
import { searchCampaign } from './utils/campaignSearch';

const RosterPage = lazy(() => import('./pages/RosterPage'));
const SyncConflictReview = lazy(() => import('./components/SyncConflictReview'));
const SheetPage = lazy(() => import('./pages/SheetPage'));
const BuilderPage = lazy(() => import('./pages/BuilderPage'));
const GrimorioPage = lazy(() => import('./pages/GrimorioPage'));
const CombatPage = lazy(() => import('./pages/CombatPage'));
const DmPage = lazy(() => import('./pages/DmPage'));
const TablePage = lazy(() => import('./pages/TablePage'));
const PracticePage = lazy(() => import('./pages/PracticePage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));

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
const THEMES = [
  { id: 'obsidiana', label: 'Obsidiana', swatches: ['#090b10', '#11151f', '#e5b567'] },
  { id: 'pergamino', label: 'Pergamino', swatches: ['#f2ecdf', '#fffaf0', '#7b541c'] },
  { id: 'bosque', label: 'Bosque', swatches: ['#0d1712', '#16251b', '#c4a86d'] },
];

const getFixedBarBottom = location => ['/combate','/forja'].includes(location.pathname)
  ? 'bottom-24 lg:bottom-md' : 'bottom-md';

function readCampaignTheme(key) {
  try {
    const saved = localStorage.getItem(key);
    return THEMES.some(({ id }) => id === saved) ? saved : 'obsidiana';
  } catch (error) {
    console.error('No se pudo cargar el tema de campaña.', error);
    return 'obsidiana';
  }
}

function CampaignThemeControls({ themeKey }) {
  const [theme, setTheme] = useState(() => readCampaignTheme(themeKey));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', THEMES.find((option) => option.id === theme)?.swatches[0] || '#090b10');
    try {
      localStorage.setItem(themeKey, theme);
    } catch (error) {
      console.error('No se pudo guardar el tema de campaña.', error);
    }
  }, [theme, themeKey]);

  return (
    <fieldset className="mt-md border-t border-outline/30 pt-sm">
      <legend className="text-label-sm text-text-secondary">Tema de esta campaña</legend>
      <div className="mt-xs grid grid-cols-3 gap-xs">
        {THEMES.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={theme === option.id}
            onClick={() => setTheme(option.id)}
            className={`min-h-16 rounded border px-xs py-xs text-label-sm font-semibold ${
              theme === option.id
                ? 'border-accent-gold text-accent-gold'
                : 'border-subtle text-text-secondary'
            }`}
          >
            <span className="mb-xs flex justify-center gap-0.5" aria-hidden="true">
              {option.swatches.map((color) => (
                <span
                  key={color}
                  className="h-3 w-3 rounded-full border border-black/15"
                  style={{ backgroundColor: color }}
                />
              ))}
            </span>
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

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
  const { activeCampaign } = useGame();
  const isProjector = location.pathname === '/mesa' &&
    new URLSearchParams(location.search).get('projector') === '1';
  const positionClass = isProjector ? 'hidden' : 'relative';
  const [settings, setSettings] = useState(readAccessibilitySettings);
  const [isOpen, setIsOpen] = useState(false);
  const themeKey = `dd5e-theme-v1-${activeCampaign?.id || 'default'}`;
  useEffect(() => {
    document.documentElement.style.fontSize = `${settings.textScale}%`;
    document.documentElement.dataset.highContrast = String(settings.highContrast);
    try {
      localStorage.setItem(ACCESSIBILITY_KEY, JSON.stringify(settings));
    } catch (error) {
      console.error('No se pudieron guardar las preferencias de accesibilidad.', error);
    }
  }, [settings]);

  return (
    <div className={`${positionClass} z-40`}>
      <section
        id="accessibility-settings"
        aria-label="Preferencias de apariencia y accesibilidad"
        className={`${isOpen ? 'absolute right-0 top-full z-50 mt-xs md:static md:mb-xs md:mt-0' : 'hidden'} w-[min(20rem,calc(100vw-2rem))] max-h-[75dvh] overflow-auto rounded-lg border-subtle bg-surface-1 p-md shadow-xl`}
      >
          <div className="flex items-center justify-between gap-sm">
            <h2 className="text-label-lg font-semibold text-text-primary">Preferencias</h2>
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
          <BeginnerModeToggle showLabel className="my-sm"/>
          <div className="flex items-center justify-between gap-sm text-body-sm">
            Consultar minitutoriales <MechanicHelp />
          </div>
          <SoundControls />
          <CampaignThemeControls key={themeKey} themeKey={themeKey} />
      </section>
      <button
        type="button"
        aria-label="Abrir preferencias de apariencia y accesibilidad"
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'accessibility-settings' : undefined}
        onClick={() => setIsOpen((open) => !open)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-xs rounded border border-accent-gold/50 bg-surface-2 px-sm text-accent-gold md:rounded-full md:bg-surface-1 md:px-0 md:shadow-lg"
      >
        <Icon name="accessibility_new" size={20} />
        <span className="text-label-sm md:sr-only">Apariencia</span>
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
  const searchTriggerRef = useRef(null);
  const dialogRef = useRef(null);
  const wasOpenRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const includePrivate = location.pathname === '/dm';
  const results = useMemo(() => searchCampaign(query, {
    characters,
    campaignState,
    privateCampaignState,
    includePrivate,
  }), [campaignState, characters, includePrivate, privateCampaignState, query]);

  const close = useCallback(() => {
    setIsOpen(false);
    setQuery('');
  }, []);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setIsOpen(true);
      }
      if (event.key === 'Escape' && isOpen) close();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [close, isOpen]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    } else if (wasOpenRef.current) {
      searchTriggerRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  const handleDialogKeyDown = (event) => {
    if (event.key !== 'Tab') return;
    const focusable = Array.from(
      dialogRef.current?.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ) || [],
    ).filter((element) => element.getClientRects().length > 0);
    if (!focusable.length) {
      event.preventDefault();
      return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  if (isProjector) return null;

  return (
    <>
      <button
        ref={searchTriggerRef}
        type="button"
        aria-label="Buscar en la campaña"
        aria-keyshortcuts="Control+K Meta+K"
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'global-search-dialog' : undefined}
        onClick={() => setIsOpen(true)}
        className="inline-flex min-h-11 min-w-11 justify-center items-center gap-xs rounded-md px-sm text-label-sm text-text-secondary hover:text-accent-gold"
      >
        <Icon name="search" size={18} />
        <span>Buscar</span>
        <span className="ml-xs hidden rounded border border-outline/40 px-1 text-[0.65rem] font-semibold uppercase tracking-wider text-text-muted md:inline">
          Ctrl K
        </span>
      </button>
      {isOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-start justify-center overflow-y-auto bg-black/70 px-sm py-[10vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <section
            ref={dialogRef}
            id="global-search-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-search-title"
            onKeyDown={handleDialogKeyDown}
            className="w-full max-w-[42rem] rounded-xl border border-outline/50 bg-surface-1 p-sm shadow-2xl sm:p-md"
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
      className="fixed top-lg right-md z-50 flex flex-col gap-sm pointer-events-none max-w-[22rem] w-[calc(100vw-2rem)]"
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
  const location = useLocation();
  const [reviewVersion, setReviewVersion] = useState(null);
  const {
    activeCampaign,
    isCloudSync,
    isOnline,
    syncStatus,
    syncNotice,
    retrySync,
    characters,
    syncReview,
    resolveSyncConflict,
  } = useGame();
  const fixedBarBottom = getFixedBarBottom(location);
  const hasRemoteSync = isCloudSync && activeCampaign?.isRemote;
  const hasSyncError = hasRemoteSync && syncStatus === 'error';
  const hasMergeConflict = hasRemoteSync && syncReview;
  if (isOnline && !hasSyncError && !syncNotice) return null;
  const message = !isOnline
    ? hasRemoteSync
      ? 'Sin conexión. Los cambios se guardan en este dispositivo y quedan pendientes para sincronizar al reconectarte.'
      : 'Sin conexión. Los cambios se guardan en este dispositivo.'
    : hasMergeConflict
      ? `Hay cambios simultáneos en ${syncReview.scope === 'private' ? 'las notas privadas' : 'la campaña'}. Tu copia está guardada aquí.`
    : hasSyncError
      ? syncNotice || 'No se pudo sincronizar. Tus cambios siguen guardados en este dispositivo.'
      : syncNotice;
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ width: 'min(32rem, calc(100vw - 2rem))' }}
      className={`sync-notice fixed ${fixedBarBottom} left-1/2 z-[80] flex -translate-x-1/2 flex-col gap-sm rounded-lg border ${
        hasSyncError ? 'border-semantic-danger/50' : 'border-semantic-warning/50'
      } bg-surface-1 px-md py-sm text-body-sm text-text-primary shadow-xl sm:flex-row sm:items-center sm:justify-between`}
    >
      <div className="flex min-w-0 flex-1 items-start gap-sm">
        <Icon
          name={!isOnline ? 'cloud_off' : hasSyncError ? 'cloud_sync' : 'cloud_upload'}
          size={18}
          className={`mt-0.5 shrink-0 ${hasSyncError ? 'text-semantic-danger' : 'text-semantic-warning'}`}
        />
        <span className="sync-notice__message min-w-0 break-words">{message}</span>
      </div>
      {hasMergeConflict && isOnline ? (
        <>
          <button
            type="button"
            onClick={() => setReviewVersion(syncReview.version)}
            className="min-h-11 shrink-0 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold hover:brightness-110"
          >
            Revisar cambios ({syncReview.differences.length})
          </button>
          {reviewVersion === syncReview.version && (
            <Suspense fallback={<span>Abriendo…</span>}>
              <SyncConflictReview key={syncReview.version} review={syncReview} characters={characters}
                onDismiss={() => setReviewVersion(null)} onApply={resolveSyncConflict} />
            </Suspense>
          )}
        </>
      ) : hasSyncError && isOnline && (
        <button
          type="button"
          onClick={retrySync}
          className="min-h-11 shrink-0 rounded bg-surface-2 px-sm text-label-sm font-semibold text-text-primary hover:bg-surface-hover"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

function AdventureRoutes() {
  const { activeCampaign, accountPreferences, accountPreferencesStatus, updateAccountPreferences, isPermanentAccount, characters, setTableHeroIds, tableHeroId } = useGame();
  const member = activeCampaign?.role === 'member';
  useRouteMemory();
  const location = useLocation();
  const campaignId = activeCampaign?.id;
  const path = location.pathname;
  const hero = characters.find(h=>path==='/hoja/'+h.id);
  useEffect(()=>{
    if (hero && hero.id!==tableHeroId) setTableHeroIds(prev=>({...prev,[campaignId]:hero.id}));
  },[campaignId,hero,setTableHeroIds,tableHeroId]);
  useEffect(()=>{
    const view = hero ? 'sheet' : path==='/mesa' ? 'table' : '';
    if (!view || !isPermanentAccount || !activeCampaign?.isRemote || accountPreferencesStatus!=='ready'
      || accountPreferences?.last_views?.[campaignId]===view) return;
    const timer=setTimeout(()=>updateAccountPreferences({last_views:{...accountPreferences?.last_views,[campaignId]:view}}),400);
    return ()=>clearTimeout(timer);
  },[accountPreferences,accountPreferencesStatus,activeCampaign?.isRemote,campaignId,hero,isPermanentAccount,path,updateAccountPreferences]);
  return (
    <Routes key={location.pathname}>
      <Route path="/" element={<RosterPage />} />
      <Route path="/hoja/:id" element={<SheetPage />} />
      <Route path="/forja" element={<BuilderPage />} />
      <Route path="/grimorio/:id" element={<GrimorioPage />} />
      <Route path="/combate" element={member ? <Navigate replace to="/mesa" /> : <CombatPage />} />
      <Route path="/dm" element={member ? <Navigate replace to="/mesa" /> : <DmPage />} />
      <Route path="/mesa" element={<TablePage />} />
      <Route path="/aprender" element={<PracticePage />} />
      <Route path="/cuenta" element={<AccountPage />} />
      <Route path="/cuenta/crear" element={<AccountPage key="crear" />} />
      <Route path="/cuenta/entrar" element={<AccountPage key="entrar" />} />
      <Route path="/cuenta/google" element={<AccountPage key="google" />} />
      <Route path="/cuenta/recuperar" element={<AccountPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const location = useLocation();
  const isProjector = location.pathname === '/mesa' &&
    new URLSearchParams(location.search).get('projector') === '1';

  return (
    <GameProvider>
      {!isProjector && <Atmosphere />}
      {!isProjector && <ContextualLearning />}
      <div className={`min-h-screen bg-canvas text-text-primary antialiased ${isProjector ? '' : 'travel-shell'}`} data-screen={location.pathname.split('/')[1] || 'inicio'}>
        <ToastViewport />
        <OfflineBanner />
        {!isProjector && (
          <AdventureNav>
            <GlobalSearch />
            <AccessibilityControls key={location.key} />
          </AdventureNav>
        )}
        <Suspense fallback={<PageSkeleton />}>
          <AdventureRoutes />
        </Suspense>
      </div>
    </GameProvider>
  );
}
