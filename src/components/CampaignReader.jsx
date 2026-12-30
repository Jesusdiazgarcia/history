import { useEffect, useMemo, useRef, useState } from 'react';
import { filterStoryIndex, moveReading, storyIndex, storyPages } from '../utils/campaignReading';
import { sceneOverrideKey } from '../utils/pdfText';
import Icon from './Icon';
import MechanicHelp from './MechanicHelp';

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
              const targetTitle = target.privateTitle || target.title;
              const label = sub && query && targetTitle && targetTitle !== entry.title
                ? targetTitle + ' · ' + entry.title
                : entry.title;
              const override = director?.sectionOverrides?.[bookId]?.[sceneOverrideKey(target)];
              return (
                <button type="button" key={entry.id || target.id + '-' + (entry.part ?? 'scene')}
                  className={sub ? 'is-subsection' : ''}
                  aria-current={!sub && index === entry.index ? 'step' : undefined}
                  onClick={() => go(target, entry.part, entry.match)}>
                  <span>
                    {!sub && override === 'private' && '🔒 '}
                    {!sub && override === 'ignore' && '○ '}
                    {!sub && director.drafts?.[bookId + '/' + target.id]?.optional && '◇ '}
                    {label}
                  </span>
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
  const markRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [showIndex, setShowIndex] = useState(false);
  const [location, setLocation] = useState(null);
  const [previousView, setPreviousView] = useState(null);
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
  const title = scene.privateTitle || scene.title;
  const lastRead = director.lastRead?.[book.id];
  const overrideKey = sceneOverrideKey(scene);
  const currentOverride = director?.sectionOverrides?.[book.id]?.[overrideKey] || '';
  const setSceneOverride = (nextMode) => {
    const bookMap = { ...(director?.sectionOverrides?.[book.id] || {}) };
    if (!nextMode || currentOverride === nextMode) delete bookMap[overrideKey];
    else bookMap[overrideKey] = nextMode;
    onSave({
      ...director,
      sectionOverrides: {
        ...(director?.sectionOverrides || {}),
        [book.id]: bookMap,
      },
    });
  };
  const highlight = location && location.sceneId === scene.id && location.part === page ? location : null;
  const text = current?.text || 'La guía no contiene texto para esta escena.';
  const renderPassage = () => {
    if (!highlight || !text) return text;
    const start = Math.max(0, Math.min(text.length, highlight.start));
    const end = Math.max(start, Math.min(text.length, highlight.end));
    if (end <= start) return text;
    return (
      <>
        {text.slice(0, start)}
        <mark ref={markRef}>{text.slice(start, end)}</mark>
        {text.slice(end)}
      </>
    );
  };
  useEffect(() => {
    if (!location || location.sceneId !== scene.id || location.part !== page) return undefined;
    const frame = window.requestAnimationFrame(() => markRef.current?.scrollIntoView({ block: 'center' }));
    return () => window.cancelAnimationFrame(frame);
  }, [location, page, scene.id]);
  useEffect(() => {
    if (lastRead?.sceneId === scene.id && lastRead?.page === page && lastRead?.title === title) return;
    onSave(moveReading(director, book.id, scene.id, page, title));
  }, [book.id, director, lastRead?.page, lastRead?.sceneId, lastRead?.title, onSave, page, scene.id, title]);
  const go = (target, part, match) => {
    if (target.id !== scene.id || (part !== undefined && part !== page)) {
      setPreviousView({ sceneId: scene.id, page });
    }
    setLocation(match ? { sceneId: target.id, part: part ?? 0, start: match.start, end: match.end } : null);
    for (const menu of [jump.current, contents.current]) {
      if (!menu?.open) continue;
      menu.open = false;
      menu.querySelector('summary').focus({ preventScroll: true });
    }
    const origin = target.id !== scene.id && !director.routes?.[book.id]?.length
      ? { ...director, ...moveReading(director, book.id, scene.id, page) } : director;
    onSave(moveReading(origin, book.id, target.id, part, target.privateTitle || target.title));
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
        <div className="flex items-center gap-xs">
          {book.module && scene.suggestion ? 'Guía breve · ' : ''}Escena {index + 1} de {scenes.length} · Pasaje {page + 1} de {pages.length}
          <MechanicHelp ids={['campaign-reading']} />
        </div>
      </header>
      <div className="campaign-reader__progress">
        <div className="flex items-center justify-between gap-sm text-label-sm text-text-secondary">
          <span>Avance de esta escena</span>
          <strong className="tabular-data text-text-primary">{page + 1} / {pages.length} pasajes</strong>
        </div>
        <div className="campaign-reader__progress-track" role="progressbar" aria-label="Avance de esta escena"
          aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={page + 1}>
          <span style={{ width: `${((page + 1) / pages.length) * 100}%` }} />
        </div>
      </div>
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
      <div key={scene.id + ':' + page} className="campaign-reader__passage" data-page-turn aria-live="polite" aria-atomic="true">
        {scene.chapter && scene.chapter !== scene.title && <strong className="text-label-sm text-accent-gold">{scene.chapter}</strong>}
        <h3 className="epic-heading">{title}</h3>
        {current?.heading && <h4>{current.heading}</h4>}
        {current?.kind && <div className="campaign-reader__source">
          <span>{current.kind}{uncertain && ' · Revisar lectura'}</span>
          {source.pdfUrl && current.page && <a target="_blank" rel="noreferrer" href={source.pdfUrl + '#page=' + current.page}>
            Ver PDF · pág. {current.page}
          </a>}
        </div>}
        <div role="group" aria-label="Clasificación manual de esta escena" className="my-xs flex flex-wrap gap-xs">
          {[
            ['public', 'Pública'],
            ['private', 'Solo DM'],
            ['ignore', 'Ignorar'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={currentOverride === value}
              onClick={() => setSceneOverride(value)}
              className={`min-h-11 rounded border px-sm text-label-sm font-semibold ${
                currentOverride === value
                  ? 'border-accent-gold bg-accent-gold/15 text-accent-gold'
                  : 'border-outline/35 bg-surface-2 text-text-secondary hover:text-text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {currentOverride === 'ignore' && (
          <p className="text-label-sm text-text-muted">Escena marcada como ignorada en el índice. Pulsa «Ignorar» de nuevo para restaurarla.</p>
        )}
        <p>{renderPassage()}</p>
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
      {previousView && (previousView.sceneId !== scene.id || previousView.page !== page) && (
        <button type="button" className="campaign-reader__return"
          onClick={() => {
            const prior = scenes.find(item => item.id === previousView.sceneId);
            if (prior) go(prior, previousView.page);
          }}>Volver al pasaje anterior</button>
      )}
      {lastScene && lastScene.id !== scene.id && <button type="button" className="campaign-reader__return"
        onClick={() => go(lastScene)}>Volver a {lastScene.privateTitle || lastScene.title}</button>}
      <small>{current?.privateText ? 'Puede incluir secretos del DM. ' : ''}Avanzar guarda tu punto de lectura sin publicar en la mesa.</small>
      {source.pdfUrl && source.version < 6 && <small>Esta guía usa el orden anterior. Para corregirlo, importa el PDF de nuevo en Preparar. La copia actual se conservará.</small>}
      {!!report?.empty?.length && <small>Páginas sin texto legible · {report.empty.join(', ')}. Consulta el original para ver mapas o ilustraciones.</small>}
    </article>
  );
}
