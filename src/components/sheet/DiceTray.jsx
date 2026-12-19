import { useEffect } from 'react';
import Icon from '../Icon';

const DIE_ICON = {
  4: 'change_history',
  6: 'square',
  8: 'diamond',
  10: 'diamond',
  12: 'pentagon',
  20: 'hexagon',
};

function LogEntry({ entry }) {
  if (entry.kind === 'crit') {
    return (
      <div className="log-enter flex items-center justify-between px-sm py-xs rounded bg-surface-2/90 border border-semantic-hp/50">
        <span className="text-text-primary truncate">{entry.label}</span>
        <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-semantic-hp text-on-semantic-hp text-label-sm font-bold tabular-data shrink-0">
          Crítico · {entry.total}
        </span>
      </div>
    );
  }
  if (entry.kind === 'fumble') {
    return (
      <div className="log-enter flex items-center justify-between px-sm py-xs rounded bg-surface-2/90 border border-semantic-danger/50">
        <span className="text-text-primary truncate">{entry.label}</span>
        <span className="inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-semantic-danger text-on-semantic-danger text-label-sm font-bold tabular-data shrink-0">
          PIFIA 1 ({entry.total})
        </span>
      </div>
    );
  }
  return (
    <div className="log-enter grid grid-cols-[minmax(0,1fr)_auto] gap-x-sm px-sm py-xs rounded bg-surface-2/80 border-subtle">
      <span className="text-text-primary truncate" title={entry.label}>{entry.label}</span>
      <span className="text-accent-gold font-bold tabular-data">{entry.total}</span>
      {entry.detail && <span className="col-span-2 text-text-secondary text-label-sm [overflow-wrap:anywhere]">{entry.detail}</span>}
    </div>
  );
}

export default function DiceTray({
  trayOpen,
  setTrayOpen,
  rollMode,
  setRollMode,
  rollDie,
  formulaInput,
  setFormulaInput,
  rollCustomFormula,
  log,
  clearLog,
  readingMode = false,
}) {
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 959px)');
    const collapse = () => { if (narrow.matches) setTrayOpen(false); };
    narrow.addEventListener('change', collapse);
    return () => narrow.removeEventListener('change', collapse);
  }, [setTrayOpen]);

  return (
    <aside
      aria-label="Bandeja de Dados Flotante"
      className={`dice-tray fixed z-40 glass-panel border-ornate rounded-lg shadow-2xl overflow-hidden ${
        readingMode
          ? 'bottom-[9.5rem] left-sm right-sm w-auto max-w-none md:bottom-lg md:left-auto md:right-lg md:w-[330px] md:max-w-[calc(100vw-24px)]'
          : 'bottom-lg right-lg w-[330px] max-w-[calc(100vw-24px)]'
      }`}
    >
      <button
        onClick={() => setTrayOpen((v) => !v)}
        aria-expanded={trayOpen}
        className="w-full min-h-11 px-md py-sm border-b border-outline/40 flex items-center justify-between"
      >
        <span className="flex items-center gap-sm">
          <Icon name="casino" size={18} className="text-accent-gold" />
          <span className="epic-heading text-title-md text-accent-gold">Bandeja de Dados</span>
          {log.length > 0 && (
            <span className="px-sm py-0.5 rounded-full bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm tabular-data">
              {log.length}
            </span>
          )}
        </span>
        <Icon
          name={trayOpen ? 'expand_more' : 'expand_less'}
          size={18}
          className="text-text-secondary"
        />
      </button>

      {trayOpen && (
        <div className="p-md flex flex-col gap-md max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-3 gap-1 p-0.5 rounded bg-surface-2 border-subtle">
            {[
              ['normal', 'Normal'],
              ['adv', 'Ventaja'],
              ['dis', 'Desventaja'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={rollMode === mode}
                onClick={() => {
                  setRollMode(mode);
                  if (window.matchMedia('(max-width: 959px)').matches) setTrayOpen(false);
                }}
                className={`min-h-11 py-1 rounded text-label-sm font-semibold transition-colors ${
                  rollMode === mode
                    ? mode === 'adv'
                      ? 'bg-semantic-hp/20 text-semantic-hp'
                      : mode === 'dis'
                        ? 'bg-semantic-danger/20 text-semantic-danger'
                        : 'bg-accent-gold text-on-accent-gold'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-6 gap-xs items-center">
            {[4, 6, 8, 10, 12, 20].map((sides) => (
              <button
                key={sides}
                onClick={() => rollDie(sides)}
                className={`roll-pill flex flex-col items-center justify-center py-xs rounded border text-label-sm tabular-data ${
                  sides === 20
                    ? 'bg-accent-gold/15 border-accent-gold text-accent-gold font-bold'
                    : 'bg-surface-2 border-subtle text-text-primary'
                }`}
              >
                <Icon
                  name={DIE_ICON[sides]}
                  size={14}
                  className={sides === 20 ? 'text-accent-gold mb-0.5' : 'text-text-secondary mb-0.5'}
                />
                <span>d{sides}</span>
              </button>
            ))}
          </div>
          <form onSubmit={rollCustomFormula} className="flex items-center gap-xs">
            <input
              type="text"
              value={formulaInput}
              onChange={(e) => setFormulaInput(e.target.value)}
              placeholder="Ej. 2d6+4 o 1d20+1d4"
              aria-label="Fórmula de dados"
              className="flex-1 min-w-0 px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
            />
            <button
              type="submit"
              className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold font-semibold text-label-sm hover:brightness-110 shrink-0"
            >
              Tirar
            </button>
          </form>

          <div className="flex flex-col gap-xs">
            <div className="flex items-center justify-between">
              <span className="text-label-sm text-text-secondary uppercase">Registro de Combate</span>
              <button
                onClick={clearLog}
                className="text-label-sm text-text-secondary hover:text-text-primary"
              >
                Limpiar
              </button>
            </div>
            {log[0] && (
              <div
                key={log[0].id}
                className={`dice-spin flex items-center justify-between px-sm py-xs rounded border text-body-sm font-bold ${
                  log[0].kind === 'crit'
                    ? 'bg-semantic-hp/20 border-semantic-hp text-semantic-hp'
                    : log[0].kind === 'fumble'
                      ? 'bg-semantic-danger/20 border-semantic-danger text-semantic-danger'
                      : 'bg-accent-gold/15 border-accent-gold text-accent-gold'
                }`}
              >
                <span className="inline-flex items-center gap-xs truncate">
                  <Icon name="hexagon" size={16} />
                  {log[0].label}
                </span>
                <span className="tabular-data text-stat-lg">{log[0].total}</span>
              </div>
            )}
            <div className="flex flex-col gap-xs max-h-36 overflow-y-auto pr-xs text-body-sm">
              {log.map((entry) => (
                <LogEntry key={entry.id} entry={entry} />
              ))}
              {log.length === 0 && (
                <p className="text-label-sm text-text-muted py-xs">Sin tiradas todavía.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
