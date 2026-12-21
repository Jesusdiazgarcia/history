import { useId, useRef } from 'react';
import Icon from './Icon';

export default function BeginnerTip({ title = 'Consejo', children, action, compact = false }) {
  const id = useId();
  const trigger = useRef(null);
  const content = (
      <div className="flex items-start gap-sm">
        <Icon name="lightbulb" size={18} className="mt-0.5 shrink-0 text-accent-gold" />
        <div className="min-w-0 flex-1">
          <h3 className="text-label-lg font-semibold text-accent-gold">{title}</h3>
          <div className="mt-1 text-body-sm leading-relaxed text-text-secondary">{children}</div>
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="mt-xs inline-flex min-h-11 items-center gap-xs text-label-sm font-semibold text-accent-gold underline-offset-2 hover:underline"
            >
              {action.label}
              <Icon name="arrow_forward" size={15} />
            </button>
          )}
        </div>
      </div>
  );
  if (!compact) return <aside className="rounded-lg border border-accent-gold/35 bg-accent-gold/5 p-sm sm:p-md">{content}</aside>;

  // La capa nativa evita que un panel con scroll recorte la ayuda y permite cerrar con Escape.
  function positionHelp(event) {
    if (event.newState !== 'open') return;
    const panel = event.currentTarget;
    const anchor = trigger.current.getBoundingClientRect();
    const gap = 8;
    const left = anchor.right - panel.offsetWidth;
    const below = anchor.bottom + gap;
    const top = below + panel.offsetHeight <= window.innerHeight - gap
      ? below : anchor.top - panel.offsetHeight - gap;
    panel.style.left = `clamp(8px, ${left}px, 100vw - ${panel.offsetWidth + gap}px)`;
    panel.style.top = `clamp(8px, ${top}px, 100dvh - ${panel.offsetHeight + gap}px)`;
  }

  return <>
    <button
      ref={trigger}
      type="button"
      popoverTarget={id}
      aria-label={`Ver ayuda: ${title}`}
      title={`Ayuda: ${title}`}
      className="tip-trigger inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-accent-gold/45 bg-accent-gold/10 text-accent-gold hover:bg-accent-gold/20"
    >
      <Icon name="question_mark" size={16} />
    </button>
    <aside id={id} popover="auto" onToggle={positionHelp} aria-label={title}
      className="fixed inset-auto m-0 max-h-[calc(100dvh-1rem)] w-80 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-accent-gold/35 bg-surface-1 p-md text-left shadow-xl">
      {content}
    </aside>
  </>;
}
