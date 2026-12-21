import { useMemo, useRef, useState } from 'react';
import { filterStoryIndex, moveReading, storyIndex, storyPages } from '../utils/campaignReading';
import Icon from './Icon';

function StoryIndex({ source, index, go, director, bookId }) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => storyIndex(source), [source]);
  const matches = useMemo(() => filterStoryIndex(groups, query), [groups, query]);
  return (
    <div className="campaign-reader__contents">
      <input type="search" placeholder="Busca un lugar, personaje o frase…" aria-label="Buscar en la trama"
        value={query} onChange={event => setQuery(event.target.value)} />
      <div key={query} className="max-h-64 overflow-y-auto overscroll-contain">
        {!matches.length && <p className="p-sm text-body-sm">No hay coincidencias en esta aventura.</p>}
        {matches.map(({ chapter, entries }, i) => (
          <section key={i}>
            {chapter && entries[0].title !== chapter && <h4>{chapter}</h4>}
            {entries.map(entry => {
              const target = source.scenes[entry.index];
              const sub = entry.part !== undefined;
              return (
                <button type="button" key={target.id + '-' + entry.part}
                  className={sub ? 'is-subsection' : ''}
                  aria-current={!sub && index === entry.index ? 'step' : undefined}
                  onClick={() => go(target, entry.part)}>
                  <span>{!sub && director.drafts?.[bookId + '/' + target.id]?.optional && '◇ '}
                    {sub && query && target.title + ' · '}{entry.title}</span>
                  {entry.page && <small>p. {entry.page}</small>}
                </button>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
}

export default function CampaignReader({ source, book, index, director, onSave }) {
  const { scenes, sections, starts } = source;
  const scene = scenes[index];
  const reader = useRef(null);
  const jump = useRef(null);
  const contents = useRef(null);
  const [open, setOpen] = useState(false);
  const [showIndex, setShowIndex] = useState(false);
  const pages = useMemo(() => storyPages(scene, sections, starts, index), [scene, sections, starts, index]);
  const saved = director.pages?.[book.id + '/' + scene.id];
  const page = Number.isInteger(saved) && saved > 0 && saved < pages.length ? saved : 0;
  const current = pages[page];
  const nextScene = scenes[index + 1];
  const lastId = director.routes?.[book.id]?.at(-2);
  const lastScene = scenes.find(item => item.id === lastId);
  const report = source.reports?.[0];
  const uncertain = report?.uncertain?.includes(current?.page);
  const lastPage = page + 1 >= pages.length;
  const go = (target, part) => {
    for (const menu of [jump.current, contents.current]) {
      if (!menu?.open) continue;
      menu.open = false;
      menu.querySelector('summary').focus({ preventScroll: true });
    }
    const origin = target.id !== scene.id && !director.routes?.[book.id]?.length
      ? { ...director, ...moveReading(director, book.id, scene.id, page) } : director;
    onSave(moveReading(origin, book.id, target.id, part));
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
        <span>{book.module && scene.suggestion ? 'Guía breve · ' : ''}Escena {index + 1} de {scenes.length}</span>
      </header>
      <details ref={contents} className="campaign-reader__index"
        onToggle={event => setOpen(event.currentTarget.open)}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !contents.current.open) return;
          event.stopPropagation();
          contents.current.open = false;
          contents.current.querySelector('summary').focus();
        }}>
        <summary>Índice de la aventura <Icon name="expand_more" size={17} /></summary>
        {open && <StoryIndex {...{ source, index, go, director }} bookId={book.id} />}
      </details>
      <div className="campaign-reader__passage" aria-live="polite" aria-atomic="true">
        {scene.chapter && scene.chapter !== scene.title && <strong className="text-label-sm text-accent-gold">{scene.chapter}</strong>}
        <h3 className="epic-heading">{scene.title}</h3>
        {current?.heading && <h4>{current.heading}</h4>}
        {current?.kind && <div className="campaign-reader__source">
          <span>{current.kind}{uncertain && ' · Revisar lectura'}</span>
          {source.pdfUrl && current.page && <a target="_blank" rel="noreferrer" href={source.pdfUrl + '#page=' + current.page}>
            Ver PDF · pág. {current.page}
          </a>}
        </div>}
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
      {lastScene && lastScene.id !== scene.id && <button type="button" className="campaign-reader__return"
        onClick={() => go(lastScene)}>Volver a {lastScene.title}</button>}
      <small>{current?.privateText ? 'Puede incluir secretos del DM. ' : ''}Avanzar guarda tu punto de lectura sin publicar en la mesa.</small>
      {source.pdfUrl && source.version < 5 && <small>Esta guía usa el orden anterior. Para corregirlo, importa el PDF de nuevo en Preparar. La copia actual se conservará.</small>}
      {!!report?.empty?.length && <small>Páginas sin texto legible · {report.empty.join(', ')}. Consulta el original para ver mapas o ilustraciones.</small>}
    </article>
  );
}
