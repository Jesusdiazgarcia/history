import { Navigate, Route, Routes } from 'react-router-dom';
import { useEffect, useState } from 'react';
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
