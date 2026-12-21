import { useMemo, useRef, useState } from 'react';
import { moveReading, storyPages } from '../utils/campaignReading';
import Icon from './Icon';

export default function CampaignReader({ source, book, index, director, onSave }) {
  const { scenes, sections, starts } = source;
  const scene = scenes[index];
  const reader = useRef(null);
  const jump = useRef(null);
  const [showIndex, setShowIndex] = useState(false);
  const pages = useMemo(() => storyPages(scene, sections, starts, index), [scene, sections, starts, index]);
  const saved = director.pages?.[book.id + '/' + scene.id];
  const page = Number.isInteger(saved) && saved > 0 && saved < pages.length ? saved : 0;
  const current = pages[page];
  const nextScene = scenes[index + 1];
  const lastPage = page + 1 >= pages.length;
  const go = (target, part) => {
    if (jump.current?.open) {
      jump.current.open = false;
      jump.current.querySelector('summary').focus({ preventScroll: true });
    }
    onSave(moveReading(director, book.id, target.id, part));
    window.requestAnimationFrame(() => {
      const element = reader.current;
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      if (bounds.top < 75 || bounds.bottom > window.innerHeight) element.scrollIntoView({ block: 'start' });
    });
  };
  const previous = () => {
    if (page) return go(scene, page - 1);
    const prior = scenes[index - 1];
    if (prior) go(prior, Math.max(0, storyPages(prior, sections, starts, index - 1).length - 1));
  };

  return (
    <article className="campaign-reader" aria-label="Trama privada del DM" ref={reader}>
      <header>
        <span><Icon name="auto_stories" size={18} /> Trama · Solo DM</span>
        <span>Escena {index + 1} de {scenes.length}</span>
      </header>
      <div className="campaign-reader__passage" aria-live="polite" aria-atomic="true">
        <h3 className="epic-heading">{scene.title}</h3>
        {current?.heading && <h4>{current.heading}</h4>}
        <p>{current?.text || 'La guía no contiene texto para esta escena.'}</p>
      </div>
      {pages.length > 1 && <details className="campaign-reader__jump" ref={jump}
        onToggle={e => setShowIndex(e.currentTarget.open)}
        onKeyDown={event => {
          if (event.key === 'Escape' && jump.current.open) {
            event.stopPropagation();
            jump.current.open = false;
            jump.current.querySelector('summary').focus();
          }
        }}>
        <summary>Pasaje {page + 1} de {pages.length} <Icon name="expand_more" size={17} /></summary>
        <div>
          {showIndex && pages.map((item, i) => (
            <button type="button" key={i} aria-current={i === page ? 'step' : undefined}
              onClick={() => go(scene, i)}>
              <b>{i + 1}</b><span>{item.heading ? item.heading + ' · ' : ''}{item.text.slice(0, 90)}</span>
            </button>
          ))}
        </div>
      </details>}
      <div className="campaign-reader__actions">
        <button type="button" onClick={previous} disabled={!index && !page}>Anterior</button>
        {lastPage && !nextScene ? <strong>Fin de la guía</strong> :
          <button type="button" onClick={() => lastPage ? go(nextScene, 0) : go(scene, page + 1)}>
            {lastPage ? 'Siguiente escena' : 'Continuar'}
          </button>}
      </div>
      <small>{current?.privateText ? 'Puede incluir secretos del DM. ' : ''}Avanzar guarda tu punto de lectura sin publicar en la mesa.</small>
    </article>
  );
}
