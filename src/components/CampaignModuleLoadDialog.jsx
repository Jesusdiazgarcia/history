import { useEffect, useRef } from 'react';
import Icon from './Icon';

const getNames = (items, key) =>
  Array.isArray(items) ? items.map((item) => item?.[key]).filter(Boolean) : [];

function PreviewList({ title, incoming, current }) {
  return (
    <section className="min-w-0 rounded bg-surface-2 p-sm">
      <div className="flex items-center justify-between gap-xs">
        <h3 className="text-label-lg font-semibold text-text-primary">{title}</h3>
        <span className="shrink-0 rounded-full bg-surface-1 px-sm py-xs text-label-sm text-text-secondary">
          {current.length} actuales · {incoming.length} del módulo
        </span>
      </div>
      <div className="mt-xs grid grid-cols-2 gap-xs">
        <div className="min-w-0">
          <p className="text-label-sm font-semibold text-text-muted">Actuales</p>
          <ul className="mt-xs flex max-h-24 flex-col gap-xs overflow-y-auto text-label-sm text-text-secondary">
            {current.map((item, index) => (
              <li key={`${item.id || item.title || item.name}-${index}`} className="break-words">
                {item.title || item.name}
              </li>
            ))}
            {current.length === 0 && <li className="text-text-muted">Vacío</li>}
          </ul>
        </div>
        <div className="min-w-0">
          <p className="text-label-sm font-semibold text-accent-gold">Del módulo</p>
          <ul className="mt-xs flex max-h-24 flex-col gap-xs overflow-y-auto text-label-sm text-text-secondary">
            {incoming.map((name, index) => <li key={`${name}-${index}`} className="break-words">{name}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default function CampaignModuleLoadDialog({
  campaignModule,
  currentLists,
  onAdd,
  onReplace,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!campaignModule) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    cancelRef.current?.focus();
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [campaignModule, onCancel]);

  if (!campaignModule) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="campaign-load-title"
      onClick={onCancel}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-canvas/85 p-sm backdrop-blur-sm sm:p-lg"
    >
      <section
        onClick={(event) => event.stopPropagation()}
        className="modal-enter flex max-h-[90dvh] w-full max-w-[42rem] flex-col gap-md overflow-y-auto rounded-lg border-ornate bg-surface-1 p-md shadow-2xl sm:p-lg"
      >
        <div className="flex items-start gap-sm">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent-gold/10 text-accent-gold">
            <Icon name="auto_stories" size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 id="campaign-load-title" className="epic-heading text-title-md text-text-primary">
              Revisar antes de cargar
            </h2>
            <p className="mt-xs text-body-sm text-text-secondary">
              {campaignModule.name} · niveles {campaignModule.minLevel}–{campaignModule.maxLevel}
            </p>
            <p className="mt-xs text-body-sm leading-relaxed text-text-secondary">
              {campaignModule.synopsis || campaignModule.summary}
            </p>
          </div>
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            aria-label="Cancelar carga de campaña"
            className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded bg-surface-2 text-text-secondary"
          >
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-xs sm:grid-cols-3">
          <PreviewList
            title="Misiones"
            incoming={getNames(campaignModule.quests, 'title')}
            current={currentLists.quests}
          />
          <PreviewList
            title="PNJ"
            incoming={getNames(campaignModule.npcs, 'name')}
            current={currentLists.npcs}
          />
          <PreviewList
            title="Lugares"
            incoming={getNames(campaignModule.places, 'name')}
            current={currentLists.places}
          />
        </div>

        <p className="rounded border border-semantic-warning/35 bg-semantic-warning/10 p-sm text-body-sm text-text-primary">
          <strong className="text-semantic-warning">Añadir</strong> conserva lo actual y omite nombres
          repetidos. <strong className="text-semantic-danger">Reemplazar</strong> sustituye las listas
          actuales de misiones, PNJ y lugares. En ambos casos, la guía cargada pasará a ser esta campaña.
        </p>

        <div className="flex flex-col-reverse gap-xs sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 rounded bg-surface-2 px-md text-label-sm font-semibold text-text-secondary"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onAdd}
            className="min-h-11 rounded border border-accent-gold/50 bg-accent-gold/10 px-md text-label-sm font-semibold text-accent-gold"
          >
            Añadir sin duplicar
          </button>
          <button
            type="button"
            onClick={onReplace}
            className="min-h-11 rounded bg-semantic-danger px-md text-label-sm font-semibold text-on-semantic-danger"
          >
            Reemplazar listas
          </button>
        </div>
      </section>
    </div>
  );
}
