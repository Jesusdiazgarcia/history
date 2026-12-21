import { useRef, useState } from 'react';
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

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('El archivo tiene que ser un PDF.');
      return;
    }
    setBusy(true);
    setError('');
    setProgress('Leyendo el PDF…');
    try {
      const { text, pages } = await extractPdfText(file, (page, total) => {
        setProgress(`Leyendo página ${page} de ${total}…`);
      });
      const { sections: formatted } = formatCampaignSections(text);
      if (!formatted.length) {
        throw new Error('El PDF no tiene texto que se pueda leer. Puede ser un escaneo.');
      }
      const record = {
        id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `pdf-${Date.now()}`,
        campaignId,
        name: file.name,
        size: file.size,
        pages,
        importedAt: new Date().toISOString(),
        sections: formatted,
        blob: file,
      };
      await savePdfFile(record);
      onChange([
        ...pdfs,
        {
          id: record.id,
          name: record.name,
          size: record.size,
          pages: record.pages,
          importedAt: record.importedAt,
          sectionCount: formatted.length,
        },
      ]);
      toast?.(`PDF agregado: ${formatted.length} secciones`, 'gold');
    } catch (err) {
      setError(err?.message || 'No se pudo leer el PDF.');
    } finally {
      setBusy(false);
      setProgress('');
    }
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

  const importAdventurePair = async () => {
    if (!adventureFile || !statsFile) {
      setError('Elige el PDF de aventura y el PDF de estadísticas.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      setProgress('Leyendo la aventura…');
      const adventure = await extractPdfText(adventureFile, (page, total) => setProgress(`Aventura: página ${page} de ${total}…`));
      setProgress('Leyendo estadísticas…');
      const stats = await extractPdfText(statsFile, (page, total) => setProgress(`Estadísticas: página ${page} de ${total}…`));
      const guide = buildAdventureDmGuide(adventure.text, stats.text, null, adventure.pageTexts);
      if (!guide.scenes.length) throw new Error('No se encontraron escenas. Comprueba que el PDF de aventura tenga texto seleccionable.');
      if (!guide.statBlocks.length) throw new Error('No se encontraron fichas. Comprueba que el PDF de estadísticas tenga texto seleccionable.');
      const id = typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `adventure-${Date.now()}`;
      const record = {
        id,
        campaignId,
        kind: 'adventure-guide',
        name: guide.title || adventureFile.name,
        adventureName: adventureFile.name,
        statsName: statsFile.name,
        size: adventureFile.size + statsFile.size,
        pages: adventure.pages + stats.pages,
        importedAt: new Date().toISOString(),
        sections: formatCampaignSections(adventure.text).sections,
        guide,
        adventureBlob: adventureFile,
        statsBlob: statsFile,
      };
      await savePdfFile(record);
      onChange([...pdfs, {
        id,
        kind: record.kind,
        name: record.name,
        adventureName: record.adventureName,
        statsName: record.statsName,
        size: record.size,
        pages: record.pages,
        importedAt: record.importedAt,
        sectionCount: record.sections.length,
        sceneCount: guide.scenes.length,
        statCount: guide.statBlocks.length,
      }]);
      setAdventureFile(null);
      setStatsFile(null);
      toast?.(`Aventura preparada: ${guide.scenes.length} escenas y ${guide.statBlocks.length} bloques`, 'gold');
    } catch (err) {
      setError(err?.message || 'No se pudo preparar la aventura.');
    } finally {
      setBusy(false);
      setProgress('');
    }
  };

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
        <h2 className="epic-heading text-title-md text-accent-gold">PDFs de campaña</h2>
        <p className="text-body-sm text-text-secondary">
          Subí un PDF y la app lo ordena en secciones: títulos, escenas, PNJ y recompensas. El archivo queda guardado en este dispositivo.
        </p>
      </div>

      <div className="rounded-lg border border-accent-gold/25 bg-surface-2/50 p-md">
        <div className="flex items-start gap-sm">
          <Icon name="menu_book" size={20} className="mt-0.5 shrink-0 text-accent-gold" />
          <div>
            <h3 className="epic-heading text-title-md text-text-primary">Biblioteca de campaña</h3>
            <p className="mt-1 text-body-sm text-text-secondary">PDFs ya pasados por el formateador. Agrégalos a esta campaña para leer sus secciones o dirigir sus escenas.</p>
          </div>
        </div>
        <div className="mt-sm flex max-h-80 flex-col gap-sm overflow-y-auto pr-xs">
          {BUILTIN_KIND_GROUPS.map(([kind, label]) => {
            const books = BUILTIN_PDFS.filter((book) => book.kind === kind);
            if (!books.length) return null;
            return (
              <div key={kind}>
                <p className="text-label-sm font-semibold text-text-muted">{label}</p>
                <ul className="mt-xs grid grid-cols-1 gap-xs sm:grid-cols-2">
                  {books.map((book) => {
                    const added = pdfs.some((pdf) => pdf.id === builtinPdfId(book.id));
                    return (
                      <li key={book.id} className="flex items-start justify-between gap-sm rounded border-subtle bg-surface-1 p-sm">
                        <div className="min-w-0">
                          <p className="text-body-sm font-semibold text-text-primary">{book.name}</p>
                          <p className="text-label-sm text-text-muted">
                            {[book.theme, `${book.pages} pág.`, `${book.sectionCount} secciones`, book.sceneCount ? `${book.sceneCount} escenas` : '', book.excerpt ? 'extracto' : '']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addBuiltinPdf(book)}
                          disabled={added}
                          className="min-h-11 shrink-0 rounded border border-accent-gold/40 px-sm text-label-sm font-semibold text-accent-gold hover:bg-surface-hover disabled:border-subtle disabled:text-text-muted"
                        >
                          {added ? 'En la campaña' : 'Agregar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-accent-gold/35 bg-surface-2/65 p-md">
        <div className="flex items-start gap-sm">
          <Icon name="auto_stories" size={20} className="mt-0.5 shrink-0 text-accent-gold" />
          <div>
            <h3 className="epic-heading text-title-md text-text-primary">Preparar aventura para dirigir</h3>
            <p className="mt-1 text-body-sm text-text-secondary">Carga el PDF narrativo y el de estadísticas. La app los une en una escaleta con escenas y referencias de combate para la mesa.</p>
          </div>
        </div>
        <div className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2">
          {[
            ['Aventura narrativa', adventureFile, adventureRef, setAdventureFile],
            ['Estadísticas y encuentros', statsFile, statsRef, setStatsFile],
          ].map(([label, file, ref, setFile]) => (
            <div key={label} className="rounded bg-surface-1 p-sm">
              <p className="text-label-sm font-semibold text-text-primary">{label}</p>
              <p className="mt-0.5 truncate text-label-sm text-text-muted">{file?.name || 'Aún no seleccionado'}</p>
              <input ref={ref} type="file" accept="application/pdf,.pdf" aria-label={label} disabled={busy} onChange={(event) => chooseAdventureFile(event, setFile)} className="sr-only" />
              <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="mt-sm min-h-11 rounded border border-outline/50 px-sm text-label-sm font-semibold text-accent-gold hover:border-accent-gold/60 disabled:opacity-60">
                {file ? 'Cambiar' : 'Elegir'} PDF de {ref === adventureRef ? 'aventura' : 'estadísticas'}
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={importAdventurePair} disabled={busy || !adventureFile || !statsFile} className="mt-sm inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-60">
          <Icon name="auto_fix_high" size={18} />
          {busy ? 'Preparando aventura…' : 'Interpretar y preparar aventura'}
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
          disabled={busy}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-60"
        >
          <Icon name="upload_file" size={18} />
          {busy ? 'Leyendo PDF…' : 'Elegir PDF'}
        </button>
        {progress && <span className="text-label-sm text-text-secondary">{progress}</span>}
      </div>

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
                    {!pdf.builtin && <button type="button" className="min-h-11 px-sm text-label-sm text-text-secondary" onClick={() => openPdf(pdf.id, true)}>Abrir estadísticas</button>}
                    <button type="button" className="min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold" onClick={() => onDirect(pdf.id)}>Dirigir aventura</button>
                  </>}
                  <button
                    type="button"
                    onClick={() => removePdf(pdf.id)}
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
                      <p className="mt-xs text-body-sm text-text-secondary">Revisa cada extracto antes de compartirlo. Puede contener secretos del DM.</p>
                      <div className="mt-sm flex flex-col gap-xs">
                        {guide.scenes.map((scene, index) => (
                          <details key={scene.id} className="rounded bg-surface-2 px-sm">
                            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-text-primary">
                              <span className="truncate">{index + 1}. {scene.title}</span><Icon name="expand_more" size={18} className="shrink-0 text-text-secondary" />
                            </summary>
                            <div className="pb-sm text-body-sm text-text-secondary">
                              {(scene.passages || [scene.narration]).map((part, i) => <p key={i} className="mb-sm">{part}</p>)}
                              {!!scene.notes.length && <strong>Notas del DM</strong>}
                              {scene.notes.map((note, noteIndex) => <p key={noteIndex} className="mt-xs">{note}</p>)}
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
