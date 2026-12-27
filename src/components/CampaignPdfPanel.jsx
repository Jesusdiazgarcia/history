import { useEffect, useRef, useState } from 'react';
import AppSelect from './AppSelect';
import Icon from './Icon';
import { buildAdventureDmGuide, extractPdfText, formatCampaignSections, groupStatBlocks } from '../utils/pdfText';
import { deletePdfFile, getCampaignGuide, getPdfFile, savePdfFile } from '../utils/pdfStore';
import { BUILTIN_PDFS } from '../data/builtinCampaigns';
import {
  BUILTIN_KIND_GROUPS,
  buildBuiltinLibraryEntry,
  builtinPdfId,
} from '../utils/campaignLibrary';

const SECTION_PAGE = 30;

function ReadingReport({ reports }) {
  return reports?.map(({ title, pages, ocr, uncertain, empty, incomplete, illustrated }) => (
    <div key={title} className="text-body-sm text-text-secondary">
      <strong>{title} · {pages} pág.</strong>{ocr.length > 0 && ' · ' + ocr.length + ' con OCR'}
      {empty.length > 0 && <p className="text-accent-gold">Sin texto legible en {empty.join(', ')}. Pueden ser mapas o páginas en blanco.</p>}
      {illustrated?.length > 0 && <p className="text-accent-gold">Páginas ilustradas o mapas: {illustrated.join(', ')}.</p>}
      {incomplete?.length > 0 && <p className="text-accent-gold">Lectura incompleta en las páginas {incomplete.join(', ')}. Revisa el original o reintenta.</p>}
      {uncertain.length > 0 && <p className="text-accent-gold">Revisa el texto y el orden en las páginas {uncertain.join(', ')}.</p>}
    </div>
  ));
}

const TYPE_LABEL = {
  escena: 'Escena',
  pnj: 'PNJ',
  recompensa: 'Recompensa',
  otro: 'Texto',
};

const formatDate = (value) => {
  if (!value) return '';
  try {
    return new Date(value).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return '';
  }
};

const formatSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export default function CampaignPdfPanel({ campaignId, pdfs, onChange, toast, onDirect }) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState('');
  const [sections, setSections] = useState([]);
  const [guide, setGuide] = useState(null);
  const [loadingSections, setLoadingSections] = useState(false);
  const [sectionQuery, setSectionQuery] = useState('');
  const [sectionLimit, setSectionLimit] = useState(SECTION_PAGE);
  const inputRef = useRef(null);
  const selection = useRef(0);
  const adventureRef = useRef(null);
  const statsRef = useRef(null);
  const [adventureFile, setAdventureFile] = useState(null);
  const [statsFile, setStatsFile] = useState(null);

  const [language, setLanguage] = useState('spa');
  const [reports, setReports] = useState([]);
  const [pending, setPending] = useState(null);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  const saveImport = async ({ record, entry, message }) => {
    await savePdfFile(record);
    onChange([...pdfs, entry]);
    if (entry.kind === 'adventure-guide') {
      setAdventureFile(null);
      setStatsFile(null);
    }
    setPending(null);
    toast?.(message, 'gold');
  };

  const startImport = async (file, isGuide = false) => {
    if (!file || busy || pending) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('El archivo tiene que ser un PDF.');
      return;
    }
    const abort = new AbortController();
    controller.current = abort;
    const { signal } = abort;
    const stats = isGuide && statsFile;
    const results = [];
    const read = async (input, title) => {
      setProgress('Abriendo ' + input.name + '…');
      const result = await extractPdfText(input, (page, total, stage) => {
        setProgress(title + ' · ' + (stage === 'ocr' ? 'Reconociendo texto (OCR)' : 'Leyendo') + ' · ' + page + ' de ' + total);
      }, { signal, language });
      signal.throwIfAborted();
      const { empty, uncertain, ocr, incomplete = [], illustrated = [] } = result.report;
      if (empty.length === result.pages) throw new Error(input.name + ' no contiene texto legible. Revisa el archivo o prueba con otro idioma.');
      results.push({
        title, pages: result.pages, empty, uncertain, ocr, incomplete, illustrated,
      });
      return result;
    };
    setBusy(true);
    setError('');
    setReports([]);
    setPending(null);
    try {
      const main = await read(file, isGuide ? 'Aventura' : 'Documento');
      const extra = stats ? await read(stats, 'Estadísticas') : null;
      const { sections } = formatCampaignSections(main.text, main.pageTexts);
      if (!sections.length) throw new Error('No se encontraron secciones legibles. Revisa el PDF original.');
      const guide = isGuide ? buildAdventureDmGuide(main.text, extra?.text || '', null, main.pageTexts) : null;
      if (guide && !guide.scenes.length) throw new Error('No se identificaron escenas. Usa «Elegir PDF de consulta» para revisar el documento.');
      if (extra && !guide.statBlocks.length) {
        if (!guide.encounterNotes.trim()) {
          throw new Error('No se encontraron fichas en «' + stats.name + '». Cambia el archivo de estadísticas o quita las fichas para continuar solo con la aventura.');
        }
        guide.statsNote = 'No se encontraron fichas en «' + stats.name + '». Se conservaron los apuntes de encuentro.';
      }
      if (guide) guide.reports = results;
      const entry = {
        id: crypto.randomUUID?.() || 'pdf-' + Date.now(),
        name: file.name,
        size: file.size + (stats?.size || 0),
        pages: main.pages + (extra?.pages || 0),
        importedAt: new Date().toISOString(),
        sectionCount: sections.length,
        ...(guide && {
          kind: 'adventure-guide', adventureName: file.name,
          ...(stats ? { statsName: stats.name } : { adventureOnly: true }),
          sceneCount: guide.scenes.length, statCount: guide.statBlocks.length,
        }),
      };
      const record = {
        ...entry, campaignId, sections,
        ...(guide ? { guide, adventureBlob: file, ...(stats && { statsBlob: stats }) } : { blob: file }),
      };
      const message = guide
        ? 'Aventura preparada · ' + entry.sceneCount + ' escenas' + (extra && !guide.statBlocks.length ? ' · apuntes de encuentro sin fichas' : '')
        : 'PDF agregado · ' + sections.length + ' secciones';
      const prepared = { entry, record, message };
      setReports(results);
      if (results.some(r => r.empty.length || r.uncertain.length || r.incomplete?.length)) setPending(prepared);
      else await saveImport(prepared);
    } catch (err) {
      if (signal.aborted) {
        setReports([]);
        setPending(null);
      } else {
        setError(err?.message || 'No se pudo importar el PDF.');
      }
    } finally {
      controller.current = null;
      setBusy(false);
      setProgress('');
    }
  };

  const confirmImport = async () => {
    setBusy(true);
    setError('');
    try {
      await saveImport(pending);
    } catch {
      setError('No se pudo guardar el PDF en este dispositivo. Comprueba el espacio disponible.');
    } finally {
      setBusy(false);
    }
  };

  const handleFile = event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    startImport(file);
  };

  const chooseAdventureFile = (event, setFile) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('El archivo tiene que ser un PDF.');
      return;
    }
    setError('');
    setFile(file);
  };

  const locked = busy || Boolean(pending);

  const toggleSections = async (id) => {
    const request = ++selection.current;
    setSectionQuery('');
    setSectionLimit(SECTION_PAGE);
    if (openId === id) {
      setOpenId('');
      setSections([]);
      setGuide(null);
      return;
    }
    setOpenId(id);
    setGuide(null);
    setLoadingSections(true);
    setSections([]);
    try {
      const record = await getCampaignGuide(id);
      if (selection.current !== request) return;
      setSections(Array.isArray(record?.sections) ? record.sections : []);
      if (!record) setError('El PDF solo está disponible en el dispositivo donde lo importaste.');
      if (record?.guide) setGuide({ ...record.guide, statBlocks: groupStatBlocks(record.guide.statBlocks) });
    } catch {
      if (selection.current === request) setError('No se pudieron leer las secciones guardadas.');
    } finally {
      if (selection.current === request) setLoadingSections(false);
    }
  };

  const openPdf = async (id, stats = false) => {
    try {
      const record = await getPdfFile(id);
      const blob = stats ? record?.statsBlob : record?.blob || record?.adventureBlob;
      if (!blob) {
        setError('El archivo ya no está en este dispositivo.');
        return;
      }
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setError('No se pudo abrir el PDF.');
    }
  };

  const addBuiltinPdf = (book) => {
    const id = builtinPdfId(book.id);
    if (pdfs.some((pdf) => pdf.id === id)) return;
    onChange([...pdfs, buildBuiltinLibraryEntry(book)]);
    toast?.(`PDF agregado a la campaña: ${book.name}`, 'gold');
  };

  const sectionSearch = sectionQuery.trim().toLowerCase();
  const listedSections = sections
    .filter((section) => !guide || section.type === 'recompensa' || !guide.scenes.some((scene) => scene.title === section.heading))
    .filter((section) =>
      !sectionSearch ||
      section.heading.toLowerCase().includes(sectionSearch) ||
      section.paragraphs.some((paragraph) => paragraph.toLowerCase().includes(sectionSearch)));
  const visibleSections = listedSections.slice(0, sectionLimit);

  const removePdf = async (id) => {
    try {
      await deletePdfFile(id);
    } catch {
      // Si no está en el dispositivo, igual se quita de la lista.
    }
    onChange(pdfs.filter((pdf) => pdf.id !== id));
    if (openId === id) {
      setOpenId('');
      setSections([]);
      setGuide(null);
    }
    toast?.('PDF quitado de la campaña', 'gold');
  };

  return (
    <section className="flex flex-col gap-sm">
      <div>
        <h2 className="epic-heading text-title-md text-text-primary">PDFs de campaña</h2>
        <p className="text-body-sm text-text-secondary">
          Los PDF se leen y se guardan en este dispositivo. Solo los documentos de aventura se abren en Director.
        </p>
      </div>

      <div className="rounded-lg border-subtle bg-surface-2/50 p-md">
        <div className="flex items-start gap-sm">
          <Icon name="menu_book" size={20} className="mt-0.5 shrink-0 text-accent-gold" />
          <div>
            <h3 className="epic-heading text-title-md text-text-primary">Biblioteca de campaña</h3>
            <p className="mt-1 text-body-sm leading-relaxed text-text-secondary">Aventuras preparadas para leer sus escenas o dirigirlas desde la mesa.</p>
          </div>
        </div>
        <div className="mt-md flex flex-col gap-sm">
          {BUILTIN_KIND_GROUPS.map(([kind, label]) => {
            const books = BUILTIN_PDFS.filter((book) => book.kind === kind);
            if (!books.length) return null;
            return (
              <details key={kind} open={kind === 'adventure'} className="group rounded-lg border-subtle bg-surface-1/60 p-xs">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-sm rounded px-sm text-body-sm font-semibold text-text-primary transition-colors hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
                  <span>{label}</span>
                  <span className="inline-flex shrink-0 items-center gap-xs text-body-sm font-medium text-text-secondary">
                    {books.length} {kind === 'adventure' ? 'aventuras' : 'documentos'}
                    <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <ul className="grid grid-cols-1 gap-sm px-xs pb-xs pt-sm lg:grid-cols-2">
                  {books.map((book) => {
                    const added = pdfs.some((pdf) => pdf.id === builtinPdfId(book.id));
                    return (
                      <li key={book.id} className="flex min-h-24 items-center justify-between gap-sm rounded-lg border-subtle bg-surface-2/70 p-sm sm:items-start">
                        <div className="min-w-0">
                          <p className="text-body-sm font-semibold leading-snug text-text-primary">{book.name}</p>
                          <p className="mt-xs text-body-sm leading-snug text-text-secondary">
                            {[book.theme, `${book.pages} pág.`, `${book.sectionCount} secciones`, book.sceneCount ? `${book.sceneCount} escenas` : '', book.excerpt ? 'extracto' : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addBuiltinPdf(book)}
                          disabled={added || busy}
                          className="min-h-11 shrink-0 rounded border border-outline/40 px-sm text-body-sm font-semibold text-accent-gold hover:border-accent-gold/45 hover:bg-surface-hover disabled:border-subtle disabled:text-text-secondary"
                        >
                          {added ? 'En la campaña' : 'Agregar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </details>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border-subtle bg-surface-2/65 p-md">
        <div className="flex items-start gap-sm">
          <Icon name="auto_stories" size={20} className="mt-0.5 shrink-0 text-accent-gold" />
          <div>
            <h3 className="epic-heading text-title-md text-text-primary">Preparar aventura para dirigir</h3>
            <p className="mt-1 text-body-sm text-text-secondary">Elige la historia y, si tienes uno, un segundo PDF con las fichas de combate.</p>
          </div>
        </div>
        <div className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2">
          {[
            ['Aventura narrativa', adventureFile, adventureRef, setAdventureFile],
            ['Estadísticas (opcional)', statsFile, statsRef, setStatsFile],
          ].map(([label, file, ref, setFile]) => (
            <div key={label} className="rounded bg-surface-1 p-sm">
              <p className="text-body-sm font-semibold text-text-primary">{label}</p>
              <p className="mt-0.5 truncate text-body-sm text-text-secondary">{file?.name || 'Aún no seleccionado'}</p>
              <input ref={ref} type="file" accept="application/pdf,.pdf" aria-label={label} disabled={locked} onChange={(event) => chooseAdventureFile(event, setFile)} hidden />
              <button type="button" onClick={() => ref.current?.click()} disabled={locked} className="mt-sm min-h-11 rounded border border-outline/50 px-sm text-body-sm font-semibold text-accent-gold hover:border-accent-gold/60 disabled:opacity-60">
                {file ? 'Cambiar' : 'Elegir'} PDF de {ref === adventureRef ? 'aventura' : 'estadísticas'}
              </button>
              {file && ref === statsRef && <button type="button" className="min-h-11 px-sm text-label-sm" disabled={locked} onClick={() => setFile(null)}>Quitar fichas</button>}
            </div>
          ))}
        </div>
        <div className="mt-sm flex flex-wrap items-center gap-sm">
          <AppSelect value={language} ariaLabel="Idioma de reconocimiento OCR" disabled={locked} onChange={setLanguage}
            options={[{ value: 'spa', label: 'OCR en español' }, { value: 'eng', label: 'OCR en inglés' }]} />
          <p className="min-w-0 flex-1 basis-60 text-body-sm leading-relaxed text-text-secondary">El reconocimiento de páginas escaneadas puede tardar varios minutos. Mantén abierta la mesa.</p>
        </div>
        <button type="button" onClick={() => startImport(adventureFile, true)} disabled={locked || !adventureFile} className="mt-sm inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-md text-body-sm font-semibold text-on-accent-gold disabled:opacity-60">
          <Icon name="auto_fix_high" size={18} />
          Interpretar y preparar aventura
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-sm">
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={handleFile}
          className="sr-only"
          aria-label="Elegir un PDF de campaña"
          disabled={locked}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={locked}
          className="inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-60"
        >
          <Icon name="upload_file" size={18} />
          Elegir PDF de consulta
        </button>
        {progress && <span role="status" className="break-words text-label-sm text-text-secondary">{progress}</span>}
        {progress && <button type="button" className="min-h-11 px-sm text-label-sm text-accent-gold" onClick={() => {
          controller.current?.abort();
          setProgress('Cancelando lectura…');
        }}>Cancelar lectura</button>}
      </div>
      {reports.length > 0 && <div className="rounded border-subtle bg-surface-2 p-sm" role="status">
        <ReadingReport reports={reports} />
        {pending && <>
          <p className="my-xs text-body-sm">Puede faltar contenido. ¿Quieres guardar lo que se pudo leer?</p>
          <button type="button" disabled={busy} className="min-h-11 rounded bg-accent-gold px-sm font-semibold text-on-accent-gold" onClick={confirmImport}>Guardar con avisos</button>
          <button type="button" disabled={busy} className="min-h-11 px-sm text-text-secondary" onClick={() => { setPending(null); setReports([]); }}>Descartar lectura</button>
        </>}
      </div>}

      {error && (
        <p className="rounded border border-semantic-danger/40 bg-semantic-danger/10 px-sm py-xs text-label-sm text-semantic-danger">
          {error}
        </p>
      )}

      {pdfs.length === 0 ? (
        <p className="text-label-sm text-text-muted">Todavía no hay PDFs en esta campaña.</p>
      ) : (
        <ul className="flex flex-col gap-xs">
          {pdfs.map((pdf) => (
            <li key={pdf.id} className="rounded border-subtle bg-surface-2 p-sm">
              <div className="flex flex-wrap items-start justify-between gap-xs">
                <div className="min-w-0">
                  <p className="truncate text-body-sm font-semibold text-text-primary">{pdf.name}</p>
                  <p className="text-label-sm text-text-muted">
                    {[pdf.pages ? `${pdf.pages} pág.` : '', pdf.sectionCount ? `${pdf.sectionCount} secciones` : '', formatSize(pdf.size), formatDate(pdf.importedAt)]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {pdf.kind === 'adventure-guide' && (
                    <p className="mt-1 text-label-sm text-accent-gold">Aventura guiada {openId === pdf.id && guide && `· ${guide.scenes.length} escenas · ${guide.statBlocks.length} fichas`}</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-xs">
                  <button
                    type="button"
                    onClick={() => toggleSections(pdf.id)}
                    className="min-h-11 rounded border border-subtle px-sm text-label-sm font-semibold text-accent-gold hover:border-accent-gold/50"
                  >
                    {openId === pdf.id ? 'Ocultar' : 'Ver secciones'}
                  </button>
                  {!pdf.builtin && (
                    <button
                      type="button"
                      onClick={() => openPdf(pdf.id)}
                      className="min-h-11 rounded border border-subtle px-sm text-label-sm font-semibold text-text-secondary hover:text-text-primary"
                    >
                      {pdf.kind === 'adventure-guide' ? 'Abrir aventura' : 'Abrir PDF'}
                    </button>
                  )}
                  {pdf.kind === 'adventure-guide' && <>
                    {!pdf.builtin && !pdf.adventureOnly && <button type="button" className="min-h-11 px-sm text-label-sm text-text-secondary" onClick={() => openPdf(pdf.id, true)}>Abrir estadísticas</button>}
                    <button type="button" className="min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold" onClick={() => onDirect(pdf.id)}>Dirigir aventura</button>
                  </>}
                  <button
                    type="button"
                    onClick={() => removePdf(pdf.id)}
                    disabled={busy}
                    className="min-h-11 rounded border border-subtle px-sm text-label-sm font-semibold text-text-muted hover:text-semantic-danger"
                  >
                    Quitar
                  </button>
                </div>
              </div>

              {openId === pdf.id && (
                <div className="mt-sm flex flex-col gap-xs border-t border-outline/30 pt-sm">
                  {loadingSections && <p className="text-label-sm text-text-secondary">Cargando secciones…</p>}
                  {!loadingSections && guide && (
                    <div className="rounded border border-accent-gold/30 bg-surface-1 p-sm">
                      <h3 className="epic-heading text-title-md text-accent-gold">Guía del DM</h3>
                      <ReadingReport reports={guide.reports} />
                      {guide.version < 6 && <p className="mt-xs text-label-sm text-accent-gold">Esta guía usa una versión anterior. Importa el PDF de nuevo en Preparar para aplicar las correcciones; la copia actual se conserva.</p>}
                      {guide.statsNote && <p className="mt-xs text-label-sm text-accent-gold">{guide.statsNote}</p>}
                      <p className="mt-xs text-body-sm text-text-secondary">Revisa cada extracto antes de compartirlo. Puede contener secretos del DM.</p>
                      <div className="mt-sm flex flex-col gap-xs">
                        {guide.scenes.map((scene, index) => (
                          <details key={scene.id} className="rounded bg-surface-2 px-sm">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-text-primary">
                              <span className="truncate">{index + 1}. {scene.privateTitle || scene.title}</span><Icon name="expand_more" size={18} className="shrink-0 text-text-secondary" />
                            </summary>
                            <div className="pb-sm text-body-sm text-text-secondary">
                              {scene.reading?.length ? scene.reading.map((part, i) => (
                                <div key={i} className="mb-sm">
                                  <strong className="text-label-sm text-accent-gold">
                                    {[part.heading, part.kind, part.page && 'pág. ' + part.page].filter(Boolean).join(' · ')}
                                  </strong>
                                  <p>{part.text}</p>
                                </div>
                              )) : <>
                                {(scene.passages || [scene.narration]).map((part, i) => <p key={i} className="mb-sm">{part}</p>)}
                                {!!scene.notes.length && <strong>Notas del DM</strong>}
                                {scene.notes.map((note, noteIndex) => <p key={noteIndex} className="mt-xs">{note}</p>)}
                              </>}
                              <button type="button" className="min-h-11 text-accent-gold" onClick={() => onDirect(pdf.id, scene.id)}>Dirigir esta escena</button>
                            </div>
                          </details>
                        ))}
                      </div>
                      {guide.encounterNotes && <details className="mt-sm text-body-sm">
                        <summary className="cursor-pointer text-accent-gold">Preparación de encuentros</summary>
                        <p className="whitespace-pre-wrap">{guide.encounterNotes}</p>
                      </details>}
                      {guide.statBlocks.length > 0 && (
                        <details className="mt-sm rounded bg-surface-2 px-sm">
                          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-accent-gold">
                            <span>Bloques de estadísticas ({guide.statBlocks.length})</span><Icon name="expand_more" size={18} className="shrink-0" />
                          </summary>
                          <div className="flex flex-col gap-sm pb-sm">
                            {guide.statBlocks.map((block) => (
                              <div key={block.id} className="rounded bg-surface-1 p-sm">
                                <p className="font-semibold text-text-primary">{block.title}</p>
                                {block.details.map((detail, detailIndex) => <p key={detailIndex} className="mt-1 text-body-sm text-text-secondary">{detail}</p>)}
                              </div>
                            ))}
                          </div>
                        </details>
                      )}
                    </div>
                  )}
                  {!loadingSections && sections.length === 0 && (
                    <p className="text-label-sm text-text-muted">No hay secciones guardadas para este PDF.</p>
                  )}
                  {sections.length > 12 && (
                    <input
                      type="search"
                      value={sectionQuery}
                      onChange={(event) => {
                        setSectionQuery(event.target.value);
                        setSectionLimit(SECTION_PAGE);
                      }}
                      placeholder={`Buscar entre ${sections.length} secciones…`}
                      aria-label="Buscar sección"
                      className="min-h-11 w-full rounded border-subtle bg-surface-1 px-sm text-body-sm text-text-primary"
                    />
                  )}
                  {visibleSections.map((section) => (
                    <details key={section.id} className="rounded bg-surface-1 px-sm">
                      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
                        <span className="truncate text-label-sm font-semibold text-text-primary">{section.heading}</span>
                        <span className="shrink-0 rounded-full border border-accent-gold/40 px-xs text-label-sm text-accent-gold">
                          {TYPE_LABEL[section.type] || TYPE_LABEL.otro}
                        </span>
                      </summary>
                      <div className="flex flex-col gap-xs pb-sm text-body-sm text-text-secondary">
                        {section.paragraphs.map((paragraph, index) => (
                          <p key={`${section.id}-${index}`}>{paragraph}</p>
                        ))}
                      </div>
                    </details>
                  ))}
                  {!loadingSections && sections.length > 0 && listedSections.length === 0 && (
                    <p className="text-label-sm text-text-muted">No hay secciones que coincidan con la búsqueda.</p>
                  )}
                  {listedSections.length > sectionLimit && (
                    <button
                      type="button"
                      onClick={() => setSectionLimit((limit) => limit + SECTION_PAGE)}
                      className="min-h-11 rounded border border-subtle px-sm text-label-sm font-semibold text-accent-gold hover:border-accent-gold/50"
                    >
                      Mostrar más secciones (quedan {listedSections.length - sectionLimit})
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
