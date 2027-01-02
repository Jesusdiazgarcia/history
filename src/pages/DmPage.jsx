import { LifeFill } from '../components/GameArt';
import Camp from '../components/Camp';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useReturn, useVisitState } from '../utils/navigation';
import { isDmArea, readDmArea, rememberDmArea, resolveDmArea } from '../utils/dmNavigation';
import Icon from '../components/Icon';
import ArmorShield from '../components/ArmorShield';
import CampaignPdfPanel from '../components/CampaignPdfPanel';
import CampaignReader from '../components/CampaignReader';
import AppSelect from '../components/AppSelect';
import { CharacterRequests, RemoveParticipant } from '../components/CampaignAccess';
import ConfirmDialog from '../components/ConfirmDialog';
import { chapterStarts, directorLibrary, moduleStory, moveReading, readingPosition } from '../utils/campaignReading';
import SyncConflictReview from '../components/SyncConflictReview';
import { getCampaignGuide } from '../utils/pdfStore';
import { indexSceneLinks } from '../utils/sceneLinks';
import { SceneMusic } from '../components/Atmosphere';
import DynamicAmbienceControl from '../components/DynamicAmbienceControl';
import ScenePaths, { PrepareCreature } from '../components/ScenePaths';
import MechanicHelp from '../components/MechanicHelp';
import { groupStatBlocks } from '../utils/pdfText';
import RulesModal from '../components/RulesModal';
import DmToolsPanel from '../components/DmToolsPanel';
import EmptyState from '../components/EmptyState';
import CampaignModuleLoadDialog from '../components/CampaignModuleLoadDialog';
import CampaignInviteShareButton from '../components/CampaignInviteShareButton';
import CampaignSharingStatus, { CampaignSyncBadge } from '../components/CampaignSharingStatus';
import RarityBadge from '../components/RarityBadge';
import NarrativeConsequences from '../components/NarrativeConsequences';
import SessionWrapUpPreview from '../components/SessionWrapUpPreview';
import { useGame } from '../context/GameContext';
import { getProfileInitials, PROFILE_AVATARS } from '../utils/userProfile';
import { CAMPAIGN_MODULES, SRD_MONSTERS } from '../data/dndData';
import { BUILTIN_CAMPAIGN_MODULES, BUILTIN_PDFS } from '../data/builtinCampaigns';
import { buildBuiltinLibraryEntry } from '../utils/campaignLibrary';
import { countPlayerPollVotes, normalizePlayerPoll, revealPendingClue } from '../utils/sessionBoard';
import { analyzeSessionWrapUp } from '../utils/sessionWrapUp';
import { applyReward, splitRewards } from '../utils/encounterRewards';
import { buildSessionContinuityNotices, buildSessionResumeBrief } from '../utils/sessionContinuity';
import { appendCampaignActivity, assignLootOffer } from '../utils/campaignInteractions';
import { clearTableCall as removeTableCall, normalizeTableCalls, tableCallLabel } from '../utils/tableCalls';
import { buildCampaignModuleLoadPatch, buildChapterSessionPrepPatch } from '../utils/campaignModuleLoad';
import { reconcileDmTopics, splitDmTopics } from '../utils/dmTopicState';
import { applyNarrativeConsequence } from '../utils/narrativeConsequences';
import { readImageFile } from '../utils/imageFile';
import { latestEncounterForScene, normalizeSceneStatus, sceneStatusLabel } from '../utils/sceneProgress';
import { areSyncValuesEqual, formatLastSyncedAt, getSyncStatusLabel } from '../utils/syncStatus';
import campaignBanner from '../assets/art/campaign-banner.jpg';
import './DmPage.css';
import {
  hpPct,
  hpTextClass,
  hpBarClass,
  signed,
  passivePerception,
  passiveInvestigation,
  passiveInsight,
  effectiveSpeedMeters,
  effectiveCurrentHp,
  effectiveMaxHp,
  applyCharacterDamage,
  endConcentration,
  healCharacter,
  effectiveRollMode,
  effectiveD20Total,
  saveTotal,
} from '../utils/character';

const CAMPAIGN_OPTIONS = [...CAMPAIGN_MODULES, ...BUILTIN_CAMPAIGN_MODULES];

function DirectorExperienceAward({ heroes, onAward }) {
  const [amount, setAmount] = useState('');
  const total = Number(amount);
  const valid = Number.isSafeInteger(total) && total > 0 && heroes.length > 0;
  const submit = event => {
    event.preventDefault();
    if (!valid) return;
    onAward(total);
    setAmount('');
  };
  return (
    <form onSubmit={submit} className="mb-md rounded-lg border border-accent-gold/35 bg-surface-1 p-md">
      <div className="flex flex-col gap-sm sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="epic-heading text-title-md text-accent-gold">Repartir experiencia</h2>
          <p className="mt-xs text-label-sm text-text-secondary">
            Los PX se distribuyen entre los {heroes.length} personajes presentes en la sesión.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-sm">
          <label className="flex min-w-36 flex-col gap-1 text-label-sm text-text-secondary">
            PX totales
            <input type="number" min="1" max="999999999" step="1" inputMode="numeric"
              value={amount} onChange={event => setAmount(event.target.value)}
              className="min-h-11 rounded border-subtle bg-surface-2 px-sm text-text-primary tabular-data"
              aria-label="Puntos de experiencia totales para repartir" />
          </label>
          <button type="submit" disabled={!valid}
            className="min-h-11 rounded bg-accent-gold px-md font-semibold text-on-accent-gold enabled:hover:brightness-110 disabled:opacity-50">
            Repartir PX
          </button>
        </div>
      </div>
    </form>
  );
}

const DEFAULT_TOPICS = {
  quests: [],
  npcs: [],
  places: [],
  sessionArchives: [],
  attendance: {},
  sessionPrep: {
    hook: '',
    startingPlace: '',
    obstacle: '',
    ally: '',
    climax: '',
    nextLead: '',
    campaignGuide: null,
  },
  playerRecap: {
    summary: '',
    sessionTitle: '',
    rewards: '',
    objective: '',
    nextLead: '',
    knownNames: '',
  },
  playerQuests: [],
  playerNpcs: [],
  publishedRecaps: [],
  campaignDecisions: [],
  worldConsequences: [],
  narrativeConsequences: [],
  playerBoard: {
    objectives: [],
    clues: [],
    sceneTitle: '',
    sceneText: '',
    sceneId: '',
  },
  session: {
    status: 'idle',
    id: '',
    title: '',
    startedAt: '',
    endedAt: '',
    attendees: [],
    sceneTitle: '',
    openingScene: '',
    objective: '',
    objectives: [],
    clues: [],
    npcNotes: [],
    nextEncounter: '',
    clock: 0,
  },
};

const DM_AREAS = [
  { key: 'preparar', label: 'Preparar', description: 'Aventura y sesión', icon: 'edit_note' },
  { key: 'director', label: 'Narrar', description: 'Narración y decisiones', icon: 'theater_comedy' },
  { key: 'mesa', label: 'Grupo', description: 'Asistencia y recursos', icon: 'groups' },
];

const normalizeLines = (value) =>
  Array.isArray(value) ? value.filter((line) => typeof line === 'string') : [];

const normalizeTopics = (parsed) => ({
  ...DEFAULT_TOPICS,
  ...parsed,
  session: { ...DEFAULT_TOPICS.session, ...(parsed?.session || {}) },
  sessionPrep: { ...DEFAULT_TOPICS.sessionPrep, ...(parsed?.sessionPrep || {}) },
  playerRecap: { ...DEFAULT_TOPICS.playerRecap, ...(parsed?.playerRecap || {}) },
  playerQuests: Array.isArray(parsed?.playerQuests) ? parsed.playerQuests : [],
  playerNpcs: Array.isArray(parsed?.playerNpcs) ? parsed.playerNpcs : [],
  publishedRecaps: Array.isArray(parsed?.publishedRecaps) ? parsed.publishedRecaps : [],
  campaignDecisions: Array.isArray(parsed?.campaignDecisions) ? parsed.campaignDecisions : [],
  worldConsequences: Array.isArray(parsed?.worldConsequences) ? parsed.worldConsequences : [],
  narrativeConsequences: Array.isArray(parsed?.narrativeConsequences) ? parsed.narrativeConsequences : [],
  playerBoard: {
    ...DEFAULT_TOPICS.playerBoard,
    ...(parsed?.playerBoard || {}),
    objectives: normalizeLines(parsed?.playerBoard?.objectives),
    clues: normalizeLines(parsed?.playerBoard?.clues),
  },
  attendance: { ...DEFAULT_TOPICS.attendance, ...(parsed?.attendance || {}) },
});

const loadTopics = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed && typeof parsed === 'object'
      ? normalizeTopics(parsed)
      : DEFAULT_TOPICS;
  } catch {
    return DEFAULT_TOPICS;
  }
};

const loadDeferredTopics = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(`${key}-pending-sync`) || 'null');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { status: 'pending', base: parsed.pendingVersion === 2 ? normalizeTopics(parsed.base) : null,
          value: normalizeTopics(parsed.pendingVersion === 2 ? parsed.value : parsed) }
      : null;
  } catch (error) {
    console.error('No se pudieron recuperar los cambios de campaña pendientes.', error);
    return null;
  }
};

function DirectorMode({
  readingOnly = false,
  book,
  campaignGuide,
  topics,
  heroes,
  loot,
  onReviewEncounter,
  encounterResults = [],
  sessionPrep,
  prepClues,
  activeLiveTurn,
  liveTable,
  decisionDraft,
  setDecisionDraft,
  library,
  onDirect,
  onSave,
  onClear,
  onPublishScene,
  onRevealClue,
  onAddDecision,
  onOpenCombat,
  onOpenProjector,
}) {
  const director = topics.director || {};
  const bookId = book?.id;
  const [source, setSource] = useState(() => {
    if (!book?.module) return null;
    const guide = moduleStory(campaignGuide, bookId);
    return { ...guide, links: indexSceneLinks(guide, [], SRD_MONSTERS) };
  });
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!bookId || book?.module) return;
    let active = true;
    let pdfUrl;
    getCampaignGuide(bookId).then(record => {
      if (!active) return;
      if (!record?.guide?.scenes?.length) return setSource(false);
      const guide = { ...record.guide, statBlocks: groupStatBlocks(record.guide.statBlocks || []) };
      const links = indexSceneLinks(guide, record.sections, SRD_MONSTERS);
      if (record.adventureBlob) pdfUrl = URL.createObjectURL(record.adventureBlob);
      const sections = record.sections || [];
      const starts = book?.builtin ? chapterStarts(guide.scenes, sections) : null;
      setSource({ ...guide, links, pdfUrl, sections, starts });
    }).catch(() => { if (active) setSource(false); });
    return () => {
      active = false;
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [bookId, book?.module, book?.builtin]);
  if (book && !source) return (
    <section id="director-mode-title" className="director-mode">
      {source === null ? 'Cargando aventura…' : book.builtin
        ? 'No se pudo abrir el libro. Comprueba la conexión y vuelve a abrir Director.'
        : 'No se pudo leer la guía. Ábrela en el dispositivo donde la importaste.'}
      {source === false && <button className="action-button action-button--quiet director-mode__quiet-action" onClick={() => onDirect('')}>Volver al modo manual</button>}
    </section>
  );
  const scenes = source?.scenes || [];
  const index = readingPosition(director, bookId, scenes);
  const scene = scenes[index];
  const reader = scene && <CampaignReader {...{ source, book, index, director, onSave }} />;
  if (readingOnly) return reader || null;
  const board = topics.playerBoard;
  const sceneId = scene ? book.id + '/' + scene.id : 'manual-' + (topics.session.id || 'prep');
  const draft = director.drafts?.[sceneId] || {};
  const status = normalizeSceneStatus(draft.status);
  const sceneTitle = draft.title ?? (scene?.title || board.sceneTitle || topics.session.sceneTitle || sessionPrep.startingPlace || '');
  const sceneText = draft.text ?? (scene ? '' : board.sceneText || topics.session.openingScene || '');
  const note = draft.note ?? (scene ? (scene.notes || []).join('\n\n') : sessionPrep.obstacle || sessionPrep.climax || '');
  const currentSceneRef = scene ? { bookId, sceneId, title: sceneTitle } : null;
  const latestSceneEncounter = latestEncounterForScene(encounterResults, currentSceneRef);
  const edit = patch => onSave({ drafts: { ...director.drafts, [sceneId]: { ...draft, title: sceneTitle, text: sceneText, note, ...patch } } });
  const published = board.sceneId === sceneId;
  const unchanged = published && board.sceneText === sceneText && board.sceneTitle === sceneTitle;
  const stats = source?.statBlocks || [];
  const visibleClues = prepClues;

  return (
    <section className="director-mode" aria-labelledby="director-mode-title">
      <header className="director-mode__header">
        <div>
          <p className="director-mode__eyebrow"><Icon name="theater_comedy" size={16} /> Modo Director</p>
          <h2 id="director-mode-title" className="epic-heading text-title-lg text-text-primary">{book?.name || 'Dirige la escena actual'}</h2>
          <p className="text-body-sm text-text-secondary">{scene ? 'Lee a tu ritmo. Solo el texto que publiques llegará a los jugadores.' : 'Prepara una escena en privado y comparte el título y la narración cuando esté lista.'}</p>
        </div>
        <div className="director-mode__header-actions">
          <button type="button" onClick={onOpenProjector} className="action-button action-button--quiet director-mode__quiet-action"><Icon name="present_to_all" size={17} /> Proyectar mesa</button>
          {board.sceneId && <button type="button" className="action-button action-button--danger director-mode__quiet-action" onClick={() => onClear({ id: board.sceneId, title: board.sceneTitle })}>Retirar escena pública</button>}
        </div>
      </header>

      <div className="director-mode__layout">
        <aside className="director-mode__rail" aria-label="Estado de la sesión">
          <div className="director-mode__rail-head"><span>Sesión</span><strong>{topics.session?.status === 'active' ? 'En curso' : book ? 'Lista para dirigir' : 'En preparación'}</strong></div>
          <div className="p-sm text-label-sm text-text-secondary">Aventura
            <AppSelect className="mt-xs" ariaLabel="Aventura del Director" value={bookId || ''} onChange={onDirect}
              options={[{ value: '', label: 'Escena manual' }, ...library.map(item => ({ value: item.id, label: item.name }))]} />
          </div>
          {scene ? <>
            <p className="px-sm text-label-sm text-accent-gold">Escena {index + 1} de {scenes.length}</p>
            <div className="max-h-64 overflow-auto">
              {scenes.map((item, i) => (
                <button key={item.id} type="button" aria-current={i === index ? 'step' : undefined}
                  className={'director-mode__scene-status w-full text-left' + (i === index ? ' is-current' : '')}
                  onClick={() => onDirect(book.id, item.id)}>
                  <span>{i + 1}</span>
                  <span className="director-mode__scene-copy">
                    <b title={item.privateTitle || item.title}>{director.drafts?.[book.id + '/' + item.id]?.optional && '◇ '}{item.privateTitle || item.title}</b>
                    <small>{sceneStatusLabel(director.drafts?.[book.id + '/' + item.id]?.status)}</small>
                  </span>
                  {i === index && <Icon name="play_circle" size={18} />}
                </button>
              ))}
            </div>
          </> : <p className="p-sm text-body-sm text-text-secondary">{sessionPrep.nextLead || 'Importa una aventura en Preparar para navegar por sus escenas.'}</p>}
          <div className="director-mode__rail-summary"><span><Icon name="groups" size={16} /> Mesa</span><b>{topics.session?.attendees?.filter((attendee) => attendee.present).length || 0} presentes</b></div>
          <div className="director-mode__rail-summary"><span><Icon name="history" size={16} /> Decisiones</span><b>{topics.campaignDecisions?.length || 0} registradas</b></div>
          <div className="director-mode__rail-summary"><span><Icon name="alt_route" size={16} /> Consecuencias</span><b>{topics.narrativeConsequences?.length || 0} registradas</b></div>
        </aside>

        <section className="director-mode__stage">
          {reader}
          {(scene || sceneTitle.trim()) && <div className="flex flex-col gap-xs rounded-lg border border-outline/30 bg-surface-1 p-sm sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 flex-col gap-1 text-label-sm text-text-secondary sm:flex-row sm:items-center sm:gap-sm">
              <span>Progreso de esta escena</span>
              <AppSelect ariaLabel="Progreso de la escena" value={status} onChange={value => edit({
                status: value,
                ...(value === 'completed' ? { completedAt: new Date().toISOString() } : { completedAt: '' }),
              })} options={[
                { value: 'pending', label: 'Pendiente' },
                { value: 'in_progress', label: 'En curso' },
                { value: 'completed', label: 'Completada' },
              ]} className="w-full sm:w-40" />
            </div>
            {latestSceneEncounter && status !== 'completed' && <span className="text-label-sm text-text-secondary">
              Combate cerrado: {latestSceneEncounter.outcome || 'resultado guardado'}.
              <button type="button" className="ml-xs min-h-11 font-semibold text-accent-gold underline underline-offset-2"
                onClick={() => edit({ status: 'completed', completedAt: new Date().toISOString() })}>
                Marcar escena completada
              </button>
            </span>}
          </div>}
          <details key={sceneId} className="director-mode__editor" open={!scene}>
          <summary className="cursor-pointer py-sm font-semibold text-accent-gold">
            {scene ? 'Preparar texto para los jugadores' : 'Escribir escena manual'}
          </summary>
          <div className="director-mode__stage-topline">
            <span><Icon name="record_voice_over" size={17} /> Texto para narrar</span>
            <span className="flex items-center gap-xs"><span>{unchanged ? 'Publicado' : 'Borrador privado'}</span><MechanicHelp ids={['scene-visibility']} /></span>
          </div>
          <input aria-label="Título de la escena" placeholder="Nombre del lugar o de la escena" value={sceneTitle} onChange={e => edit({ title: e.target.value })} className="director-mode__title-input" />
          {scene && (scene.passages?.length || scene.narration) ? <details open className="mt-sm rounded bg-surface-1 p-sm text-body-sm">
            <summary className="cursor-pointer text-accent-gold">Extractos de la guía · selecciona qué narrar</summary>
            <div className="max-h-64 overflow-auto">
              {(scene.suggestion ? [scene.suggestion] : scene.passages?.length ? scene.passages : [scene.narration]).map((part, i) => (
                <div key={i} className="mt-sm border-b border-outline/30">
                  <p>{part}</p>
                  <button className="min-h-11 text-accent-gold" onClick={() => edit({ text: [sceneText, part].filter(Boolean).join('\n\n') })}>Añadir al borrador</button>
                </div>
              ))}
            </div>
          </details> : null}
          <textarea aria-label="Texto para jugadores" value={sceneText} onChange={e => edit({ text: e.target.value })} placeholder="Escribe lo que contarás al grupo. Este borrador solo se comparte al publicarlo…" className="director-mode__narration" rows={8} />
          <div className="director-mode__narration-actions">
            <span>{scene ? 'Revisa el borrador antes de compartirlo.' : 'Solo se comparte el título y la narración.'}</span>
            <button type="button" className="action-button action-button--primary" disabled={unchanged || !sceneText.trim() || !sceneTitle.trim()} onClick={() => {
              if (scene && !window.confirm('¿Compartir este título y texto con el grupo? Revisa que no haya secretos.\n\n' + sceneTitle + '\n\n' + sceneText)) return;
              onPublishScene({ id: sceneId, title: sceneTitle, description: sceneText });
            }}>
              <Icon name="campaign" size={16} /> {published ? 'Actualizar escena' : 'Publicar escena'}
            </button>
          </div>
          </details>
          {board.sceneTitle && <details className="text-body-sm text-text-secondary">
            <summary className="cursor-pointer py-sm">En la mesa · {board.sceneTitle}</summary>
            <p className="whitespace-pre-wrap">{board.sceneText}</p>
          </details>}

          <div className="director-mode__scene-grid">
            <article className="director-mode__private-note">
              <div><span><Icon name="lock" size={16} /> Notas privadas del DM</span></div>
              <textarea aria-label="Notas privadas de la escena" rows={5} className="mt-sm w-full rounded bg-surface-2 p-xs text-body-sm" value={note} onChange={e => edit({ note: e.target.value })} placeholder="Secretos, motivaciones y consecuencias…" />
            </article>
            <article className="director-mode__markers"><span><Icon name="bookmark" size={16} /> Pistas de la escena</span>{visibleClues.length ? <ul>{visibleClues.map((clue, index) => <li key={`${clue}-${index}`}><span>{clue}</span><button type="button" className="action-button action-button--quiet" onClick={() => onRevealClue(index)}><Icon name="campaign" size={15} /> Revelar</button></li>)}</ul> : <p>Añade pistas en la preparación de sesión para revelarlas desde aquí.</p>}</article>
          </div>
        </section>

        <aside className="director-mode__sidebar">
          <article>
            <SceneMusic />
            <div className="mt-sm"><DynamicAmbienceControl /></div>
          </article>
          {scene && <ScenePaths key={sceneId} {...{ scene, scenes, book, director, draft, edit, onDirect, onOpenCombat, heroes, loot }}
            onReviewEncounter={template => onReviewEncounter({
              ...template,
              sceneRef: { ...currentSceneRef, encounterId: template.sceneEncounterId },
            })}
            index={source.links} pdfUrl={source.pdfUrl} npcs={topics.npcs}
            text={[sceneTitle, sceneText, note, ...(scene.passages || [scene.narration])].join('\n')} />}
          {!!stats.length && <article>
            <h3 className="epic-heading text-accent-gold">Estadísticas · {stats.length}</h3>
            {source.encounterNotes && <details className="text-body-sm">
              <summary className="cursor-pointer py-sm">Preparación de encuentros</summary>
              <p className="max-h-64 overflow-auto whitespace-pre-wrap">{source.encounterNotes}</p>
            </details>}
            <input type="search" aria-label="Buscar ficha" className="my-sm w-full rounded bg-surface-1 p-xs text-body-sm" placeholder="Buscar ficha…" value={query} onChange={e => setQuery(e.target.value)} />
            <div className="max-h-80 overflow-auto text-body-sm">
              {stats.filter(block => block.title.toLowerCase().includes(query.trim().toLowerCase())).map(block =>
                <details key={block.id}><summary className="cursor-pointer py-sm">{block.title}</summary>
                  {block.details.map((item, i) => <p key={i} className="mb-xs text-text-secondary">{item}</p>)}
                  <PrepareCreature block={block} onOpenCombat={onOpenCombat} />
                </details>)}
            </div>
          </article>}
          <article className="director-mode__encounter"><div><span><Icon name="swords" size={17} /> Combate</span><Icon name="bolt" size={17} /></div><h3>{activeLiveTurn ? 'Encuentro en curso' : 'Encuentro listo cuando lo necesites'}</h3><p>{activeLiveTurn ? `Ronda ${liveTable?.round || 1} · turno de ${activeLiveTurn.name}` : 'Abre el tablero táctico sin perder el contexto de la escena.'}</p><button type="button" className="action-button action-button--primary" onClick={() => onOpenCombat()}><Icon name="play_arrow" size={16} /> {activeLiveTurn ? 'Volver al combate' : 'Abrir combate'}</button></article>
          <article className="director-mode__decision"><span><Icon name="history" size={16} /> Registrar decisión</span><form onSubmit={onAddDecision}><input value={decisionDraft} onChange={(event) => setDecisionDraft(event.target.value)} placeholder="Ej. El grupo confía en Noke" aria-label="Nueva decisión de la mesa" /><button type="submit" disabled={!decisionDraft.trim()} className="action-button action-button--quiet"><Icon name="add" size={17} /> Añadir a la crónica</button></form>{topics.campaignDecisions?.slice(0, 2).map((decision) => <p key={decision.id}><Icon name="check" size={14} /> {decision.text}</p>)}</article>
        </aside>
      </div>
    </section>
  );
}

function CampaignPrepBoard({
  campaignCover,
  campaignName,
  startingPlace,
  hook,
  places,
  npcs,
  clues,
  onSelectTab,
}) {
  const place = places[0];
  const npc = npcs[0];
  const clue = clues[0];

  return (
    <section className="dm-prep-board" aria-labelledby="dm-prep-board-title">
      <div className="flex flex-col gap-xs sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="dm-prep-board-title" className="epic-heading text-title-md text-accent-gold">
            Tablero de campaña
          </h2>
          <p className="text-body-sm text-text-secondary">
            Lugares, personajes y pistas en un vistazo.
          </p>
        </div>
        <span className="inline-flex items-center gap-xs self-start rounded-full bg-surface-2 px-sm py-xs text-label-sm text-text-secondary sm:self-auto">
          <Icon name="auto_awesome" size={15} className="text-accent-gold" />
          Preparación del DM
        </span>
      </div>

      <article className="dm-prep-board__scene">
        <div className="dm-prep-board__cover">
          <img
            src={campaignCover}
            alt={`Portada de ${campaignName || 'la campaña'}`}
            loading="lazy"
          />
        </div>
        <div className="dm-prep-board__scene-copy">
          <span className="dm-prep-board__scene-mark" aria-hidden="true">
            <Icon name="explore" size={20} />
          </span>
          <p className="text-label-sm font-semibold text-accent-gold">Escena de apertura</p>
          <h3 className="epic-heading text-title-md text-text-primary">
            {startingPlace || 'Lugar inicial pendiente'}
          </h3>
          <p className="mt-xs text-body-sm text-text-secondary">
            {hook || 'Añade un gancho y un lugar para preparar el inicio de la sesión.'}
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('session')}
            className="dm-prep-board__scene-action"
          >
            <Icon name="edit_note" size={17} />
            Preparar escena
          </button>
        </div>
      </article>

      <div className="dm-prep-board__resources" aria-label="Recursos recientes">
        <button
          type="button"
          onClick={() => onSelectTab('places')}
          aria-label={`Ver lugares, ${places.length} registrados`}
          className="dm-prep-board__resource"
        >
          <span className={`dm-prep-board__resource-art ${place?.image ? '' : 'dm-prep-board__resource-art--map'}`}>
            {place?.image ? (
              <img src={place.image} alt="" loading="lazy" />
            ) : (
              <Icon name="map" size={23} />
            )}
          </span>
          <span className="dm-prep-board__resource-copy">
            <span className="text-label-sm text-text-muted">Lugares</span>
            <strong>{place?.name || 'Sin lugares guardados'}</strong>
            <span>
              {places.length
                ? `${places.length} ${places.length === 1 ? 'lugar' : 'lugares'} registrados`
                : 'Añade una ubicación o imagen'}
            </span>
          </span>
          <Icon name="chevron_right" size={18} className="dm-prep-board__resource-arrow" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('npcs')}
          aria-label={`Ver PNJ, ${npcs.length} registrados`}
          className="dm-prep-board__resource"
        >
          <span className="dm-prep-board__resource-art dm-prep-board__resource-art--portrait">
            {npc?.portrait ? (
              <img src={npc.portrait} alt="" loading="lazy" />
            ) : (
              <Icon name="person" size={23} />
            )}
          </span>
          <span className="dm-prep-board__resource-copy">
            <span className="text-label-sm text-text-muted">Personajes</span>
            <strong>{npc?.name || 'Sin PNJ registrados'}</strong>
            <span>
              {npcs.length
                ? `${npcs.length} ${npcs.length === 1 ? 'personaje' : 'personajes'} en el archivo`
                : 'Añade retratos y notas privadas'}
            </span>
          </span>
          <Icon name="chevron_right" size={18} className="dm-prep-board__resource-arrow" />
        </button>

        <button
          type="button"
          onClick={() => onSelectTab('session')}
          aria-label={`Ver pistas pendientes, ${clues.length} registradas`}
          className="dm-prep-board__resource"
        >
          <span className="dm-prep-board__resource-art dm-prep-board__resource-art--clue">
            <Icon name="description" size={23} />
          </span>
          <span className="dm-prep-board__resource-copy">
            <span className="text-label-sm text-text-muted">Pistas pendientes</span>
            <strong className="dm-prep-board__resource-title">
              {clue || 'Sin pistas apuntadas'}
            </strong>
            <span>
              {clues.length
                ? `${clues.length} ${clues.length === 1 ? 'pista' : 'pistas'} en la sesión`
                : 'Anota hallazgos para retomarlos'}
            </span>
          </span>
          <Icon name="chevron_right" size={18} className="dm-prep-board__resource-arrow" />
        </button>
      </div>
    </section>
  );
}

export default function DmPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const goBack = useReturn();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTool = searchParams.get('tool');
  const {
    characters,
    updateCharacter,
    activeCampaign,
    onlineUsers,
    listCampaignParticipants,
    subscribeCampaignCharacterAssignments,
    assignCampaignCharacter,
    releaseCampaignCharacterAssignment,
    toast,
    onlineCount,
    isCloudSync,
    syncStatus,
    lastSyncedAt,
    isCampaignLoading,
    campaignState,
    updateCampaignState,
    privateCampaignState,
    updatePrivateCampaignState,
    requestDiceRoll,
    accountPreferences, accountPreferencesStatus, updateAccountPreferences, isPermanentAccount,
  } = useGame();
  const [participantRoster, setParticipantRoster] = useState({ campaignId: '', status: 'idle', participants: [], assignments: [], assignmentsStatus: 'idle', assignmentsError: '', error: '' });
  const connectedParticipants = onlineUsers?.slice().sort().join(',') || '';
  const [participantRosterRetry, setParticipantRosterRetry] = useState(0);
  const [assignmentDrafts, setAssignmentDrafts] = useState({});
  const [assignmentBusyKey, setAssignmentBusyKey] = useState('');
  const [assignmentFeedback, setAssignmentFeedback] = useState('');
  const [assignmentConfirmation, setAssignmentConfirmation] = useState(null);
  const topicsKey = `dd5e-dm-topics-${activeCampaign?.id || 'baldur'}`;
  const syncLabel = getSyncStatusLabel(syncStatus, onlineCount, lastSyncedAt);
  const lastSyncedLabel = formatLastSyncedAt(lastSyncedAt);
  const syncTitle = lastSyncedLabel
    ? `Última sincronización: ${lastSyncedLabel} · ${onlineCount} en línea`
    : 'Esta campaña todavía no se ha sincronizado';

  const [topicsByCampaign, setTopicsByCampaign] = useState(() => ({
    [topicsKey]: loadTopics(topicsKey),
  }));
  const localTopics = topicsByCampaign[topicsKey] || loadTopics(topicsKey);
  const [deferredTopicsByCampaign, setDeferredTopicsByCampaign] = useState(() => {
    const pending = loadDeferredTopics(topicsKey);
    return pending ? { [topicsKey]: pending } : {};
  });
  const deferredEntry = deferredTopicsByCampaign[topicsKey];
  const savedPrivateTopics = privateCampaignState.dmTopics;
  const remoteTopics = normalizeTopics({
    ...(savedPrivateTopics && Object.keys(savedPrivateTopics).length ? savedPrivateTopics : deferredEntry?.base || localTopics),
    ...campaignState.playerInfo,
  });
  const reconciliation = reconcileDmTopics(deferredEntry, remoteTopics);
  const [topicReview, setTopicReview] = useState(null);
  const topics = reconciliation.value;
  const hasConflict = reconciliation.conflicts.length > 0;
  const setTopics = (updater, { resolve = false, privateOnly = false } = {}) => {
    const previous = topics;
    const next = normalizeTopics(typeof updater === 'function' ? updater(previous) : updater);
    setTopicsByCampaign((current) => ({ ...current, [topicsKey]: next }));
    if ((isCloudSync && syncStatus === 'syncing') || (hasConflict && !resolve)) {
      const base = hasConflict && !resolve ? deferredEntry.base : remoteTopics;
      const pending = { base, value: next, status: 'pending' };
      try {
        localStorage.setItem(`${topicsKey}-pending-sync`, JSON.stringify(base ? { pendingVersion: 2, base, value: next } : next));
      } catch (error) {
        console.error('No se pudieron guardar localmente los cambios pendientes del DM.', error);
      }
      setDeferredTopicsByCampaign((current) => ({
        ...current,
        [topicsKey]: pending,
      }));
    } else {
      const { privateTopics: nextPrivateTopics, publicTopics } = splitDmTopics(next);
      updatePrivateCampaignState({ dmTopics: nextPrivateTopics });
      if (!privateOnly || deferredEntry?.status === 'pending') updateCampaignState((current) => ({
        playerInfo: { ...(current.playerInfo || {}), ...publicTopics },
      }));
      setDeferredTopicsByCampaign((current) => {
        if (!Object.prototype.hasOwnProperty.call(current, topicsKey)) return current;
        const nextState = { ...current };
        delete nextState[topicsKey];
        return nextState;
      });
      try {
        localStorage.removeItem(`${topicsKey}-pending-sync`);
      } catch (error) {
        console.error('No se pudo limpiar la copia local de cambios pendientes del DM.', error);
      }
    }
  };
  const [tab, setTab] = useVisitState('dmTab', 'quests');
  const campaignId = activeCampaign?.id;
  const requestedArea = searchParams.get('area');
  const [dmArea, setDmAreaState] = useVisitState(
    'dmArea',
    () => resolveDmArea(searchParams, campaignId, accountPreferences?.last_views?.[campaignId]),
    true,
  );
  const areaInteraction = useRef({ key: location.key, changed: false });
  if (areaInteraction.current.key !== location.key) {
    areaInteraction.current = { key: location.key, changed: false };
  }
  const setDmArea = useCallback((area) => {
    if (!isDmArea(area)) return;
    areaInteraction.current.changed = true;
    setDmAreaState(area);
    rememberDmArea(campaignId, area);
    if (searchParams.get('area') !== area) {
      const next = new URLSearchParams(searchParams);
      next.set('area', area);
      setSearchParams(next, { replace: true });
    }
  }, [campaignId, searchParams, setSearchParams, setDmAreaState]);
  useEffect(() => {
    if (isDmArea(requestedArea) || !isPermanentAccount || activeCampaign?.role !== 'owner' ||
      accountPreferencesStatus !== 'ready' || areaInteraction.current.changed || readDmArea(campaignId)) return;
    const savedArea = accountPreferences?.last_views?.[campaignId];
    if (!isDmArea(savedArea) || savedArea === dmArea) return;
    setDmAreaState(savedArea);
    rememberDmArea(campaignId, savedArea);
    const next = new URLSearchParams(searchParams);
    next.set('area', savedArea);
    setSearchParams(next, { replace: true });
  }, [requestedArea, isPermanentAccount, activeCampaign?.role, accountPreferencesStatus,
    accountPreferences, campaignId, dmArea, searchParams, setSearchParams, setDmAreaState]);
  useEffect(() => {
    if (!isDmArea(dmArea) || !campaignId) return;
    rememberDmArea(campaignId, dmArea);
    if (!isPermanentAccount || activeCampaign?.role !== 'owner' || accountPreferencesStatus !== 'ready' ||
      accountPreferences?.last_views?.[campaignId] === dmArea) return;
    const timer=setTimeout(()=>updateAccountPreferences({last_views:{...accountPreferences?.last_views,[campaignId]:dmArea}}),400);
    return ()=>clearTimeout(timer);
  }, [isPermanentAccount, activeCampaign?.role, accountPreferencesStatus, accountPreferences, campaignId, dmArea, updateAccountPreferences]);
  useEffect(() => {
    if (!activeCampaign?.isRemote || activeCampaign.role !== 'owner') return undefined;
    let cancelled = false;
    const campaignId = activeCampaign.id;
    listCampaignParticipants(campaignId).then((result) => {
      if (cancelled) return;
      setParticipantRoster(result.ok
        ? {
            campaignId,
            status: 'ready',
            participants: result.participants,
            assignments: result.assignments || [],
            assignmentsStatus: result.assignmentsStatus || 'unavailable',
            assignmentsError: result.assignmentsError || '',
            error: '',
          }
        : { campaignId, status: 'error', participants: [], assignments: [], assignmentsStatus: 'error', assignmentsError: '', error: result.error });
    }).catch(() => {
      if (!cancelled) setParticipantRoster({
        campaignId,
        status: 'error',
        participants: [],
        assignments: [],
        assignmentsStatus: 'error',
        assignmentsError: '',
        error: 'No se pudo consultar a los integrantes. Vuelve a intentarlo.',
      });
    });
    return () => { cancelled = true; };
  }, [activeCampaign?.id, activeCampaign?.isRemote, activeCampaign?.role, listCampaignParticipants, participantRosterRetry, connectedParticipants]);
  useEffect(() => {
    if (!activeCampaign?.isRemote || activeCampaign.role !== 'owner') return undefined;
    return subscribeCampaignCharacterAssignments(activeCampaign.id, () => {
      setParticipantRosterRetry((current) => current + 1);
    }) || undefined;
  }, [activeCampaign?.id, activeCampaign?.isRemote, activeCampaign?.role, subscribeCampaignCharacterAssignments]);
  const reloadParticipantRoster = () => {
    setParticipantRoster((current) => ({ ...current, status: 'loading' }));
    setParticipantRosterRetry((current) => current + 1);
  };
  const assignParticipantCharacter = async (participantId, characterIdOverride, confirmed = false) => {
    const characterId = characterIdOverride || assignmentDrafts[participantId];
    if (!characterId || !activeCampaign?.id || assignmentBusyKey) return;
    const existingAssignment = participantRoster.assignments.find((entry) => entry.character_id === characterId);
    if (existingAssignment && existingAssignment.user_id !== participantId && !confirmed) {
      const previousOwner = participantRoster.participants.find((participant) => participant.user_id === existingAssignment.user_id);
      const nextOwner = participantRoster.participants.find((participant) => participant.user_id === participantId);
      setAssignmentConfirmation({
        action: 'reassign',
        characterId,
        participantId,
        characterName: characters.find((character) => character.id === characterId)?.name || 'esta ficha',
        previousOwner: previousOwner?.display_name || 'otro integrante',
        nextOwner: nextOwner?.display_name || 'el integrante seleccionado',
      });
      return;
    }
    setAssignmentBusyKey(participantId);
    setAssignmentFeedback('');
    try {
      const result = await assignCampaignCharacter({
        campaignId: activeCampaign.id,
        characterId,
        userId: participantId,
      });
      if (!result.ok) {
        setAssignmentFeedback(result.error);
        return;
      }
      setAssignmentDrafts((current) => ({ ...current, [participantId]: '' }));
      setAssignmentFeedback('Ficha asignada.');
      reloadParticipantRoster();
    } finally {
      setAssignmentBusyKey('');
    }
  };
  const releaseParticipantCharacter = async (characterId, confirmed = false) => {
    if (!activeCampaign?.id || assignmentBusyKey) return;
    const currentAssignment = participantRoster.assignments.find((entry) => entry.character_id === characterId);
    const assignedOwner = participantRoster.participants.find((participant) => participant.user_id === currentAssignment?.user_id);
    if (currentAssignment && !confirmed) {
      setAssignmentConfirmation({
        action: 'release',
        characterId,
        characterName: characters.find((character) => character.id === characterId)?.name || 'esta ficha',
        previousOwner: assignedOwner?.display_name || 'el integrante asignado',
      });
      return;
    }
    setAssignmentBusyKey(characterId);
    setAssignmentFeedback('');
    try {
      const result = await releaseCampaignCharacterAssignment({
        campaignId: activeCampaign.id,
        characterId,
      });
      if (!result.ok) {
        setAssignmentFeedback(result.error);
        return;
      }
      setAssignmentFeedback(result.released ? 'Asignación liberada.' : 'La ficha ya estaba libre.');
      reloadParticipantRoster();
    } finally {
      setAssignmentBusyKey('');
    }
  };
  const saveDirector = patch => setTopics(current => ({
    ...current, director: { ...current.director, ...patch },
  }), { privateOnly: true });
  const openDirector = () => {
    setDmArea('director');
    window.requestAnimationFrame(() => document.querySelector('.director-mode')?.scrollIntoView({ block: 'start' }));
  };
  const direct = (bookId, sceneId) => {
    saveDirector(sceneId ? moveReading(topics.director || {}, bookId, sceneId) : { bookId });
    openDirector();
  };
  const [sessionFocus, setSessionFocus] = useState(false);
  const [prepStep, setPrepStep] = useState(0);
  const [sessionText, setSessionText] = useState({ objective: '', clue: '', npc: '' });
  const [pollForm, setPollForm] = useState({ question: '', options: '' });
  const [sessionArchiveForm, setSessionArchiveForm] = useState({
    title: '',
    summary: '',
    decisions: '',
    rewards: '',
    pending: '',
    attendance: '',
  });
  const [shareDraft, setShareDraft] = useState('');
  const [wrapUpAnalysis, setWrapUpAnalysis] = useState(null);
  const [moduleFilter, setModuleFilter] = useState('recommended');
  const [campaignModuleToLoad, setCampaignModuleToLoad] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesQuery, setRulesQuery] = useState('');
  const closeCampaignModulePreview = useCallback(() => setCampaignModuleToLoad(null), []);

  useEffect(() => {
    if (!requestedTool) return;
    const timer = window.setTimeout(() => {
      setDmArea('mesa');
      window.requestAnimationFrame(() => {
        document.getElementById('dm-tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [requestedTool, setDmArea]);

  const avgPartyLevel = characters.length
    ? Math.max(1, Math.round(characters.reduce((s, c) => s + c.level, 0) / characters.length))
    : 1;

  const visibleModules =
    moduleFilter === 'recommended'
      ? CAMPAIGN_OPTIONS.filter((m) => avgPartyLevel >= m.minLevel && avgPartyLevel <= m.maxLevel)
      : CAMPAIGN_OPTIONS;
  const sessionPrep = { ...DEFAULT_TOPICS.sessionPrep, ...(topics.sessionPrep || {}) };
  const hasSessionFoundation = [sessionPrep.hook, sessionPrep.startingPlace]
    .some((value) => typeof value === 'string' && value.trim());
  const activeSession = topics.session?.status === 'active';
  const campaignGuide = sessionPrep.campaignGuide &&
    typeof sessionPrep.campaignGuide === 'object' &&
    !Array.isArray(sessionPrep.campaignGuide)
    ? {
        ...sessionPrep.campaignGuide,
        chapters: Array.isArray(sessionPrep.campaignGuide.chapters)
          ? sessionPrep.campaignGuide.chapters
          : [],
        encounters: Array.isArray(sessionPrep.campaignGuide.encounters)
          ? sessionPrep.campaignGuide.encounters
          : [],
      }
    : null;
  const { books, loaded } = directorLibrary(campaignGuide,
    Array.isArray(privateCampaignState.pdfLibrary) ? privateCampaignState.pdfLibrary : campaignState.pdfLibrary,
    CAMPAIGN_OPTIONS);
  const selectedBook = topics.director?.bookId;
  const activeBook = selectedBook === '' ? null :
    books.find(item => item.id === selectedBook) || loaded || (books.length === 1 ? books[0] : null);
  const resumeBook = activeBook || loaded;
  const resumePositions = topics.director?.positions || {};
  const hasReadingPosition = Boolean(resumeBook && Object.prototype.hasOwnProperty.call(resumePositions, resumeBook.id));
  const savedReading = resumeBook ? topics.director?.lastRead?.[resumeBook.id] : null;
  const directorProps = {
    topics, campaignGuide, book: activeBook, library: books, onDirect: direct, onSave: saveDirector,
  };
  const campaignCover = typeof campaignState.sharedCampaignCover === 'string' &&
    campaignState.sharedCampaignCover.startsWith('data:image/')
    ? campaignState.sharedCampaignCover
    : campaignBanner;
  const prepPlaces = Array.isArray(topics.places) ? topics.places : [];
  const prepNpcs = Array.isArray(topics.npcs) ? topics.npcs : [];
  const prepClues = Array.isArray(topics.session?.clues) ? topics.session.clues : [];
  const activePoll = normalizePlayerPoll(campaignState.playerPoll);
  const pollCounts = countPlayerPollVotes(activePoll);
  const lootOffers = Array.isArray(campaignState.lootOffers) ? campaignState.lootOffers : [];
  const needsAttention = characters
    .filter((character) => topics.attendance[character.id] !== false)
    .map((character) => {
      const reasons = [];
      const health = hpPct(character);
      if (health <= 25) reasons.push(`${health}% de PG`);
      if ((character.exhaustion || 0) > 0) reasons.push(`Agotamiento ${character.exhaustion}/6`);
      const emptyResources = (character.resources || []).filter((resource) => resource.current <= 0);
      if (emptyResources.length) reasons.push(`Sin ${emptyResources.map((resource) => resource.name).join(', ')}`);
      return { character, reasons };
    })
    .filter(({ reasons }) => reasons.length > 0)
    .sort((a, b) => hpPct(a.character) - hpPct(b.character));
  const sessionParticipants = characters.filter(
    (character) => topics.attendance[character.id] !== false,
  );
  const awardDirectorExperience = total => {
    const rows = splitRewards(sessionParticipants, { xp: total });
    if (!rows.length) {
      toast('Selecciona al menos un personaje presente y una cantidad válida de PX.', 'danger');
      return;
    }
    rows.forEach(row => updateCharacter(row.id, character => applyReward(character, row)));
    toast(`${total.toLocaleString('es-ES')} PX repartidos entre ${rows.length} personajes.`, 'heal');
  };
  const readinessByCharacter = campaignState.sessionReadiness || {};
  const pendingTableCalls = Object.values(normalizeTableCalls(campaignState.tableCalls))
    .sort((a, b) => (a.at < b.at ? 1 : -1));
  const dismissTableCall = (characterId) => updateCampaignState((current) => ({
    tableCalls: removeTableCall(current.tableCalls, characterId),
  }));
  const dismissAllTableCalls = () => updateCampaignState({ tableCalls: {} });
  const readyCharacterCount = sessionParticipants.filter((character) => {
    const readiness = readinessByCharacter[character.id] || {};
    return readiness.sheetReady && readiness.resourcesReady && !readiness.needsHelp;
  }).length;
  const readinessPercent = sessionParticipants.length
    ? Math.round((readyCharacterCount / sessionParticipants.length) * 100)
    : 0;
  const helpRequestedCharacters = sessionParticipants.filter(
    (character) => readinessByCharacter[character.id]?.needsHelp,
  );
  const continuityNotices = buildSessionContinuityNotices(topics);
  const sessionResumeBrief = buildSessionResumeBrief(topics);
  const liveTable = campaignState.liveTable && typeof campaignState.liveTable === 'object'
    ? campaignState.liveTable
    : null;
  const liveTurns = Array.isArray(liveTable?.turns)
    ? liveTable.turns.filter((turn) => turn && typeof turn.name === 'string')
    : [];
  const activeLiveTurn = liveTurns.find((turn) => turn.active) || liveTurns[0] || null;
  const activeQuests = (Array.isArray(topics.quests) ? topics.quests : [])
    .filter((quest) => quest && typeof quest === 'object' && quest.status === 'Activa')
    .slice(0, 4);
  const recentDecisions = (Array.isArray(topics.campaignDecisions) ? topics.campaignDecisions : [])
    .filter((decision) => decision && typeof decision.text === 'string')
    .slice(0, 3);

  const loadCampaignModule = (mod, mode) => {
    setTopics((current) => ({
      ...current,
      ...buildCampaignModuleLoadPatch(current, mod, mode),
    }));
    let addedPdf = false;
    if (mod?.fromPdf && mod.pdfId) {
      const meta = BUILTIN_PDFS.find((pdf) => pdf.id === mod.pdfId);
      if (meta) {
        const entry = buildBuiltinLibraryEntry(meta);
        updatePrivateCampaignState((current) => {
          const library = Array.isArray(current.pdfLibrary) ? current.pdfLibrary : [];
          if (library.some((pdf) => pdf.id === entry.id)) return {};
          addedPdf = true;
          return { pdfLibrary: [...library, entry] };
        });
      }
    }
    setCampaignModuleToLoad(null);
    openDirector();
    toast(
      `${mode === 'merge'
        ? `Guía cargada y listas integradas sin duplicar: ${mod.name}`
        : `Listas reemplazadas por la campaña: ${mod.name}`}${addedPdf ? ' · PDF añadido a la campaña' : ''}`,
      'heal',
    );
  };

  const [questForm, setQuestForm] = useState({
    title: '',
    status: 'Activa',
    characterIds: [],
    publish: false,
  });
  const [npcForm, setNpcForm] = useState({
    name: '',
    role: '',
    attitude: 'Neutral',
    voice: '',
    motivation: '',
    publicDescription: '',
    portrait: null,
  });
  const [placeForm, setPlaceForm] = useState({ name: '', secret: '', image: null });
  const [lootOfferDraft, setLootOfferDraft] = useState('');
  const [decisionDraft, setDecisionDraft] = useState('');
  const [worldConsequenceDraft, setWorldConsequenceDraft] = useState('');

  const handleTopicImageChange = async (event, field, setForm) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const image = await readImageFile(file);
      setForm((current) => ({ ...current, [field]: image }));
    } catch (error) {
      console.error(`No se pudo cargar la imagen de ${field === 'portrait' ? 'PNJ' : 'lugar'}.`, error);
      toast(error.message, 'danger');
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(topicsKey, JSON.stringify(topics));
    } catch {
      /* storage unavailable */
    }
  }, [topics, topicsKey]);

  useEffect(() => {
    if (
      hasConflict ||
      deferredEntry?.status !== 'pending' ||
      (isCloudSync && syncStatus === 'syncing')
    ) return;
    const timeoutId = window.setTimeout(() => {
      const { privateTopics: nextPrivateTopics, publicTopics } = splitDmTopics(topics);
      updatePrivateCampaignState({ dmTopics: nextPrivateTopics });
      updateCampaignState((current) => ({
        playerInfo: { ...(current.playerInfo || {}), ...publicTopics },
      }));
      setDeferredTopicsByCampaign((current) => {
        if (current[topicsKey] !== deferredEntry) return current;
        return { ...current, [topicsKey]: { ...deferredEntry, status: 'done' } };
      });
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [
    topics,
    hasConflict,
    deferredEntry,
    isCloudSync,
    syncStatus,
    topicsKey,
    updateCampaignState,
    updatePrivateCampaignState,
  ]);

  useEffect(() => {
    if (deferredTopicsByCampaign[topicsKey]) return;
    const pending = loadDeferredTopics(topicsKey);
    if (!pending) return;
    const timeoutId = window.setTimeout(() => {
      setDeferredTopicsByCampaign((current) =>
        current[topicsKey]
          ? current
          : { ...current, [topicsKey]: pending },
      );
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, [deferredTopicsByCampaign, topicsKey]);

  useEffect(() => {
    if (deferredEntry?.status !== 'done' || !['synced', 'local'].includes(syncStatus)) return;
    try {
      localStorage.removeItem(`${topicsKey}-pending-sync`);
    } catch (error) {
      console.error('No se pudo limpiar la copia local de cambios pendientes del DM.', error);
    }
  }, [deferredEntry, syncStatus, topicsKey]);

  useEffect(() => {
    if (deferredEntry?.status === 'pending') return;
    if (isCloudSync && syncStatus === 'syncing') return;
    if (!privateCampaignState.dmTopics || Object.keys(privateCampaignState.dmTopics).length === 0) {
      const { privateTopics, publicTopics } = splitDmTopics(topics);
      updatePrivateCampaignState({ dmTopics: privateTopics });
      updateCampaignState((current) => ({
        playerInfo: { ...(current.playerInfo || {}), ...publicTopics },
      }));
    }
  }, [
    isCloudSync,
    deferredEntry,
    privateCampaignState.dmTopics,
    syncStatus,
    topics,
    updateCampaignState,
    updatePrivateCampaignState,
  ]);

  const adjustHeroHp = (hero, amount) => {
    if (amount < 0) {
      const damage = Math.abs(amount);
      const result = applyCharacterDamage(hero, damage);
      if (!updateCharacter(hero.id, c => applyCharacterDamage(c, damage).character)) return;
      if (hero.concentration) {
        if (result.current === 0) {
          toast(`Concentración perdida: ${hero.concentration} · 0 PG`, 'danger');
        } else {
          const dc = Math.max(10, Math.floor(damage / 2));
          const bonus = saveTotal(hero, 'con');
          toast(`${hero.name}: salvación de concentración CD ${dc}`, 'danger', {
            label: `Tirar CON (${signed(bonus)})`,
            onClick: async () => {
              const hasWarCaster = (hero.traits || []).some((trait) =>
                /Conjurador de Guerra|Lanzador en combate/.test(trait.name),
              );
              const { mode } = effectiveRollMode(hero, 'save', hasWarCaster ? 'adv' : 'normal', 'con');
              const roll = await requestDiceRoll({
                title: `Concentración: ${hero.name}`,
                mode,
                dice: mode === 'normal' ? [20] : [20, 20],
              });
              if (!roll) return;
              const [first, secondRoll] = roll.rolls;
              const second = mode === 'normal' ? null : secondRoll;
              const die = second === null
                ? first
                : mode === 'adv' ? Math.max(first, second) : Math.min(first, second);
              const total = effectiveD20Total(hero, die + bonus);
              if (total < dc) updateCharacter(hero.id, c =>
                c.concentration === hero.concentration && c.concentrationId === hero.concentrationId
                  ? endConcentration(c) : c);
              toast(
                total >= dc
                  ? `${hero.name} mantiene ${hero.concentration} (${total} vs CD ${dc})`
                  : `${hero.name} pierde ${hero.concentration} (${total} vs CD ${dc})`,
                total >= dc ? 'heal' : 'danger',
              );
            },
          });
        }
      }
      return;
    }
    if (hero.dead || hero.deathSaves?.dead) {
      toast('Un personaje muerto no recupera PG sin un efecto de resurrección', 'danger');
      return;
    }
    if (healCharacter(hero, amount) === hero) return toast(`${hero.name} ya tiene todos los PG.`, 'gold');
    updateCharacter(hero.id, c => healCharacter(c, amount));
  };

  const addQuest = (e) => {
    e.preventDefault();
    const title = questForm.title.trim();
    if (!title) return;
    const quest = {
      id: crypto.randomUUID(),
      title,
      status: questForm.status,
      characterIds: questForm.characterIds,
      progressByCharacter: {},
    };
    setTopics((t) => ({
      ...t,
      quests: [quest, ...t.quests],
      playerQuests: questForm.publish
        ? [quest, ...t.playerQuests]
        : t.playerQuests,
    }));
    setQuestForm({ title: '', status: 'Activa', characterIds: [], publish: false });
    toast(`Trama añadida: ${title}`, 'gold');
  };

  const cycleQuestStatus = (id) => {
    const order = ['Activa', 'Completada', 'Fallida'];
    setTopics((current) => {
      const quest = current.quests.find((item) => item.id === id);
      if (!quest) return current;
      const status = order[(Math.max(0, order.indexOf(quest.status)) + 1) % order.length];
      return {
        ...current,
        quests: current.quests.map((item) => item.id === id ? { ...item, status } : item),
        playerQuests: current.playerQuests.map((item) => item.id === id ? { ...item, status } : item),
      };
    });
  };

  const deleteQuest = (id) => setTopics((current) => ({
    ...current,
    quests: current.quests.filter((item) => item.id !== id),
    playerQuests: current.playerQuests.filter((item) => item.id !== id),
  }));

  const addNpc = (e) => {
    e.preventDefault();
    const name = npcForm.name.trim();
    if (!name) return;
    setTopics((t) => ({
      ...t,
      npcs: [
        {
          id: crypto.randomUUID(),
          name,
          role: npcForm.role.trim(),
          attitude: npcForm.attitude,
          voice: npcForm.voice.trim(),
          motivation: npcForm.motivation.trim(),
          publicDescription: npcForm.publicDescription.trim(),
          portrait: npcForm.portrait,
        },
        ...t.npcs,
      ],
    }));
    setNpcForm({
      name: '',
      role: '',
      attitude: 'Neutral',
      voice: '',
      motivation: '',
      publicDescription: '',
      portrait: null,
    });
    toast(`PNJ añadido: ${name}`, 'gold');
  };

  const publishNpcCard = (npc) => {
    const publicNpc = {
      id: npc.id,
      name: npc.name,
      description: npc.publicDescription || '',
      portrait: npc.portrait || null,
      updatedAt: new Date().toISOString(),
    };
    setTopics((current) => ({
      ...current,
      playerNpcs: [
        publicNpc,
        ...current.playerNpcs.filter((item) => item.id !== npc.id),
      ],
    }));
    toast(`Tarjeta pública de ${npc.name} actualizada`, 'heal');
  };

  const deleteNpc = (id) => setTopics((current) => ({
    ...current,
    npcs: current.npcs.filter((npc) => npc.id !== id),
    playerNpcs: current.playerNpcs.filter((npc) => npc.id !== id),
  }));

  const addLootOffer = (event) => {
    event.preventDefault();
    const name = lootOfferDraft.trim();
    if (!name) return;
    updateCampaignState((current) => ({
      lootOffers: [{
        id: crypto.randomUUID(),
        name,
        status: 'open',
        interestedCharacterIds: [],
        createdAt: new Date().toISOString(),
      }, ...(Array.isArray(current.lootOffers) ? current.lootOffers : [])],
    }));
    setLootOfferDraft('');
    toast('Objeto abierto para que el grupo indique interés', 'gold');
  };

  const assignLootOfferToCharacter = (offerId, characterId) => {
    const offers = Array.isArray(campaignState.lootOffers) ? campaignState.lootOffers : [];
    const offer = offers.find((item) => item.id === offerId);
    const recipient = characters.find((character) => character.id === characterId);
    if (!offer || offer.status === 'assigned' || !recipient) return;
    updateCharacter(recipient.id, (character) => ({
      ...character,
      inventory: [...(Array.isArray(character.inventory) ? character.inventory : []), {
        name: offer.name,
        weight: 0,
        quantity: 1,
      }],
    }));
    updateCampaignState((current) => ({
      lootOffers: assignLootOffer(current.lootOffers, offerId, characterId),
    }));
    toast(`${offer.name} entregado a ${recipient.name}`, 'heal');
  };

  const addCampaignDecision = (event) => {
    event.preventDefault();
    const text = decisionDraft.trim();
    if (!text) return;
    setTopics((current) => ({
      ...current,
      campaignDecisions: [{
        id: crypto.randomUUID(),
        text,
        createdAt: new Date().toISOString(),
      }, ...current.campaignDecisions].slice(0, 40),
    }));
    setDecisionDraft('');
    toast('Decisión añadida a la crónica del grupo', 'heal');
  };

  const closePlayerPoll = () => {
    if (!activePoll) return;
    const highestVoteCount = Math.max(...activePoll.options.map((option) => pollCounts[option.id] || 0));
    if (highestVoteCount > 0) {
      const winners = activePoll.options
        .filter((option) => (pollCounts[option.id] || 0) === highestVoteCount)
        .map((option) => option.label);
      setTopics((current) => ({
        ...current,
        campaignDecisions: [{
          id: crypto.randomUUID(),
          text: `${activePoll.question} — ${winners.join(' / ')}`,
          createdAt: new Date().toISOString(),
        }, ...current.campaignDecisions].slice(0, 40),
      }));
    }
    updateCampaignState({ playerPoll: null });
  };

  const addWorldConsequence = (event) => {
    event.preventDefault();
    const text = worldConsequenceDraft.trim();
    if (!text) return;
    setTopics((current) => ({
      ...current,
      worldConsequences: [{
        id: crypto.randomUUID(),
        text,
        createdAt: new Date().toISOString(),
      }, ...current.worldConsequences].slice(0, 40),
    }));
    setWorldConsequenceDraft('');
    toast('Cambio del mundo publicado para el grupo', 'heal');
  };

  const addNarrativeConsequence = (input) => {
    const result = applyNarrativeConsequence(topics, campaignState, input);
    if (result.error) return result;
    setTopics(result.topics);
    if (result.campaignPatch) updateCampaignState(result.campaignPatch);
    toast('Consecuencia narrativa registrada y aplicada', 'heal');
    return result;
  };

  const commitSessionArchive = (draft) => {
    const title = String(draft?.title || '').trim();
    const summary = String(draft?.summary || '').trim();
    if (!title || !summary) return;
    const savedAt = new Date().toISOString();
    setTopics((current) => ({
      ...current,
      sessionArchives: [{
        id: crypto.randomUUID(),
        title,
        summary,
        decisions: String(draft?.decisions || '').trim(),
        rewards: String(draft?.rewards || '').trim(),
        pending: String(draft?.pending || '').trim(),
        attendance: String(draft?.attendance || '').trim(),
        startedAt: current.session?.status === 'active' ? current.session.startedAt : '',
        savedAt,
      }, ...(current.sessionArchives || [])],
      session: current.session?.status === 'active'
        ? { ...current.session, status: 'ended', endedAt: savedAt }
        : current.session,
    }));
    setSessionArchiveForm({ title: '', summary: '', decisions: '', rewards: '', pending: '', attendance: '' });
    setWrapUpAnalysis(null);
    toast('Sesión archivada', 'heal');
  };

  const archiveSession = (event) => {
    event.preventDefault();
    commitSessionArchive(sessionArchiveForm);
  };

  const prepareSessionWrapUp = () => {
    const analysis = analyzeSessionWrapUp({
      topics,
      characters,
      campaignState,
      sessionNumber: (topics.sessionArchives || []).length + 1,
    });
    setWrapUpAnalysis(analysis);
    setSessionArchiveForm(analysis.draft);
    setShareDraft('');
  };

  const publishWrapUpPreview = (publicPreview) => {
    const summary = String(publicPreview?.summary || '').trim();
    if (!summary) {
      toast('No hay resumen público listo para compartir.', 'gold');
      return;
    }
    publishArchiveToPlayers({
      id: crypto.randomUUID(),
      title: String(publicPreview?.sessionTitle || '').trim() || `Sesión ${(topics.sessionArchives || []).length + 1}`,
      summary,
      rewards: String(publicPreview?.rewards || '').trim(),
    });
  };

  const prepareShareDraft = (archive) => {
    const lines = [`${archive.title}`, '', archive.summary];
    if (archive.rewards) lines.push('', `Recompensas: ${archive.rewards}`);
    setShareDraft(lines.join('\n'));
  };

  const copyShareDraft = async () => {
    if (!shareDraft.trim()) return;
    if (!navigator.clipboard?.writeText) {
      toast('El portapapeles no está disponible en este contexto; copia el texto del borrador manualmente.', 'danger');
      return;
    }
    try {
      await navigator.clipboard.writeText(shareDraft);
      toast('Resumen copiado. Revisa el texto antes de compartirlo.', 'heal');
    } catch {
      toast('No se pudo acceder al portapapeles; copia el texto del borrador manualmente.', 'danger');
    }
  };

  const updateSessionPrep = (patch) =>
    setTopics((current) => ({
      ...current,
      sessionPrep: { ...DEFAULT_TOPICS.sessionPrep, ...(current.sessionPrep || {}), ...patch },
    }));

  const updatePlayerRecap = (patch) =>
    setTopics((current) => ({
      ...current,
      playerRecap: { ...DEFAULT_TOPICS.playerRecap, ...(current.playerRecap || {}), ...patch },
    }));

  const updatePlayerBoard = (patch) =>
    setTopics((current) => ({
      ...current,
      playerBoard: { ...DEFAULT_TOPICS.playerBoard, ...(current.playerBoard || {}), ...patch },
    }));

  const publishScene = (scene) => {
    updatePlayerBoard({
      sceneTitle: scene.title,
      sceneText: scene.description,
      sceneId: scene.id,
    });
    updateCampaignState((current) => ({
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: 'DM',
        action: `publicó la escena «${scene.title}»`,
      }),
    }));
  };

  const clearPublishedScene = (scene) => {
    const isCurrentScene = topics.playerBoard.sceneId === scene.id ||
      (!topics.playerBoard.sceneId && topics.playerBoard.sceneTitle === scene.title);
    if (!isCurrentScene) return;
    updatePlayerBoard({ sceneTitle: '', sceneText: '', sceneId: '' });
    updateCampaignState((current) => ({
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: 'DM',
        action: `retiró la escena «${scene.title}»`,
      }),
    }));
  };

  const revealSessionClue = (clueIndex) => {
    let didReveal = false;
    setTopics((current) => {
      const revealed = revealPendingClue(
        current.session,
        current.playerBoard,
        clueIndex,
      );
      if (!revealed) return current;
      didReveal = true;
      return {
        ...current,
        ...revealed,
      };
    });
    if (!didReveal) {
      toast('No hay una pista pendiente para revelar.', 'danger');
      return;
    }
    updateCampaignState((current) => ({
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: 'DM',
        action: 'reveló una pista al grupo',
      }),
    }));
    toast('Pista revelada en el tablero de jugadores', 'heal');
  };

  const createPlayerPoll = (event) => {
    event.preventDefault();
    const question = pollForm.question.trim();
    const labels = pollForm.options.split('\n').map((option) => option.trim()).filter(Boolean);
    if (!question || labels.length < 2) {
      toast('Escribe una pregunta y al menos dos opciones', 'danger');
      return;
    }
    if (labels.length > 6) {
      toast('Limita la votación a seis opciones para que sea fácil desde el móvil', 'danger');
      return;
    }
    const playerPoll = {
        id: crypto.randomUUID(),
        question,
        options: labels.map((label) => ({ id: crypto.randomUUID(), label })),
        votes: {},
        createdAt: new Date().toISOString(),
      };
    updateCampaignState((current) => ({
      playerPoll,
      campaignActivity: appendCampaignActivity(current.campaignActivity, {
        actor: 'DM',
        action: 'publicó una votación para el grupo',
      }),
    }));
    setPollForm({ question: '', options: '' });
    toast('Votación publicada en la mesa del grupo', 'heal');
  };

  const publishArchiveToPlayers = (archive) => {
    const recap = {
      id: archive.id,
      sessionTitle: archive.title,
      summary: archive.summary,
      rewards: archive.rewards || '',
      publishedAt: new Date().toISOString(),
    };
    setTopics((current) => ({
      ...current,
      playerRecap: {
        ...current.playerRecap,
        summary: recap.summary,
        sessionTitle: recap.sessionTitle,
        rewards: recap.rewards,
      },
      publishedRecaps: [
        recap,
        ...current.publishedRecaps.filter((item) => item.id !== recap.id),
      ].slice(0, 24),
    }));
    toast('Resumen de sesión publicado para el grupo', 'heal');
  };

  const updateSession = (patch) =>
    setTopics((current) => ({
      ...current,
      session: { ...DEFAULT_TOPICS.session, ...(current.session || {}), ...patch },
    }));

  const openWorkspaceTab = (nextTab) => {
    setTab(nextTab);
    setDmArea('preparar');
    window.setTimeout(() => {
      document.getElementById('dm-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const openPartyWorkspace = () => {
    setDmArea('mesa');
    setSessionFocus(false);
    window.setTimeout(() => {
      document.getElementById('dm-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const openSessionFocus = () => {
    setDmArea('mesa');
    setSessionFocus(true);
    window.setTimeout(() => {
      document.getElementById('session-focus')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
  };

  const startSession = () => {
    if (activeSession) {
      openSessionFocus();
      return;
    }
    const startedAt = new Date().toISOString();
    const sessionNumber = (Array.isArray(topics.sessionArchives) ? topics.sessionArchives.length : 0) + 1;
    updateSession({
      status: 'active',
      id: crypto.randomUUID(),
      title: campaignGuide?.name
        ? `${campaignGuide.name} · Sesión ${sessionNumber}`
        : `Sesión ${sessionNumber}`,
      startedAt,
      endedAt: '',
      attendees: characters.map((character) => ({
        id: character.id,
        name: character.name,
        present: topics.attendance[character.id] !== false,
      })),
      sceneTitle: campaignGuide?.startingPlace || sessionPrep.startingPlace || campaignGuide?.name || 'Escena inicial',
      openingScene: campaignGuide?.openingScene || sessionPrep.startingPlace || '',
      objective: sessionPrep.hook || campaignGuide?.hook || '',
    });
    openSessionFocus();
    toast('Sesión iniciada. Quedaron guardados la asistencia y el punto de partida.', 'heal');
  };

  const prepareChapterSession = (chapter) => {
    if (!campaignGuide) return;
    const { patch, preserved } = buildChapterSessionPrepPatch(sessionPrep, chapter, campaignGuide);
    if (Object.keys(patch).length === 0) {
      toast('No se cambió la preparación: los campos disponibles ya tienen notas.', 'gold');
      return;
    }
    updateSessionPrep(patch);
    setPrepStep(0);
    window.setTimeout(() => {
      document.getElementById('session-prep')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
    toast(
      `${chapter.title}: se completaron ${Object.keys(patch).length} campos vacíos${preserved.length ? ` y se conservaron ${preserved.length} notas` : ''}.`,
      'heal',
    );
  };

  const addPlace = (e) => {
    e.preventDefault();
    const name = placeForm.name.trim();
    if (!name) return;
    setTopics((t) => ({
      ...t,
      places: [
        { id: crypto.randomUUID(), name, secret: placeForm.secret.trim(), image: placeForm.image },
        ...t.places,
      ],
    }));
    setPlaceForm({ name: '', secret: '', image: null });
    toast(`Lugar añadido: ${name}`, 'gold');
  };

  const getNextStep = () => {
    if (isCampaignLoading) {
      return {
        title: 'Cargando la campaña',
        description: 'Espera un momento mientras se prepara la información del grupo.',
        actionLabel: 'Cargando…',
        onAction: undefined,
        disabled: true,
      };
    }
    if (activeSession) {
      return {
        title: topics.session.title || 'La sesión está en curso',
        description: 'Vuelve al turno, la escena y las decisiones activas.',
        actionLabel: 'Ir a la sesión',
        onAction: openSessionFocus,
      };
    }
    if (characters.length === 0) {
      return {
        title: 'Crea el primer personaje',
        description: 'Añade una ficha para preparar el grupo y organizar la sesión.',
        actionLabel: 'Crear personaje',
        onAction: () => navigate('/forja'),
      };
    }
    if (activeLiveTurn) {
      return {
        title: `Turno de ${activeLiveTurn.name}`,
        description: `Combate en curso · Ronda ${liveTable.round || 1}.`,
        actionLabel: 'Abrir turno',
        onAction: openSessionFocus,
      };
    }
    if (activePoll) {
      return {
        title: 'El grupo tiene una decisión abierta',
        description: activePoll.question,
        actionLabel: 'Ver decisión',
        onAction: openSessionFocus,
      };
    }
    if (helpRequestedCharacters.length > 0) {
      return {
        title: `${helpRequestedCharacters[0].name} necesita ayuda`,
        description: 'Revisa la preparación del grupo antes de empezar.',
        actionLabel: 'Revisar grupo',
        onAction: openPartyWorkspace,
      };
    }
    if (needsAttention.length > 0) {
      return {
        title: 'Revisa el estado del grupo',
        description: `${needsAttention[0].character.name} tiene recursos o PG que requieren atención.`,
        actionLabel: 'Revisar personajes',
        onAction: openPartyWorkspace,
      };
    }
    if (continuityNotices.length > 0) {
      return {
        title: 'Hay un cabo suelto por revisar',
        description: continuityNotices[0].text,
        actionLabel: 'Abrir pendiente',
        onAction: () => openWorkspaceTab(continuityNotices[0].tab),
      };
    }
    if (!hasSessionFoundation && !campaignGuide) {
      return {
        title: 'Prepara el punto de partida',
        description: 'Define un gancho o un lugar inicial; con eso basta para comenzar.',
        actionLabel: 'Preparar sesión',
        onAction: () => {
          setPrepStep(0);
          setDmArea('preparar');
          requestAnimationFrame(() => document.getElementById('session-prep')?.scrollIntoView({ block: 'start' }));
        },
      };
    }
    return {
      title: 'El grupo está listo para jugar',
      description: 'Inicia la sesión para abrir una vista enfocada en el turno, la escena y las misiones.',
      actionLabel: 'Iniciar partida',
      onAction: startSession,
    };
  };
  const nextStep = getNextStep();

  if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
    return (
      <main className="min-h-screen bg-canvas text-text-primary flex items-center justify-center p-md">
        <section className="w-full max-w-[28rem] rounded-lg border-ornate bg-surface-1 p-lg text-center">
          <h1 className="fantasy-title epic-heading text-title-lg text-accent-gold">Zona privada del DM</h1>
          <p className="mt-sm text-body-sm text-text-secondary">
            En esta campaña, solo el DM puede abrir notas y herramientas privadas.
          </p>
          <button
            type="button"
            onClick={() => navigate('/mesa')}
            className="mt-md min-h-11 px-md py-sm rounded bg-accent-gold text-on-accent-gold font-semibold"
          >
            Volver a la mesa
          </button>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <button onClick={goBack} title="Volver" className="flex min-h-11 min-w-0 items-center gap-sm text-left">
            <Icon name="arrow_back" className="text-accent-gold" />
            <div className="w-10 h-10 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0">
              <Icon name="shield_person" size={22} />
            </div>
            <div className="min-w-0">
              <h1 className="fantasy-title epic-heading font-display text-title-lg text-text-primary truncate sm:text-headline-lg">
                Campaña
              </h1>
              <p className="flex min-w-0 items-center gap-xs text-body-sm text-text-secondary">
                <span className="min-w-0 flex-1 truncate">
                  {activeCampaign?.name || 'Sesión del DM'}
                </span>
                <CampaignSyncBadge campaign={activeCampaign} isCloudSync={isCloudSync}
                  syncStatus={syncStatus} syncLabel={syncLabel} syncTitle={syncTitle} />
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-sm">
            {activeCampaign?.role === 'owner' && activeCampaign.inviteCode && (
              <CampaignInviteShareButton
                campaign={activeCampaign}
                toast={toast}
                className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 px-sm text-body-sm font-semibold text-accent-gold border-subtle hover:border-accent-gold/50"
              />
            )}
            <button
              type="button"
              onClick={() => {
                setRulesQuery('');
                setRulesOpen(true);
              }}
              aria-label="Compendio de reglas 5e"
              className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold"
            >
              <Icon name="menu_book" size={18} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-lg py-lg pb-24 page-enter flex flex-col gap-lg">
        <nav
          aria-label="Secciones de campaña"
          className="grid grid-cols-3 gap-xs rounded-xl border-subtle bg-surface-1 p-xs shadow-sm sm:gap-sm sm:p-sm"
        >
          {DM_AREAS.map((area) => (
            <button
              key={area.key}
              type="button"
              aria-pressed={dmArea === area.key}
              onClick={() => setDmArea(area.key)}
              className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded px-1 text-center transition-colors sm:min-h-16 sm:gap-1 sm:px-sm ${
                dmArea === area.key
                  ? 'border border-accent-gold/60 bg-accent-gold/10 text-accent-gold shadow-sm shadow-accent-gold/10'
                  : 'border border-transparent bg-surface-2/70 text-text-secondary hover:border-outline/35 hover:text-text-primary'
              }`}
            >
              <span className="inline-flex flex-col sm:flex-row items-center gap-xs text-label-lg font-semibold">
                <Icon name={area.icon} size={16} />
                {area.label}
              </span>
              <span className={`hidden text-label-sm sm:block ${
                dmArea === area.key ? 'text-accent-gold' : 'text-text-muted'
              }`}>
                {area.description}
              </span>
            </button>
          ))}
        </nav>
        <p aria-live="polite" className="px-xs text-body-sm text-text-secondary sm:hidden">
          {DM_AREAS.find(area => area.key === dmArea)?.description}
        </p>

        {hasConflict && <section role="alert" className="rounded-lg border border-semantic-warning bg-surface-1 p-md">
          <h2 className="text-semantic-warning">Cambios pendientes de la mesa</h2>
          <p className="text-body-sm">Hay diferencias entre tu copia y la mesa. Elige qué conservar en cada campo.</p>
          <button disabled={syncStatus === 'syncing'} className="min-h-11 text-accent-gold"
            onClick={() => setTopicReview({ scope: 'topics', topicsKey, differences: reconciliation.differences })}>
            Revisar cambios ({reconciliation.differences.length})
          </button>
          {topicReview?.topicsKey === topicsKey && (
            <SyncConflictReview review={topicReview} onDismiss={() => setTopicReview(null)}
              onApply={(review, choices) => {
                setTopicReview(null);
                const resolved = reconcileDmTopics(deferredEntry, remoteTopics, choices);
                if (resolved.conflicts.length || !areSyncValuesEqual(review.differences, resolved.differences)) {
                  toast('La mesa cambió durante la revisión. Vuelve a comparar los cambios.', 'gold');
                  return;
                }
                setTopics(resolved.value, { resolve: true });
              }} />
          )}
        </section>}
        {dmArea === 'director' && (
          <>
            {activeCampaign?.role !== 'member' && campaignState.progression !== 'milestones' && sessionParticipants.length > 0 &&
              <DirectorExperienceAward heroes={sessionParticipants} onAward={awardDirectorExperience} />}
            <DirectorMode
              {...directorProps}
              heroes={sessionParticipants}
              loot={lootOffers}
              onReviewEncounter={sceneEncounter => navigate('/combate', { state: { sceneEncounter, campaign: activeCampaign?.id || 'baldur' } })}
              encounterResults={campaignState.encounterResults || []}
              sessionPrep={sessionPrep}
              prepClues={prepClues}
              activeLiveTurn={activeLiveTurn}
              liveTable={liveTable}
              decisionDraft={decisionDraft}
              setDecisionDraft={setDecisionDraft}
              key={topicsKey + (activeBook?.id || '')}
              onClear={clearPublishedScene}
              onPublishScene={publishScene}
              onRevealClue={revealSessionClue}
              onAddDecision={addCampaignDecision}
              onOpenCombat={npc => navigate('/combate', { state: npc?.name ? { npc, campaign: activeCampaign?.id || 'baldur' } : null })}
              onOpenProjector={() => window.open('/mesa?projector=1', 'dm-projector', 'popup=yes,width=1280,height=800')}
            />
          </>
        )}

        {pendingTableCalls.length > 0 && (
          <section
            aria-live="polite"
            aria-label="Avisos de la mesa"
            className="rounded-lg border border-semantic-warning/40 bg-semantic-warning/10 p-md"
          >
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <h2 className="flex items-center gap-xs text-label-lg font-semibold text-semantic-warning">
                <Icon name="notifications_active" size={18} />
                Avisos de la mesa · {pendingTableCalls.length}
              </h2>
              <button
                type="button"
                onClick={dismissAllTableCalls}
                className="min-h-11 rounded bg-surface-2 px-sm text-label-sm font-semibold text-text-secondary hover:text-text-primary"
              >
                Atender todos
              </button>
            </div>
            <ul className="mt-sm flex flex-col gap-xs">
              {pendingTableCalls.map((call) => (
                <li
                  key={call.characterId}
                  className="flex flex-wrap items-center justify-between gap-sm rounded bg-surface-1 px-sm py-xs"
                >
                  <span className="text-body-sm text-text-primary">
                    <strong>{call.name}</strong> · {tableCallLabel(call.kind)}
                    {call.at && Number.isFinite(Date.parse(call.at)) && (
                      <span className="ml-xs text-label-sm text-text-muted">
                        {new Date(call.at).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => dismissTableCall(call.characterId)}
                    className="min-h-11 rounded bg-surface-2 px-sm text-label-sm font-semibold text-accent-gold"
                  >
                    Atendido
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {dmArea === 'mesa' && (
          <nav aria-label="Administración de la campaña" className="flex flex-wrap gap-xs">
            <button type="button" onClick={() => navigate('/#exploracion-grupo')}
              className="action-button action-button--quiet min-h-11">
              <Icon name="visibility" size={18} /> Abrir exploración del grupo
            </button>
            <button type="button" onClick={() => navigate('/#diario-grupo')}
              className="action-button action-button--quiet min-h-11">
              <Icon name="menu_book" size={18} /> Administrar diario del grupo
            </button>
            <button type="button" onClick={() => navigate('/#botin-compartido')}
              className="action-button action-button--quiet min-h-11">
              <Icon name="savings" size={18} /> Administrar botín compartido
            </button>
          </nav>
        )}
        {dmArea === 'mesa' && <Camp dm heroes={characters.filter(h=>topics.attendance[h.id]!==false)}/>}
        {dmArea === 'mesa' && <details className="rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="cursor-pointer text-accent-gold">Progresión · {campaignState.progression === 'milestones' ? 'Hitos' : 'Experiencia'}</summary>
          <p className="my-sm text-body-sm text-text-secondary">Cada hito concedido al finalizar un encuentro permite subir un nivel desde Equipo. Cambiar de modo conserva los PX y los hitos pendientes.</p>
          <div className="flex gap-sm">{[['xp','Experiencia'],['milestones','Hitos']].map(([mode,label]) =>
            <button key={mode} aria-pressed={(campaignState.progression || 'xp') === mode}
              className="min-h-11 rounded border-subtle bg-surface-2 px-md aria-pressed:text-accent-gold"
              onClick={() => updateCampaignState({ progression: mode })}>{label}</button>)}</div>
        </details>}
        {dmArea === 'mesa' && (
          <section
            id="session-focus"
            className="scroll-mt-24 rounded-lg border border-accent-gold/35 bg-surface-1 p-md lg:p-lg"
          >
            <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-label-sm font-semibold uppercase tracking-wide text-accent-gold">
                  {activeSession ? 'Sesión en curso' : 'Vista de mesa'}
                </p>
                <h2 className="mt-xs epic-heading text-title-md text-text-primary">
                  {activeSession ? topics.session.title || 'Seguimiento de sesión' : 'Gestión del grupo'}
                </h2>
                <p className="mt-xs text-body-sm text-text-secondary">
                  {sessionFocus
                    ? 'Turno, escena, decisiones y misiones activas.'
                    : 'Activa el modo enfocado para dejar a la vista solo lo necesario durante la partida.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSessionFocus((focused) => !focused)}
                aria-pressed={sessionFocus}
                className={`inline-flex min-h-11 items-center justify-center gap-xs rounded px-md text-label-sm font-semibold ${
                  sessionFocus
                    ? 'bg-accent-gold text-on-accent-gold'
                    : 'bg-surface-2 text-accent-gold'
                }`}
              >
                <Icon name={sessionFocus ? 'tune' : 'center_focus_strong'} size={18} />
                {sessionFocus ? 'Mostrar herramientas' : 'Enfocar sesión'}
              </button>
            </div>
            {activeBook && (sessionFocus ? (
              <div className="mt-md">
                {(() => {
                  const lastRead = topics.director?.lastRead?.[activeBook.id];
                  return lastRead?.title ? (
                    <div className="mb-sm flex flex-wrap items-center justify-between gap-xs rounded-lg border border-outline/30 bg-surface-2 px-sm py-xs">
                      <p className="min-w-0 text-label-sm text-text-secondary">
                        <Icon name="bookmark" size={15} className="mr-xs inline text-accent-gold" />
                        Lectura guardada · <strong className="text-text-primary">{lastRead.title}</strong>
                        {Number.isInteger(lastRead.page) && lastRead.page >= 0 ? ` · pasaje ${lastRead.page + 1}` : ''}
                      </p>
                      <button type="button" onClick={openDirector} className="min-h-11 shrink-0 rounded px-sm text-label-sm font-semibold text-accent-gold hover:bg-surface-1">
                        Retomar en Director
                      </button>
                    </div>
                  ) : null;
                })()}
                <DirectorMode key={topicsKey + activeBook.id} {...directorProps} readingOnly />
              </div>
            ) : (
              <button type="button" onClick={openDirector} className="action-button action-button--quiet director-mode__quiet-action mt-sm">
                <Icon name="auto_stories" size={17} /> Leer trama · {activeBook.name}
              </button>
            ))}
            {sessionFocus && (
              <div className="mt-md grid grid-cols-1 gap-sm lg:grid-cols-2">
                <article className="rounded-lg border-subtle bg-surface-2 p-sm lg:col-span-2">
                  <h3 className="text-label-lg font-semibold text-accent-gold">Escena actual</h3>
                  <p className="mt-xs text-body-sm font-semibold text-text-primary">
                    {topics.playerBoard.sceneTitle || topics.session.sceneTitle || 'Sin escena publicada'}
                  </p>
                  <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-secondary">
                    {topics.playerBoard.sceneText || topics.session.openingScene || 'Publica una escena desde las herramientas del DM para mostrarla aquí.'}
                  </p>
                  {topics.session.objective && (
                    <p className="mt-sm text-label-sm text-semantic-magic">
                      Objetivo: {topics.session.objective}
                    </p>
                  )}
                </article>
                <article className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <h3 className="text-label-lg font-semibold text-text-primary">Turno actual</h3>
                  {activeLiveTurn ? (
                    <p className="mt-xs text-body-sm text-text-primary">
                      Ronda {liveTable.round || 1} · {activeLiveTurn.name}
                    </p>
                  ) : (
                    <p className="mt-xs text-body-sm text-text-secondary">No hay un turno compartido activo.</p>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/combate')}
                    className="mt-sm min-h-11 rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold"
                  >
                    {activeLiveTurn ? 'Abrir combate' : 'Preparar combate'}
                  </button>
                </article>
                <article className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <h3 className="text-label-lg font-semibold text-text-primary">Decisión del grupo</h3>
                  {activePoll ? (
                    <>
                      <p className="mt-xs text-body-sm text-text-primary">{activePoll.question}</p>
                      <ul className="mt-xs flex flex-col gap-xs">
                        {activePoll.options.slice(0, 4).map((option) => (
                          <li key={option.id} className="flex justify-between gap-sm rounded bg-surface-1 px-sm py-xs text-label-sm text-text-secondary">
                            <span>{option.label}</span>
                            <span>{pollCounts[option.id] || 0}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="mt-xs text-body-sm text-text-secondary">No hay una votación abierta.</p>
                  )}
                </article>
                <article className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <h3 className="text-label-lg font-semibold text-text-primary">Misiones activas</h3>
                  {activeQuests.length ? (
                    <ul className="mt-xs flex flex-col gap-xs">
                      {activeQuests.map((quest) => (
                        <li key={quest.id} className="rounded bg-surface-1 px-sm py-xs text-body-sm text-text-secondary">
                          {quest.title}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-xs text-body-sm text-text-secondary">No hay misiones activas.</p>
                  )}
                </article>
                <article className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <h3 className="text-label-lg font-semibold text-text-primary">Decisiones recientes</h3>
                  {recentDecisions.length ? (
                    <ul className="mt-xs flex flex-col gap-xs">
                      {recentDecisions.map((decision) => (
                        <li key={decision.id} className="rounded bg-surface-1 px-sm py-xs text-body-sm text-text-secondary">
                          {decision.text}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-xs text-body-sm text-text-secondary">Las decisiones del grupo aparecerán aquí.</p>
                  )}
                </article>
              </div>
            )}
          </section>
        )}

        <section
          hidden={dmArea !== 'preparar'}
          className={dmArea === 'preparar' ? 'grid grid-cols-1 gap-md lg:grid-cols-2' : 'hidden'}
          aria-label="Resumen de atención"
        >
          <div className="lg:col-span-2 rounded-lg border border-accent-gold/40 bg-accent-gold/5 p-md">
            <div className="flex flex-col gap-sm sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="epic-heading text-title-md text-accent-gold">Siguiente paso</h2>
                <h3 className="mt-xs text-body-md font-semibold text-text-primary">{nextStep.title}</h3>
                <p className="mt-xs text-body-sm text-text-secondary">{nextStep.description}</p>
              </div>
              <button
                type="button"
                onClick={nextStep.onAction}
                disabled={nextStep.disabled}
                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-xs rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:cursor-not-allowed disabled:opacity-50"
              >
                {nextStep.actionLabel}
                {!nextStep.disabled && <Icon name="arrow_forward" size={16} />}
              </button>
            </div>
          </div>
          {resumeBook && (
            <button type="button" className="action-button action-button--quiet director-mode__quiet-action director-mode__resume lg:col-span-2"
              onClick={() => direct(resumeBook.id)}>
              <Icon name="auto_stories" size={18} />
              <span className="min-w-0">
                <span className="block">{hasReadingPosition ? 'Continuar trama' : 'Leer trama'} · {resumeBook.name}</span>
                {savedReading?.title && <small className="director-mode__resume-location">
                  {savedReading.title} · Pasaje {Number(savedReading.page || 0) + 1}
                </small>}
              </span>
            </button>
          )}
          <details className="lg:col-span-2 rounded-lg border-subtle bg-surface-1 p-md">
            <summary className="cursor-pointer text-accent-gold font-semibold">
              Resumen de sesión {needsAttention.length > 0 && `· Atención pendiente (${needsAttention.length})`}
            </summary>
            <div className="mt-md grid grid-cols-1 gap-md lg:grid-cols-2">
          <div className="lg:col-span-2">
            <CampaignSharingStatus
              campaign={activeCampaign}
              isCloudSync={isCloudSync}
              syncStatus={syncStatus}
              syncLabel={syncLabel}
              syncTitle={syncTitle}
            />
          </div>
          <div className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
            <div className="flex items-center justify-between gap-sm">
              <h2 className="epic-heading text-title-md text-accent-gold">Qué necesita atención</h2>
              <span className="rounded-full bg-surface-2 px-sm py-0.5 text-label-sm text-text-secondary">
                {needsAttention.length} {needsAttention.length === 1 ? 'personaje' : 'personajes'}
              </span>
            </div>
            {needsAttention.length ? (
              <ul className="flex flex-col gap-xs">
                {needsAttention.slice(0, 5).map(({ character, reasons }) => (
                  <li key={character.id} className="flex items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs">
                    <span className="text-body-sm text-text-primary">{character.name}</span>
                    <span className="text-label-sm text-semantic-warning text-right">{reasons.join(' · ')}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-body-sm text-text-secondary">Sin PG críticos, agotamiento ni recursos agotados.</p>
            )}
            <div className={`rounded-lg border p-sm ${readinessPercent === 100 && sessionParticipants.length
              ? 'border-semantic-hp/30 bg-semantic-hp/5' : 'border-outline/25 bg-surface-2'}`}>
              <div className="flex items-center justify-between gap-sm">
                <p className="text-label-lg font-semibold text-text-primary">
                  {sessionParticipants.length ? 'Preparación del grupo' : 'Grupo presente'}
                </p>
                <span className={`shrink-0 rounded-full px-sm py-0.5 text-label-sm font-semibold ${readinessPercent === 100 && sessionParticipants.length
                  ? 'bg-semantic-hp/15 text-semantic-hp' : 'bg-surface-1 text-text-secondary'}`}>
                  {sessionParticipants.length ? `${readyCharacterCount}/${sessionParticipants.length} listos` : 'Sin fichas'}
                </span>
              </div>
              {!!sessionParticipants.length && <div className="mt-xs h-1.5 overflow-hidden rounded-full bg-surface-1"
                role="progressbar" aria-label="Preparación del grupo" aria-valuemin={0}
                aria-valuemax={sessionParticipants.length} aria-valuenow={readyCharacterCount}>
                <div className="h-full rounded-full bg-semantic-hp transition-[width] duration-300"
                  style={{ width: `${readinessPercent}%` }} />
              </div>}
              <p className="mt-xs text-label-sm text-text-secondary">
                {helpRequestedCharacters.length
                  ? `Piden ayuda: ${helpRequestedCharacters.map((character) => character.name).join(', ')}`
                  : sessionParticipants.length
                    ? 'Cada jugador confirma ficha y recursos desde la mesa.'
                    : 'Añade personajes presentes para revisar su preparación.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-xs">
              <button type="button" onClick={() => navigate('/')} className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-text-primary">Revisar personajes</button>
              <button type="button" onClick={() => navigate('/combate')} className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Abrir combate</button>
            </div>
          </div>
          <div className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
            <h2 className="epic-heading text-title-md text-accent-gold">Continuidad de sesión</h2>
            <p className="text-body-sm text-text-secondary">
              {topics.session?.nextEncounter
                ? `Próximo encuentro: ${topics.session.nextEncounter}`
                : 'No has anotado un próximo encuentro.'}
            </p>
            <div className="flex flex-wrap gap-xs" aria-label="Pendientes de continuidad">
              <span className="inline-flex items-center gap-xs rounded-full border border-outline/25 bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                <Icon name="campaign" size={14} className="text-accent-gold" />
                {(topics.session?.objectives || []).length} objetivos abiertos
              </span>
              <span className="inline-flex items-center gap-xs rounded-full border border-outline/25 bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                <Icon name="lightbulb" size={14} className="text-accent-gold" />
                {(topics.session?.clues || []).length} pistas pendientes
              </span>
            </div>
            {(sessionResumeBrief.lastTitle || sessionResumeBrief.lastObjective || sessionResumeBrief.lastDecisions) && (
              <div className="rounded border border-accent-gold/30 bg-surface-2 p-sm text-label-sm">
                <p className="font-semibold text-accent-gold">
                  Retomar{sessionResumeBrief.lastTitle ? `: ${sessionResumeBrief.lastTitle}` : ' última sesión'}
                </p>
                {sessionResumeBrief.lastObjective && (
                  <p className="mt-xs text-text-primary">
                    <strong>Último objetivo:</strong> {sessionResumeBrief.lastObjective}
                  </p>
                )}
                {sessionResumeBrief.lastDecisions && (
                  <p className="mt-xs whitespace-pre-wrap text-text-secondary">
                    <strong>Decisiones (privado):</strong> {sessionResumeBrief.lastDecisions}
                  </p>
                )}
                {sessionResumeBrief.hasUndatedArchives && (
                  <p className="mt-xs text-semantic-warning">
                    Hay sesiones archivadas sin fecha completa; se conservan en su orden guardado.
                  </p>
                )}
              </div>
            )}
            <div className="rounded bg-surface-2 p-sm">
              <p className="text-label-sm font-semibold text-text-primary">Cabos sueltos para revisar</p>
              {continuityNotices.length ? (
                <ul className="mt-xs flex flex-col gap-xs">
                  {continuityNotices.map((notice) => (
                    <li key={notice.id}>
                      <button
                        type="button"
                        onClick={() => openWorkspaceTab(notice.tab)}
                        className="min-h-11 w-full rounded bg-surface-1 px-sm text-left text-label-sm text-accent-gold"
                      >
                        {notice.text}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-xs text-label-sm text-text-secondary">No hay pendientes registrados.</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => openWorkspaceTab('session')}
              className="self-start px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:bg-surface-hover"
            >
              Continuar preparando sesión
            </button>
          </div>
            </div>
          </details>
        </section>

        <section
          hidden={dmArea !== 'preparar'}
          className={dmArea === 'preparar' ? 'scroll-mt-24' : 'hidden'}
        >
          <CampaignPrepBoard
            campaignCover={campaignCover}
            campaignName={activeCampaign?.name}
            startingPlace={sessionPrep.startingPlace}
            hook={sessionPrep.hook}
            places={prepPlaces}
            npcs={prepNpcs}
            clues={prepClues}
            onSelectTab={openWorkspaceTab}
          />
        </section>

        <section
          id="session-prep"
          hidden={dmArea !== 'preparar'}
          className={dmArea === 'preparar' ? 'scroll-mt-24 rounded-lg border border-accent-gold/35 bg-surface-1 p-md lg:p-lg' : 'hidden'}
        >
          <div className="flex flex-col gap-sm sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="text-label-sm font-semibold uppercase tracking-wider text-accent-gold">Preparación guiada</span>
              <h2 className="epic-heading mt-xs text-title-md text-text-primary">Prepara una primera sesión</h2>
              <p className="mt-xs max-w-3xl text-body-sm text-text-secondary">
                Un gancho, un obstáculo y un cierre bastan para empezar. Este borrador se guarda como nota privada del DM.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-xs">
              {activeSession && (
                <span className="rounded-full bg-semantic-hp/15 px-sm py-xs text-label-sm font-semibold text-semantic-hp">
                  Sesión en curso
                </span>
              )}
              <button
                type="button"
                onClick={startSession}
                className={`min-h-11 rounded px-md text-label-sm font-semibold ${
                  activeSession
                    ? 'bg-surface-2 text-text-primary'
                    : 'bg-accent-gold text-on-accent-gold'
                }`}
              >
                {activeSession ? 'Continuar partida' : 'Iniciar partida'}
              </button>
              <span className="rounded-full bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
                Paso {prepStep + 1} de 3
              </span>
            </div>
          </div>
          <p className="mt-xs text-label-sm text-text-secondary">
            {activeSession
              ? 'La partida ya está registrada. Continúa para volver a la escena y al seguimiento.'
              : 'Al iniciar se guarda la hora y la asistencia, y se abre el seguimiento de la mesa.'}
          </p>
          <div className="my-md grid grid-cols-3 gap-xs" aria-hidden="true">
            {[0, 1, 2].map((step) => (
              <span key={step} className={`h-1 rounded-full ${step <= prepStep ? 'bg-accent-gold' : 'bg-surface-2'}`} />
            ))}
          </div>
          {loaded && activeBook && loaded.id !== activeBook.id &&
            <button type="button" className="action-button action-button--quiet director-mode__quiet-action mb-sm" onClick={() => direct(loaded.id)}>
              <Icon name="auto_stories" size={18} /> Leer trama · {loaded.name}
            </button>}
          {campaignGuide && (
            <details className="mb-md rounded-lg border border-accent-gold/35 bg-surface-2 p-sm">
              <summary className="min-h-11 cursor-pointer py-xs text-label-lg font-semibold text-accent-gold">
                Guía cargada · {campaignGuide.name} (Nv. {campaignGuide.levelRange})
              </summary>
              <div className="mt-sm flex flex-col gap-sm border-t border-outline/20 pt-sm text-body-sm leading-relaxed text-text-secondary">
                <p>{campaignGuide.synopsis}</p>
                {campaignGuide.openingScene && (
                  <blockquote className="rounded border-l-2 border-accent-gold/60 bg-surface-1 px-sm py-xs italic">
                    {campaignGuide.openingScene}
                  </blockquote>
                )}
                {campaignGuide.chapters.length > 0 && (
                  <ol className="flex list-decimal flex-col gap-sm pl-lg">
                    {campaignGuide.chapters.map((chapter) => (
                      <li key={chapter.title}>
                        <strong className="text-text-primary">{chapter.title}.</strong>{' '}
                        {chapter.text}
                        {chapter.sessionPlan && (
                          <button
                            type="button"
                            onClick={() => prepareChapterSession(chapter)}
                            className="mt-xs flex min-h-11 items-center gap-xs rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold"
                          >
                            <Icon name="edit_note" size={16} />
                            Pasar a preparación
                          </button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
                {campaignGuide.twist && (
                  <p><strong className="text-text-primary">Revelación:</strong> {campaignGuide.twist}</p>
                )}
                {campaignGuide.encounters.length > 0 && (
                  <p><strong className="text-text-primary">Encuentros:</strong> {campaignGuide.encounters.join(' · ')}</p>
                )}
                {campaignGuide.rewards && (
                  <p><strong className="text-text-primary">Recompensas:</strong> {campaignGuide.rewards}</p>
                )}
                {campaignGuide.dmTips && (
                  <p className="text-semantic-hp"><strong>Consejo para el DM:</strong> {campaignGuide.dmTips}</p>
                )}
                <button
                  type="button"
                  onClick={() => updateSessionPrep({ campaignGuide: null })}
                  className="min-h-11 self-start rounded bg-surface-1 px-sm text-label-sm text-text-secondary"
                >
                  Quitar guía cargada
                </button>
              </div>
            </details>
          )}
          <div className="grid grid-cols-1 gap-sm lg:grid-cols-2">
            {(prepStep === 0
              ? [
                  ['hook', '1. El gancho', '¿Qué problema hace salir al grupo?'],
                  ['startingPlace', 'Dónde empieza', '¿Qué ve el grupo al llegar?'],
                ]
              : prepStep === 1
                ? [
                    ['obstacle', '2. El obstáculo', '¿Qué complica la misión o exige una decisión?'],
                    ['ally', 'Un rostro conocido', '¿Qué PNJ puede orientar o ayudar al grupo?'],
                  ]
                : [
                    ['climax', '3. El momento decisivo', '¿Qué situación cierra esta aventura?'],
                    ['nextLead', 'Una pista para después', '¿Qué pregunta queda abierta al final?'],
                  ]
            ).map(([key, label, help]) => (
              <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                <span className="font-semibold text-text-primary">{label}</span>
                <textarea
                  value={sessionPrep[key]}
                  onChange={(event) => updateSessionPrep({ [key]: event.target.value })}
                  placeholder={help}
                  rows={2}
                  className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                />
              </label>
            ))}
          </div>
          <div className="mt-md flex flex-col gap-xs sm:flex-row sm:justify-between">
            <button
              type="button"
              onClick={() => setPrepStep((step) => Math.max(0, step - 1))}
              disabled={prepStep === 0}
              className="min-h-11 rounded border border-outline/35 bg-surface-2 px-md text-label-sm font-semibold text-text-secondary disabled:opacity-40"
            >
              Paso anterior
            </button>
            <button
              type="button"
              onClick={() => {
                if (prepStep < 2) setPrepStep((step) => step + 1);
                else {
                  updateSessionPrep({ completedAt: new Date().toISOString() });
                  setPrepStep(0);
                  toast('Guía de sesión guardada en las notas privadas del DM', 'heal');
                }
              }}
              className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold"
            >
              {prepStep < 2 ? 'Siguiente paso' : 'Terminar y guardar'}
            </button>
          </div>
        </section>

        <section
          hidden={dmArea !== 'preparar'}
          className={dmArea === 'preparar' ? 'flex flex-col gap-sm rounded-lg border-subtle bg-surface-1 p-md' : 'hidden'}
        >
          <div className="flex flex-wrap items-center justify-between gap-sm">
            <div>
              <h2 className="epic-heading text-title-md text-accent-gold">
                Campañas por Nivel del Grupo (Nivel medio: {avgPartyLevel})
              </h2>
              <p className="text-label-sm text-text-secondary">
                Selecciona una aventura acorde al nivel de tus jugadores para cargar sus misiones, PNJs y lugares.
              </p>
            </div>
            <div className="flex items-center gap-xs">
              {[
                ['recommended', `Recomendadas (Nv. ${avgPartyLevel})`],
                ['all', 'Todas'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setModuleFilter(key)}
                  className={`px-sm py-xs rounded-full text-label-sm font-semibold ${
                    moduleFilter === key
                      ? 'bg-accent-gold text-on-accent-gold'
                      : 'bg-surface-2 text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-sm">
            {visibleModules.map((mod) => {
              const isRec = avgPartyLevel >= mod.minLevel && avgPartyLevel <= mod.maxLevel;
              return (
                <div
                  key={mod.id}
                  className={`p-sm rounded bg-surface-2 border flex flex-col justify-between gap-sm ${
                    isRec ? 'border-accent-gold/50' : 'border-subtle'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-xs">
                      <span className="text-label-sm font-bold text-accent-gold">
                        Nv. {mod.minLevel}–{mod.maxLevel}
                      </span>
                      <div className="flex flex-wrap justify-end gap-xs">
                        {mod.fromPdf && (
                          <span className="rounded bg-accent-gold/10 px-1.5 py-0.5 text-label-sm font-semibold text-accent-gold">
                            PDF
                          </span>
                        )}
                        {mod.original && (
                          <span className="rounded bg-accent-gold/10 px-1.5 py-0.5 text-label-sm font-semibold text-accent-gold">
                            Original
                          </span>
                        )}
                        {isRec && (
                          <span className="rounded bg-semantic-hp/20 px-1.5 py-0.5 text-label-sm font-semibold text-semantic-hp">
                            Recomendada
                          </span>
                        )}
                      </div>
                    </div>
                    <h3 className="font-semibold text-text-primary text-body-md mt-0.5">{mod.name}</h3>
                    <p className="text-label-sm text-text-muted">{mod.theme}</p>
                    <p className="text-label-sm text-text-secondary mt-1">{mod.summary}</p>
                    <details className="mt-2 text-body-sm leading-relaxed text-text-secondary">
                      <summary className="min-h-11 cursor-pointer py-xs text-label-lg font-semibold text-accent-gold">
                        {mod.original ? 'Leer campaña completa' : mod.fromPdf ? 'Guía rápida del PDF' : 'Guía rápida del DM'}
                      </summary>
                      <div className="mt-1.5 flex flex-col gap-sm border-t border-outline/20 pt-sm">
                        {mod.synopsis && (
                          <>
                            <div>
                              <h4 className="font-semibold text-text-primary">Premisa</h4>
                              <p>{mod.synopsis}</p>
                            </div>
                            <div className="rounded border-l-2 border-accent-gold/60 bg-surface-1 px-sm py-xs">
                              <h4 className="font-semibold text-text-primary">Texto de apertura para leer</h4>
                              <p className="mt-xs italic">{mod.openingScene}</p>
                            </div>
                            <div>
                              <h4 className="font-semibold text-text-primary">Desarrollo por capítulos</h4>
                              <ol className="mt-xs flex list-decimal flex-col gap-sm pl-lg">
                                {(mod.chapters || []).map((chapter) => (
                                  <li key={chapter.title}>
                                    <strong className="text-text-primary">{chapter.title}.</strong>{' '}
                                    {chapter.text}
                                  </li>
                                ))}
                              </ol>
                            </div>
                            {mod.twist && (
                              <p>
                                <strong className="text-text-primary">Lo que no parece:</strong>{' '}
                                {mod.twist}
                              </p>
                            )}
                          </>
                        )}
                        {mod.hook && <p><strong className="text-text-primary">Gancho:</strong> {mod.hook}</p>}
                        {mod.antagonist && <p><strong className="text-text-primary">Antagonista:</strong> {mod.antagonist}</p>}
                        {!mod.fromPdf && mod.encounters?.length > 0 && <p><strong className="text-text-primary">Encuentros:</strong> {mod.encounters.join(' · ')}</p>}
                        {mod.rewards && <p><strong className="text-text-primary">Recompensas:</strong> {mod.rewards}</p>}
                        {mod.dmTips && <p className="text-semantic-hp"><strong>Tip DM:</strong> {mod.dmTips}</p>}
                        {mod.fromPdf && (
                          <p className="text-label-sm text-text-secondary">
                            PDF formateado con {mod.chapters?.length || 0} capítulos. Al cargar la campaña, el PDF se añade a la lista para leer sus secciones y dirigir sus escenas.
                          </p>
                        )}
                      </div>
                    </details>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCampaignModuleToLoad(mod)}
                    className="w-full py-xs rounded bg-surface-1 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                  >
                    Revisar y cargar
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <div
          id="dm-workspace"
          hidden={dmArea !== 'mesa' && dmArea !== 'preparar'}
          className={dmArea === 'mesa' || dmArea === 'preparar'
            ? 'grid grid-cols-1 items-start gap-lg scroll-mt-24'
            : 'hidden'}
        >
          {/* Grupo en vivo */}
          <section hidden={dmArea !== 'mesa'} className={dmArea === 'mesa' ? 'flex flex-col gap-md' : 'hidden'}>
            {activeCampaign?.isRemote && activeCampaign.role === 'owner' && (
              <details className="rounded-lg border border-outline/30 bg-surface-1 p-sm">
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-sm text-body-sm font-semibold text-text-primary">
                  <span className="flex min-w-0 items-center gap-xs">
                    <Icon name="groups" size={18} className="shrink-0 text-accent-gold" />
                    <span className="truncate">Integrantes de la campaña</span>
                  </span>
                  <span className="shrink-0 text-label-sm text-text-secondary">
                    {participantRoster.status === 'ready' && participantRoster.campaignId === activeCampaign.id
                      ? participantRoster.participants.length
                      : participantRoster.status === 'error' && participantRoster.campaignId === activeCampaign.id ? 'Revisar' : 'Cargando…'}
                  </span>
                </summary>
                {(participantRoster.campaignId !== activeCampaign.id || participantRoster.status === 'idle') && (
                  <p className="mt-xs text-label-sm text-text-secondary" role="status">Cargando integrantes…</p>
                )}
                {participantRoster.status === 'error' && participantRoster.campaignId === activeCampaign.id && (
                  <div className="mt-xs flex flex-col items-start gap-xs rounded border border-semantic-warning/35 bg-semantic-warning/10 p-sm sm:flex-row sm:items-center sm:justify-between" role="status">
                    <p className="text-label-sm text-text-secondary">{participantRoster.error}</p>
                    <button type="button" onClick={() => {
                      setParticipantRoster({ campaignId: activeCampaign.id, status: 'loading', participants: [], assignments: [], assignmentsStatus: 'idle', assignmentsError: '', error: '' });
                      setParticipantRosterRetry((current) => current + 1);
                    }} className="inline-flex min-h-10 shrink-0 items-center gap-xs rounded border border-outline/35 bg-surface-1 px-sm text-label-sm font-semibold text-text-primary hover:text-accent-gold">
                      <Icon name="refresh" size={16} /> Reintentar
                    </button>
                  </div>
                )}
                {participantRoster.status === 'loading' && participantRoster.campaignId === activeCampaign.id && (
                  <p className="mt-xs text-label-sm text-text-secondary" role="status">Cargando integrantes…</p>
                )}
                {participantRoster.status === 'ready' && participantRoster.campaignId === activeCampaign.id && (
                  <>
                    {participantRoster.assignmentsStatus === 'unavailable' && (
                      <p className="mt-sm rounded border border-semantic-warning/30 bg-semantic-warning/10 p-sm text-label-sm text-text-secondary" role="status">
                        El roster está disponible. Para asignar fichas, ejecuta <code className="rounded bg-surface-1 px-1">supabase_character_assignments.sql</code> en Supabase.
                      </p>
                    )}
                    {participantRoster.assignmentsStatus === 'error' && (
                      <div className="mt-sm flex flex-col gap-xs rounded border border-semantic-warning/30 bg-semantic-warning/10 p-sm sm:flex-row sm:items-center sm:justify-between" role="status">
                        <p className="text-label-sm text-text-secondary">{participantRoster.assignmentsError || 'No se pudieron consultar las asignaciones.'}</p>
                        <button type="button" onClick={reloadParticipantRoster} className="min-h-10 shrink-0 rounded border border-outline/35 bg-surface-1 px-sm text-label-sm font-semibold text-text-primary hover:text-accent-gold">Reintentar</button>
                      </div>
                    )}
                    {assignmentFeedback && <p className="mt-sm text-label-sm text-semantic-hp" role="status" aria-live="polite">{assignmentFeedback}</p>}
                    <CharacterRequests key={activeCampaign.id} cid={activeCampaign.id} participants={participantRoster.participants} onChange={reloadParticipantRoster} />
                    {participantRoster.participants.length ? (
                      <ul className="mt-sm grid gap-xs sm:grid-cols-2 xl:grid-cols-3" aria-label="Integrantes de la campaña">
                        {participantRoster.participants.map((participant) => {
                          const isConnected = Array.isArray(onlineUsers) && onlineUsers.includes(participant.user_id);
                          const connectionLabel = onlineUsers == null ? 'Estado sin datos' : isConnected ? 'Conectado' : 'Desconectado';
                          const avatar = PROFILE_AVATARS.find((choice) => choice.key === participant.avatar_key);
                          const assigned = participantRoster.assignments.filter((entry) => entry.user_id === participant.user_id);
                          const otherAssignmentOwners = new Map(
                            participantRoster.assignments
                              .filter((entry) => entry.user_id !== participant.user_id)
                              .map((entry) => [entry.character_id, participantRoster.participants.find((owner) => owner.user_id === entry.user_id)?.display_name || 'otro integrante']),
                          );
                          const characterOptions = [
                            { value: '', label: 'Elegir ficha…' },
                            ...characters.map((character) => ({
                              value: character.id,
                              label: `${character.name || 'Personaje'}${otherAssignmentOwners.has(character.id) ? ` · asignada a ${otherAssignmentOwners.get(character.id)}` : ''}`,
                            })),
                          ];
                          const selectedCharacterAssignment = participantRoster.assignments.find(
                            (entry) => entry.character_id === assignmentDrafts[participant.user_id],
                          );
                          const selectedCharacterAlreadyAssignedHere = selectedCharacterAssignment?.user_id === participant.user_id;
                          const selectedCharacterNeedsReassignment = selectedCharacterAssignment && !selectedCharacterAlreadyAssignedHere;
                          return (
                            <li key={participant.user_id} className="min-w-0 rounded-md border border-outline/25 bg-surface-2 p-sm">
                              <div className="flex min-w-0 items-center gap-sm">
                                <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-accent-gold/30 bg-accent-gold/10 text-label-sm font-semibold text-accent-gold">
                                  {avatar ? <Icon name={avatar.key} size={20} /> : <span aria-hidden="true">{getProfileInitials(participant.display_name)}</span>}
                                  {!avatar && participant.avatar_url && <img
                                    src={participant.avatar_url}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                    onError={(event) => { event.currentTarget.style.display = 'none'; }}
                                    className="absolute h-10 w-10 rounded-full object-cover"
                                  />}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-body-sm font-semibold text-text-primary">{participant.display_name || 'Aventurero'}</span>
                                  <span className="mt-0.5 flex flex-wrap items-center gap-x-xs text-label-sm text-text-secondary">
                                    <span>{participant.role === 'owner' ? 'DM' : 'Jugador'}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className={isConnected ? 'text-semantic-hp' : ''}>{connectionLabel}</span>
                                  </span>
                                </span>
                              </div>
                              {participantRoster.assignmentsStatus === 'ready' && (
                                <div className="mt-sm border-t border-outline/20 pt-sm">
                                  <span className="text-label-sm font-semibold text-text-secondary">Fichas asignadas</span>
                                  {assigned.length ? (
                                    <ul className="mt-xs flex flex-wrap gap-xs">
                                      {assigned.map((entry) => {
                                        const hero = characters.find((character) => character.id === entry.character_id);
                                        const readiness = readinessByCharacter[entry.character_id];
                                        const status = readiness?.needsHelp ? 'Pide ayuda' : readiness?.sheetReady && readiness?.resourcesReady ? 'Listo' : 'En preparación';
                                        const characterName = hero ? [hero.name, hero.classLine, status].filter(Boolean).join(' · ') : 'Ficha no disponible';
                                        const busy = assignmentBusyKey === entry.character_id;
                                        return (
                                          <li key={entry.character_id}>
                                            <button
                                              type="button"
                                              disabled={Boolean(assignmentBusyKey)}
                                              onClick={() => releaseParticipantCharacter(entry.character_id)}
                                              aria-label={`Liberar ${characterName} de ${participant.display_name || 'este integrante'}`}
                                              title="Liberar asignación"
                                              className="inline-flex min-h-9 items-center gap-1 rounded-full border border-outline/30 bg-surface-1 px-xs text-label-sm text-text-primary hover:border-semantic-danger/50 hover:text-semantic-danger disabled:opacity-50"
                                            >
                                              {busy ? <Icon name="progress_activity" size={15} className="motion-safe:animate-spin" /> : <Icon name="close" size={15} />}
                                              <span>{characterName}</span>
                                            </button>
                                          </li>
                                        );
                                      })}
                                    </ul>
                                  ) : <p className="mt-xs text-label-sm text-text-muted">Sin fichas asignadas.</p>}
                                  <div className="mt-xs grid grid-cols-[minmax(0,1fr)_auto] gap-xs">
                                    <AppSelect
                                      ariaLabel={`Elegir ficha para ${participant.display_name || 'integrante'}`}
                                      value={assignmentDrafts[participant.user_id] || ''}
                                      options={characterOptions}
                                      onChange={(value) => setAssignmentDrafts((current) => ({ ...current, [participant.user_id]: value }))}
                                      disabled={Boolean(assignmentBusyKey) || characters.length === 0}
                                    />
                                    <button
                                      type="button"
                                      onClick={() => assignParticipantCharacter(participant.user_id)}
                                      disabled={!assignmentDrafts[participant.user_id] || selectedCharacterAlreadyAssignedHere || Boolean(assignmentBusyKey)}
                                      className="inline-flex min-h-11 items-center gap-1 rounded border border-accent-gold/35 bg-accent-gold/10 px-sm text-label-sm font-semibold text-accent-gold hover:bg-accent-gold/15 disabled:cursor-not-allowed disabled:opacity-45"
                                    >
                                      <Icon name={assignmentBusyKey === participant.user_id ? 'progress_activity' : selectedCharacterNeedsReassignment ? 'swap_horiz' : 'person_add'} size={16} className={assignmentBusyKey === participant.user_id ? 'motion-safe:animate-spin' : ''} />
                                      {selectedCharacterAlreadyAssignedHere ? 'Asignado' : selectedCharacterNeedsReassignment ? 'Reasignar' : 'Asignar'}
                                    </button>
                                  </div>
                                </div>
                              )}
                              {participant.role === 'member' && <RemoveParticipant cid={activeCampaign.id} participant={participant} onChange={reloadParticipantRoster} />}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-xs text-label-sm text-text-secondary">No hay integrantes disponibles para mostrar.</p>
                    )}
                  </>
                )}
              </details>
            )}
            <h2 className="epic-heading text-title-md text-accent-gold">
              Grupo en vivo ({characters.filter((hero) => topics.attendance[hero.id] !== false).length}/{characters.length})
            </h2>
            {characters.length === 0 ? (
              <EmptyState
                icon="group_add"
                loading={isCampaignLoading}
                title={isCampaignLoading
                  ? 'Cargando personajes'
                  : 'Aún no hay personajes en el grupo'}
                description={isCampaignLoading
                  ? 'Espera un momento mientras se cargan las fichas de la campaña.'
                  : 'Crea la primera ficha o importa personajes para preparar la sesión.'}
                actionLabel={isCampaignLoading ? undefined : 'Crear personaje'}
                onAction={isCampaignLoading
                  ? undefined
                  : () => navigate('/forja')}
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                {characters.map((hero) => {
                  const isPresent = topics.attendance[hero.id] !== false;
                  const slotSummary = Object.entries(hero.slots || {})
                    .map(([lvl, arr]) => `Nv.${lvl}: ${arr.filter(Boolean).length}/${arr.length}`)
                    .join(' · ');
                  return (
                    <article
                      key={hero.id}
                      className={`bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm ${isPresent ? '' : 'opacity-60'}`}
                    >
                      <div className="flex items-start justify-between gap-sm">
                        <div className="min-w-0">
                          <h3 className="epic-heading text-title-md text-text-primary truncate">
                            {hero.name}
                          </h3>
                          <p className="flex flex-wrap items-center gap-1 text-label-sm text-text-secondary">
                            <span className="truncate">{hero.classLine}</span>
                            <span aria-hidden="true">·</span>
                            <ArmorShield value={hero.ac} showLabel={false} className="h-7 w-[1.4rem]" />
                            <span aria-hidden="true">·</span>
                            <span>{effectiveSpeedMeters(hero).toLocaleString('es-ES')} m</span>
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-xs shrink-0">
                          <button
                            onClick={() => navigate(`/hoja/${hero.id}`)}
                            className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50"
                          >
                            Hoja
                          </button>
                          <label className="inline-flex min-h-11 items-center gap-xs text-label-sm text-text-secondary">
                            <input
                              type="checkbox"
                              checked={isPresent}
                              onChange={(event) => setTopics((current) => ({
                                ...current,
                                attendance: { ...current.attendance, [hero.id]: event.target.checked },
                              }))}
                              aria-label={`${hero.name} participa en esta sesión`}
                            />
                            Hoy
                          </label>
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between text-label-sm mb-1 tabular-data">
                          <span className="text-text-secondary">PG</span>
                          <span className={`font-bold ${hpTextClass(hero)}`}>
                            {effectiveCurrentHp(hero)}/{effectiveMaxHp(hero)}
                            {(hero.hp.temp || 0) > 0 && (
                              <span className="text-semantic-hp ml-1">+{hero.hp.temp}</span>
                            )}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                          <LifeFill pct={hpPct(hero)} tone={hpBarClass(hero)} value={effectiveCurrentHp(hero)} />
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {[-5, -1, 1, 5].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => adjustHeroHp(hero, amt)}
                            className={`flex-1 py-0.5 rounded text-label-sm font-semibold tabular-data ${
                              amt > 0
                                ? 'bg-semantic-hp/15 text-semantic-hp border border-semantic-hp/40'
                                : 'bg-semantic-danger/15 text-semantic-danger border border-semantic-danger/40'
                            }`}
                          >
                            {amt > 0 ? `+${amt}` : amt}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-xs text-label-sm text-text-secondary tabular-data">
                        <span>Perc: {passivePerception(hero)}</span>
                        <span>· Inv: {passiveInvestigation(hero)}</span>
                        <span>· Persp: {passiveInsight(hero)}</span>
                      </div>

                      {slotSummary && (
                        <p className="text-label-sm text-semantic-magic tabular-data">{slotSummary}</p>
                      )}

                      {(hero.concentration || (hero.conditions || []).length > 0) && (
                        <div className="flex flex-wrap gap-1">
                          {hero.concentration && (
                            <span className="px-2 py-0.5 rounded-full bg-semantic-magic/20 text-semantic-magic text-label-sm">
                              Conc: {hero.concentration}
                            </span>
                          )}
                          {(hero.conditions || []).map((c) => (
                            <span
                              key={c}
                              className="px-2 py-0.5 rounded-full bg-semantic-warning/20 text-semantic-warning text-label-sm"
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      )}
                      {readinessByCharacter[hero.id] && (
                        <p className={`text-label-sm ${
                          readinessByCharacter[hero.id].needsHelp
                            ? 'text-semantic-warning'
                            : readinessByCharacter[hero.id].sheetReady && readinessByCharacter[hero.id].resourcesReady
                              ? 'text-semantic-hp'
                              : 'text-text-muted'
                        }`}>
                          {readinessByCharacter[hero.id].needsHelp
                            ? 'Necesita ayuda antes de jugar'
                            : readinessByCharacter[hero.id].sheetReady && readinessByCharacter[hero.id].resourcesReady
                              ? 'Preparación confirmada'
                              : 'Preparación incompleta'}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Archivo de campaña */}
          <aside
            id="campaign-topics"
            hidden={dmArea !== 'preparar'}
            className={dmArea === 'preparar' ? 'flex flex-col gap-md rounded-lg border-ornate bg-surface-1 p-md' : 'hidden'}
          >
            <div>
              <h2 className="epic-heading text-title-md text-accent-gold">Archivo de campaña</h2>
              <p className="text-body-sm text-text-secondary">
                Edita misiones, PNJ, lugares y notas de la sesión.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-0.5 rounded bg-surface-2 border-subtle">
              {[
                ['quests', `Misiones (${topics.quests.length})`],
                ['npcs', `PNJs (${topics.npcs.length})`],
                ['places', `Lugares (${topics.places.length})`],
                ['session', 'Sesión'],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`py-xs rounded text-label-sm font-semibold ${
                    tab === key
                      ? 'bg-accent-gold text-on-accent-gold'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'quests' && (
              <div className="flex flex-col gap-sm">
                <form onSubmit={addQuest} className="flex flex-col gap-xs">
                  <input
                    type="text"
                    value={questForm.title}
                    onChange={(e) => setQuestForm((f) => ({ ...f, title: e.target.value }))}
                    aria-label="Nombre de la misión"
                    placeholder="Nueva misión o trama..."
                    className="min-h-11 w-full rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                  />
                  <details className="rounded bg-surface-2 px-sm">
                    <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-sm text-label-sm text-text-secondary">
                      Asignar a personajes
                      <span>{questForm.characterIds.length ? `${questForm.characterIds.length} seleccionados` : 'Todo el grupo'}</span>
                    </summary>
                    <div className="grid grid-cols-1 gap-xs pb-sm sm:grid-cols-2">
                      {characters.map((character) => (
                        <label key={character.id} className="flex min-h-11 items-center gap-sm rounded bg-surface-1 px-sm text-body-sm text-text-primary">
                          <input
                            type="checkbox"
                            checked={questForm.characterIds.includes(character.id)}
                            onChange={(event) => setQuestForm((current) => ({
                              ...current,
                              characterIds: event.target.checked
                                ? [...current.characterIds, character.id]
                                : current.characterIds.filter((id) => id !== character.id),
                            }))}
                          />
                          {character.name}
                        </label>
                      ))}
                    </div>
                  </details>
                  <label className="flex min-h-11 items-center gap-sm text-body-sm text-text-secondary">
                    <input
                      type="checkbox"
                      checked={questForm.publish}
                      onChange={(event) => setQuestForm((current) => ({ ...current, publish: event.target.checked }))}
                    />
                    Compartir misión y progreso con el grupo
                  </label>
                  <button
                    type="submit"
                    className="min-h-11 w-full rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                  >
                    Añadir misión
                  </button>
                </form>
                <div className="flex flex-col gap-xs max-h-96 overflow-y-auto">
                  {topics.quests.map((q) => {
                    const progressByCharacter =
                      topics.playerQuests.find((item) => item.id === q.id)?.progressByCharacter ||
                      q.progressByCharacter ||
                      {};
                    const progressNames = Object.entries(progressByCharacter)
                      .filter(([, progressed]) => progressed)
                      .map(([characterId]) => characters.find((character) => character.id === characterId)?.name)
                      .filter(Boolean);
                    return (
                      <div
                        key={q.id}
                        className="flex flex-col gap-xs p-sm rounded bg-surface-2 border-subtle text-body-sm"
                      >
                      <div className="flex items-center justify-between gap-sm">
                        <span className="min-w-0 text-text-primary">{q.title}</span>
                        <div className="flex shrink-0 items-center gap-xs">
                          <button
                            type="button"
                            onClick={() => cycleQuestStatus(q.id)}
                            className={`min-h-11 rounded-full px-sm text-label-sm font-semibold ${
                              q.status === 'Completada'
                                ? 'bg-semantic-hp/20 text-semantic-hp'
                                : q.status === 'Fallida'
                                  ? 'bg-semantic-danger/20 text-semantic-danger'
                                  : 'bg-accent-gold/20 text-accent-gold'
                            }`}
                          >
                            {q.status}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteQuest(q.id)}
                            aria-label={`Eliminar misión ${q.title}`}
                            className="min-h-11 min-w-11 rounded text-text-muted hover:text-semantic-danger"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <p className="text-label-sm text-text-muted">
                        {q.characterIds?.length
                          ? `Asignada a: ${characters.filter((character) => q.characterIds.includes(character.id)).map((character) => character.name).join(', ')}`
                          : 'Asignada a todo el grupo'}
                        {' · '}
                        {topics.playerQuests.some((item) => item.id === q.id) ? 'Visible para jugadores' : 'Privada'}
                      </p>
                      {progressNames.length > 0 && (
                        <p className="text-label-sm text-semantic-hp">
                          Avance reportado: {progressNames.join(', ')}
                        </p>
                      )}
                      {q.consequenceNotes?.length > 0 && (
                        <p className="text-label-sm text-accent-gold">
                          Consecuencia: {q.consequenceNotes.at(-1).text}
                        </p>
                      )}
                      </div>
                    );
                  })}
                  {topics.quests.length === 0 && (
                    <p className="text-label-sm text-text-muted">Sin misiones registradas.</p>
                  )}
                </div>
              </div>
            )}

            {tab === 'npcs' && (
              <div className="flex flex-col gap-sm">
                <form onSubmit={addNpc} className="flex flex-col gap-xs">
                  <div className="grid grid-cols-1 gap-xs sm:grid-cols-2">
                    <input
                      type="text"
                      value={npcForm.name}
                      onChange={(e) => setNpcForm((f) => ({ ...f, name: e.target.value }))}
                      aria-label="Nombre del PNJ"
                      placeholder="Nombre del PNJ"
                      className="min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
                    />
                    <select
                      value={npcForm.attitude}
                      onChange={(e) => setNpcForm((f) => ({ ...f, attitude: e.target.value }))}
                      aria-label="Actitud del PNJ"
                      className="min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
                    >
                      <option value="Aliado">Aliado</option>
                      <option value="Neutral">Neutral</option>
                      <option value="Hostil">Hostil</option>
                    </select>
                  </div>
                  <div className="flex items-center gap-xs">
                    <input
                      type="text"
                      value={npcForm.role}
                      onChange={(e) => setNpcForm((f) => ({ ...f, role: e.target.value }))}
                      aria-label="Rol privado del PNJ"
                      placeholder="Rol o ubicación (ej. Tabernero en Baldur)"
                      className="min-h-11 flex-1 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
                    <input
                      type="text"
                      value={npcForm.voice}
                      onChange={(e) => setNpcForm((f) => ({ ...f, voice: e.target.value }))}
                      aria-label="Voz privada del PNJ"
                      placeholder="Voz o gesto distintivo"
                      className="min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
                    />
                    <input
                      type="text"
                      value={npcForm.motivation}
                      onChange={(e) => setNpcForm((f) => ({ ...f, motivation: e.target.value }))}
                      aria-label="Motivación privada del PNJ"
                      placeholder="Motivación o deseo"
                      className="min-h-11 rounded bg-surface-2 border-subtle px-sm text-body-sm text-text-primary"
                    />
                  </div>
                  <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                    Lo que ya conocen los jugadores
                    <textarea
                      rows={2}
                      value={npcForm.publicDescription}
                      onChange={(event) => setNpcForm((current) => ({ ...current, publicDescription: event.target.value }))}
                      placeholder="Solo este texto se compartirá en la tarjeta pública."
                      className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-xs">
                    {npcForm.portrait && (
                      <img
                        src={npcForm.portrait}
                        alt="Vista previa del retrato del PNJ"
                        className="h-14 w-14 rounded object-cover"
                      />
                    )}
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-xs rounded bg-surface-2 px-sm text-label-sm text-text-secondary">
                      <Icon name="image" size={16} />
                      {npcForm.portrait ? 'Cambiar retrato' : 'Añadir retrato'}
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="Añadir retrato del PNJ"
                        className="sr-only"
                        onChange={(event) => handleTopicImageChange(event, 'portrait', setNpcForm)}
                      />
                    </label>
                    {npcForm.portrait && (
                      <button
                        type="button"
                        onClick={() => setNpcForm((current) => ({ ...current, portrait: null }))}
                        className="min-h-11 px-sm text-label-sm text-semantic-danger"
                      >
                        Quitar retrato
                      </button>
                    )}
                  </div>
                  <p className="text-label-sm text-text-muted">
                    La voz, motivación y notas del DM permanecen privadas.
                  </p>
                  <button
                    type="submit"
                    className="min-h-11 w-full rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                  >
                    Añadir PNJ privado
                  </button>
                </form>
                <div className="flex flex-col gap-xs max-h-96 overflow-y-auto">
                  {topics.npcs.map((n) => (
                    <div
                      key={n.id}
                      className="flex flex-col gap-sm p-sm rounded bg-surface-2 border-subtle text-body-sm"
                    >
                      <div className="flex items-start justify-between gap-sm">
                        <div className="flex min-w-0 items-start gap-sm">
                          {n.portrait ? (
                            <img
                              src={n.portrait}
                              alt={`Retrato de ${n.name}`}
                              className="h-16 w-14 shrink-0 rounded object-cover"
                            />
                          ) : (
                            <span className="flex h-16 w-14 shrink-0 items-center justify-center rounded bg-surface-1 text-text-muted">
                              <Icon name="person" size={20} />
                            </span>
                          )}
                          <div className="min-w-0">
                          <p className="font-semibold text-text-primary break-words">{n.name}</p>
                          {n.role && <p className="text-label-sm text-text-secondary">{n.role}</p>}
                          {n.voice && <p className="text-label-sm text-text-secondary">Voz: {n.voice}</p>}
                          {n.motivation && <p className="text-label-sm text-text-secondary">Busca: {n.motivation}</p>}
                          {n.relationshipNote && <p className="text-label-sm text-accent-gold">Relación: {n.relationshipNote}</p>}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-label-sm font-semibold ${
                            n.attitude === 'Aliado'
                              ? 'bg-semantic-hp/20 text-semantic-hp'
                              : n.attitude === 'Hostil'
                                ? 'bg-semantic-danger/20 text-semantic-danger'
                                : 'bg-surface-1 text-text-secondary'
                          }`}
                        >
                          {n.attitude}
                        </span>
                      </div>
                      <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        Descripción pública
                        <textarea
                          rows={2}
                          value={n.publicDescription || ''}
                          onChange={(event) => setTopics((current) => ({
                            ...current,
                            npcs: current.npcs.map((npc) => npc.id === n.id
                              ? { ...npc, publicDescription: event.target.value }
                              : npc),
                          }))}
                          className="min-h-20 resize-y rounded bg-surface-1 px-sm py-xs text-body-sm text-text-primary"
                        />
                      </label>
                      <div className="flex flex-col gap-xs sm:flex-row">
                        <button
                          type="button"
                          onClick={() => publishNpcCard(n)}
                          className="min-h-11 flex-1 rounded bg-semantic-magic/15 px-sm text-label-sm text-semantic-magic"
                        >
                          {topics.playerNpcs.some((npc) => npc.id === n.id)
                            ? 'Actualizar tarjeta pública'
                            : 'Publicar tarjeta'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteNpc(n.id)}
                          aria-label={`Eliminar PNJ ${n.name}`}
                          className="min-h-11 rounded px-sm text-label-sm text-semantic-danger"
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>
                  ))}
                  {topics.npcs.length === 0 && (
                    <p className="text-label-sm text-text-muted">Sin PNJs registrados.</p>
                  )}
                </div>
              </div>
            )}

            {tab === 'session' && (
              <div className="flex flex-col gap-md">
                {activeSession && (
                  <section className="rounded-lg border border-semantic-hp/40 bg-semantic-hp/10 p-md">
                    <div className="flex flex-wrap items-start justify-between gap-sm">
                      <div>
                        <span className="text-label-sm font-semibold uppercase tracking-wider text-semantic-hp">
                          Sesión en curso
                        </span>
                        <h3 className="mt-xs text-label-lg font-semibold text-text-primary">
                          {topics.session.title || 'Sesión actual'}
                        </h3>
                        {topics.session.startedAt && (
                          <p className="mt-xs text-label-sm text-text-secondary">
                            Iniciada el {new Date(topics.session.startedAt).toLocaleString('es-ES')}
                          </p>
                        )}
                      </div>
                      <span className="rounded-full bg-surface-1 px-sm py-xs text-label-sm text-text-secondary">
                        {(Array.isArray(topics.session.attendees)
                          ? topics.session.attendees.filter((attendee) => attendee.present).length
                          : sessionParticipants.length)} presentes
                      </span>
                    </div>
                    {topics.session.objective && (
                      <p className="mt-sm text-body-sm text-text-primary">
                        <strong>Objetivo:</strong> {topics.session.objective}
                      </p>
                    )}
                    {Array.isArray(topics.session.attendees) && topics.session.attendees.length > 0 && (
                      <p className="mt-xs text-label-sm text-text-secondary">
                        Asistencia capturada:{' '}
                        {topics.session.attendees
                          .filter((attendee) => attendee.present)
                          .map((attendee) => attendee.name)
                          .join(', ') || 'sin asistentes'}
                      </p>
                    )}
                    {topics.session.sceneTitle && (
                      <p className="mt-xs text-body-sm text-text-primary">
                        <strong>Escena:</strong> {topics.session.sceneTitle}
                      </p>
                    )}
                    {topics.session.openingScene && (
                      <details className="mt-sm">
                        <summary className="min-h-11 cursor-pointer py-xs text-label-sm font-semibold text-accent-gold">
                          Ver escena de apertura
                        </summary>
                        <p className="whitespace-pre-wrap text-body-sm leading-relaxed text-text-secondary">
                          {topics.session.openingScene}
                        </p>
                      </details>
                    )}
                    <div className="mt-md flex flex-wrap gap-xs">
                      <button
                        type="button"
                        onClick={() => navigate('/dm?tool=timer')}
                        className="min-h-11 rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold"
                      >
                        Abrir temporizador
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/combate')}
                        className="min-h-11 rounded bg-surface-1 px-sm text-label-sm font-semibold text-text-primary"
                      >
                        Abrir iniciativa
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          prepareSessionWrapUp();
                          openWorkspaceTab('archive');
                        }}
                        className="min-h-11 rounded bg-surface-1 px-sm text-label-sm font-semibold text-text-primary"
                      >
                        Preparar resumen de cierre
                      </button>
                    </div>
                  </section>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
                  {[
                    ['clock', 'Reloj de sesión'],
                    ['nextEncounter', 'Próximo encuentro'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      {label}
                      {key === 'clock' ? (
                        <input
                          type="number"
                          min="0"
                          value={topics.session?.clock || 0}
                          onChange={(e) => updateSession({ clock: Math.max(0, Number(e.target.value) || 0) })}
                          className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data"
                        />
                      ) : (
                        <input
                          type="text"
                          value={topics.session?.nextEncounter || ''}
                          onChange={(e) => updateSession({ nextEncounter: e.target.value })}
                          placeholder="Ej. Emboscada en el puente"
                          className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                        />
                      )}
                    </label>
                  ))}
                </div>

                {[
                  ['objective', 'objectives', 'Objetivos'],
                  ['clue', 'clues', 'Pistas pendientes'],
                  ['npc', 'npcNotes', 'Notas de PNJs'],
                ].map(([field, key, label]) => (
                  <div key={key} className="flex flex-col gap-xs">
                    <span className="text-label-sm text-accent-gold font-semibold">{label}</span>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const value = sessionText[field].trim();
                        if (!value) return;
                        updateSession({ [key]: [...(topics.session?.[key] || []), value] });
                        setSessionText((current) => ({ ...current, [field]: '' }));
                      }}
                      className="flex items-center gap-xs"
                    >
                      <input
                        type="text"
                        value={sessionText[field]}
                        onChange={(e) => setSessionText((current) => ({ ...current, [field]: e.target.value }))}
                        placeholder={`Añadir ${label.toLocaleLowerCase('es')}`}
                        className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                      />
                      <button type="submit" className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Añadir</button>
                    </form>
                    <div className="flex flex-col gap-xs">
                      {(topics.session?.[key] || []).map((value, index) => (
                        <div key={`${key}-${index}`} className="flex items-center justify-between gap-sm px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm">
                          <span className="text-text-primary">{value}</span>
                          <div className="flex shrink-0 items-center gap-xs">
                            {key === 'clues' && (
                              <button
                                type="button"
                                onClick={() => revealSessionClue(index)}
                                aria-label={`Revelar a jugadores: ${value}`}
                                className="min-h-9 rounded bg-semantic-magic/15 px-sm text-label-sm text-semantic-magic"
                              >
                                Revelar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => updateSession({ [key]: (topics.session?.[key] || []).filter((_, i) => i !== index) })}
                              aria-label={`Eliminar ${label.toLocaleLowerCase('es')}: ${value}`}
                              className="min-h-9 min-w-9 text-text-muted hover:text-semantic-danger"
                            >×</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                <section className="rounded-lg border border-semantic-magic/35 bg-semantic-magic/5 p-md">
                  <h3 className="text-label-lg font-semibold text-semantic-magic">Resumen visible para jugadores</h3>
                  <p className="mt-xs text-label-sm text-text-secondary">
                    Solo estos campos aparecen en la mesa de aventureros. Mantén aquí la información que el grupo ya conoce; las notas privadas y los secretos no se comparten.
                  </p>
                  <div className="mt-sm grid grid-cols-1 gap-sm lg:grid-cols-2">
                    {[
                      ['summary', 'Qué ocurrió en la última sesión', 'Dos o tres frases para recordar dónde quedó la historia.'],
                      ['objective', 'Objetivo actual', 'Qué intenta conseguir el grupo.'],
                      ['nextLead', 'Siguiente pista', 'Una pista pública que puedan seguir.'],
                      ['knownNames', 'Personas y lugares conocidos', 'Nombres que conviene recordar.'],
                    ].map(([key, label, placeholder]) => (
                      <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        {label}
                        <textarea
                          value={topics.playerRecap?.[key] || ''}
                          onChange={(event) => updatePlayerRecap({ [key]: event.target.value })}
                          placeholder={placeholder}
                          rows={2}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                        />
                      </label>
                    ))}
                  </div>
                </section>

                <section className="rounded-lg border border-accent-gold/35 bg-accent-gold/5 p-md">
                  <h3 className="text-label-lg font-semibold text-accent-gold">Tablero y escena para el grupo</h3>
                  <p className="mt-xs text-label-sm text-text-secondary">
                    Revisa el texto antes de publicarlo. Las pistas y la escena se registran en los diarios de los presentes.
                  </p>
                  <form key={topicsKey} className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2" onSubmit={event => {
                    event.preventDefault();
                    const data = new FormData(event.currentTarget);
                    const title = data.get('sceneTitle').trim();
                    const lines = key => data.get(key).split('\n').map(line => line.trim()).filter(Boolean);
                    updatePlayerBoard({
                      objectives: lines('objectives'),
                      clues: lines('clues'),
                      sceneTitle: title,
                      sceneText: data.get('sceneText').trim(),
                      sceneId: title === topics.playerBoard.sceneTitle ? topics.playerBoard.sceneId : '',
                    });
                    toast('Tablero actualizado', 'heal');
                  }}>
                    {[
                      ['objectives', 'Objetivos compartidos', 'Un objetivo por línea.'],
                      ['clues', 'Pistas que ya conocen', 'Una pista por línea.'],
                    ].map(([key, label, placeholder]) => (
                      <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        {label}
                        <textarea
                          rows={3}
                          name={key}
                          key={topics.playerBoard[key].join('\n')}
                          defaultValue={topics.playerBoard[key].join('\n')}
                          placeholder={placeholder}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                        />
                      </label>
                    ))}
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Título de la escena actual
                      <input
                        type="text"
                        name="sceneTitle"
                        key={topics.playerBoard.sceneTitle}
                        defaultValue={topics.playerBoard.sceneTitle || ''}
                        placeholder="Ej. El puente bajo la lluvia"
                        className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Descripción o handout de texto
                      <textarea
                        rows={3}
                        name="sceneText"
                        key={topics.playerBoard.sceneText}
                        defaultValue={topics.playerBoard.sceneText || ''}
                        placeholder="Describe lo que el grupo puede ver o leer."
                        className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                      />
                    </label>
                    <button type="submit" className="min-h-11 justify-self-start rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold">
                      Publicar tablero
                    </button>
                  </form>
                </section>

                <section className="rounded-lg border border-semantic-magic/35 bg-surface-1 p-md">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <div>
                      <h3 className="text-label-lg font-semibold text-semantic-magic">Decisión del grupo</h3>
                      <p className="mt-xs text-label-sm text-text-secondary">
                        Publica una pregunta breve; cada jugador puede votar desde su teléfono.
                      </p>
                    </div>
                    {activePoll && (
                      <button
                        type="button"
                        onClick={closePlayerPoll}
                        className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-semantic-danger"
                      >
                        Cerrar y guardar resultado
                      </button>
                    )}
                  </div>
                  {activePoll ? (
                    <div className="mt-sm flex flex-col gap-xs">
                      <p className="text-body-sm font-semibold text-text-primary">{activePoll.question}</p>
                      {activePoll.options.map((option) => (
                        <div key={option.id} className="flex items-center justify-between gap-sm rounded bg-surface-2 px-sm py-xs text-body-sm">
                          <span>{option.label}</span>
                          <span className="text-label-sm text-accent-gold">{pollCounts[option.id] || 0}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <form onSubmit={createPlayerPoll} className="mt-sm flex flex-col gap-xs">
                      <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        Pregunta
                        <input
                          value={pollForm.question}
                          onChange={(event) => setPollForm((current) => ({ ...current, question: event.target.value }))}
                          placeholder="¿Qué camino tomamos?"
                          className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                        />
                      </label>
                      <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        Opciones · una por línea · máximo seis
                        <textarea
                          rows={3}
                          value={pollForm.options}
                          onChange={(event) => setPollForm((current) => ({ ...current, options: event.target.value }))}
                          placeholder={'Investigar la torre\nSeguir al mercader'}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                        />
                      </label>
                      <button type="submit" className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold">
                        Publicar votación
                      </button>
                    </form>
                  )}
                </section>

                <section className="rounded-lg border border-accent-gold/35 bg-surface-1 p-md">
                  <div className="flex flex-col gap-xs">
                    <h3 className="text-label-lg font-semibold text-accent-gold">Reparto de botín</h3>
                    <p className="text-label-sm text-text-secondary">
                      El grupo marca lo que le interesa. Al asignarlo, el objeto se añade al inventario del personaje.
                    </p>
                    <form onSubmit={addLootOffer} className="flex flex-col gap-xs sm:flex-row">
                      <input
                        value={lootOfferDraft}
                        onChange={(event) => setLootOfferDraft(event.target.value)}
                        aria-label="Nombre del objeto de botín"
                        placeholder="Nombre del objeto"
                        className="min-h-11 flex-1 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                      />
                      <button type="submit" className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold">
                        Ofrecer botín
                      </button>
                    </form>
                  </div>
                  <div className="mt-sm flex flex-col gap-xs">
                    {lootOffers.map((offer) => (
                      <div key={offer.id} className="flex flex-col gap-xs rounded bg-surface-2 p-sm sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-xs">
                            <p className="text-body-sm font-semibold text-text-primary">{offer.name}</p>
                            <RarityBadge item={offer.name} compact />
                          </div>
                          <p className="text-label-sm text-text-secondary">
                            {offer.status === 'assigned'
                              ? `Entregado a ${characters.find((character) => character.id === offer.assignedTo)?.name || 'personaje'}`
                              : `${offer.interestedCharacterIds?.length || 0} interesados`}
                          </p>
                        </div>
                        {offer.status !== 'assigned' && (
                          <div className="flex flex-col gap-xs sm:flex-row">
                            <select
                              aria-label={`Elegir destinatario para ${offer.name}`}
                              defaultValue=""
                              onChange={(event) => {
                                if (event.target.value) assignLootOfferToCharacter(offer.id, event.target.value);
                              }}
                              className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
                            >
                              <option value="">Asignar a...</option>
                              {characters.map((character) => (
                                <option key={character.id} value={character.id}>{character.name}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    ))}
                    {lootOffers.length === 0 && (
                      <EmptyState
                        compact
                        icon="redeem"
                        title="Aún no hay botín publicado"
                        description="Añade un objeto arriba para que el grupo indique su interés."
                      />
                    )}
                  </div>
                </section>

                <section className="grid grid-cols-1 gap-md lg:grid-cols-2">
                  <div className="rounded-lg border-subtle bg-surface-1 p-md">
                    <h3 className="text-label-lg font-semibold text-semantic-magic">Decisiones del grupo</h3>
                    <form onSubmit={addCampaignDecision} className="mt-sm flex flex-col gap-xs">
                      <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        Decisión que debe quedar en la crónica
                        <textarea
                          value={decisionDraft}
                          onChange={(event) => setDecisionDraft(event.target.value)}
                          rows={2}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                          placeholder="Ej. El grupo prometió ayudar a la guardia."
                        />
                      </label>
                      <button type="submit" className="min-h-11 rounded bg-surface-2 text-label-sm font-semibold text-semantic-magic">
                        Guardar decisión
                      </button>
                    </form>
                    <ul className="mt-sm flex flex-col gap-xs">
                      {(topics.campaignDecisions || []).slice(0, 5).map((decision) => (
                        <li key={decision.id} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">{decision.text}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg border-subtle bg-surface-1 p-md">
                    <h3 className="text-label-lg font-semibold text-accent-gold">Consecuencias del mundo</h3>
                    <form onSubmit={addWorldConsequence} className="mt-sm flex flex-col gap-xs">
                      <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        Cambio visible para los jugadores
                        <textarea
                          value={worldConsequenceDraft}
                          onChange={(event) => setWorldConsequenceDraft(event.target.value)}
                          rows={2}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                          placeholder="Ej. La aldea ahora está vigilada por soldados."
                        />
                      </label>
                      <button type="submit" className="min-h-11 rounded bg-surface-2 text-label-sm font-semibold text-accent-gold">
                        Publicar consecuencia
                      </button>
                    </form>
                    <ul className="mt-sm flex flex-col gap-xs">
                      {(topics.worldConsequences || []).slice(0, 5).map((consequence) => (
                        <li key={consequence.id} className="rounded bg-surface-2 p-sm text-body-sm text-text-primary">{consequence.text}</li>
                      ))}
                    </ul>
                  </div>
                </section>

                <NarrativeConsequences key={topicsKey} topics={topics} onSubmit={addNarrativeConsequence} />

                <section className="border-t border-outline/30 pt-md flex flex-col gap-sm">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <div>
                      <h3 className="text-label-lg font-semibold text-accent-gold">Cierre de sesión</h3>
                      <p className="mt-xs text-label-sm text-text-secondary">
                        Reúne asistencia, diario, botín y pendientes en un borrador privado que puedes revisar.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={prepareSessionWrapUp}
                      className="min-h-11 rounded bg-surface-2 px-md text-label-sm font-semibold text-accent-gold"
                    >
                      Preparar resumen
                    </button>
                  </div>
                  <SessionWrapUpPreview
                    analysis={wrapUpAnalysis}
                    onArchive={commitSessionArchive}
                    onPublish={publishWrapUpPreview}
                    archiveLabel={activeSession ? 'Guardar y finalizar partida' : 'Guardar en archivo privado'}
                  />
                  <details className="rounded-lg border-subtle bg-surface-2/50 p-sm">
                    <summary className="flex min-h-11 cursor-pointer items-center text-body-sm font-semibold text-text-secondary hover:text-text-primary">
                      Escribir el registro manualmente
                    </summary>
                    <p className="mb-sm text-label-sm text-text-secondary">
                      Usa este formulario si prefieres no generar el resumen automático. Guardar también cierra la partida en curso.
                    </p>
                    <form onSubmit={archiveSession} className="grid grid-cols-1 gap-xs sm:grid-cols-2">
                    <input
                      required
                      value={sessionArchiveForm.title}
                      onChange={(e) => setSessionArchiveForm((form) => ({ ...form, title: e.target.value }))}
                      aria-label="Título de la sesión"
                      placeholder="Título o número de sesión"
                      className="sm:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <textarea
                      required
                      value={sessionArchiveForm.summary}
                      onChange={(e) => setSessionArchiveForm((form) => ({ ...form, summary: e.target.value }))}
                      aria-label="Resumen de la sesión"
                      rows={3}
                      placeholder="Resumen de lo ocurrido"
                      className="sm:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y"
                    />
                    <textarea value={sessionArchiveForm.decisions} onChange={(e) => setSessionArchiveForm((form) => ({ ...form, decisions: e.target.value }))} aria-label="Decisiones importantes" rows={2} placeholder="Decisiones importantes" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
                    <textarea value={sessionArchiveForm.rewards} onChange={(e) => setSessionArchiveForm((form) => ({ ...form, rewards: e.target.value }))} aria-label="Recompensas obtenidas" rows={2} placeholder="Recompensas obtenidas" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
                    <textarea value={sessionArchiveForm.pending} onChange={(e) => setSessionArchiveForm((form) => ({ ...form, pending: e.target.value }))} aria-label="Asuntos pendientes" rows={2} placeholder="Asuntos pendientes" className="sm:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
                    <textarea value={sessionArchiveForm.attendance} onChange={(e) => setSessionArchiveForm((form) => ({ ...form, attendance: e.target.value }))} aria-label="Asistencia de la sesión" rows={2} placeholder="Asistencia" className="sm:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
                      <button type="submit" className="sm:col-span-2 min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold">
                        {activeSession ? 'Guardar y finalizar partida' : 'Guardar en archivo privado'}
                      </button>
                    </form>
                  </details>
                  {shareDraft && (
                    <div className="flex flex-col gap-xs rounded bg-surface-2 border-subtle p-sm">
                      <label htmlFor="public-session-summary" className="text-label-sm text-accent-gold font-semibold">
                        Borrador para compartir
                      </label>
                      <p className="text-label-sm text-text-muted">
                        No incluye decisiones ni asuntos pendientes. Revisa posibles spoilers antes de copiarlo.
                      </p>
                      <textarea
                        id="public-session-summary"
                        value={shareDraft}
                        onChange={(event) => setShareDraft(event.target.value)}
                        rows={5}
                        className="px-sm py-xs rounded bg-surface-1 border-subtle text-body-sm text-text-primary resize-y"
                      />
                      <div className="flex gap-xs">
                        <button type="button" onClick={copyShareDraft} className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Copiar resumen</button>
                        <button type="button" onClick={() => setShareDraft('')} className="px-sm py-xs rounded bg-surface-1 border-subtle text-label-sm text-text-secondary">Cerrar</button>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-col gap-xs max-h-80 overflow-y-auto">
                    {(topics.sessionArchives || []).map((archive) => (
                      <details key={archive.id} className="p-sm rounded bg-surface-2 border-subtle">
                        <summary className="flex items-center justify-between gap-sm cursor-pointer text-body-sm text-text-primary">
                          <span><strong>{archive.title}</strong><span className="ml-sm text-label-sm text-text-secondary">{new Date(archive.savedAt).toLocaleDateString('es-ES')}</span></span>
                        </summary>
                        <p className="mt-xs text-body-sm text-text-secondary whitespace-pre-wrap">{archive.summary}</p>
                        {archive.decisions && <p className="mt-xs text-label-sm text-text-primary whitespace-pre-wrap"><strong>Decisiones:</strong> {archive.decisions}</p>}
                        {archive.rewards && <p className="mt-xs text-label-sm text-text-primary whitespace-pre-wrap"><strong>Recompensas:</strong> {archive.rewards}</p>}
                        {archive.pending && <p className="mt-xs text-label-sm text-text-primary whitespace-pre-wrap"><strong>Pendiente:</strong> {archive.pending}</p>}
                        {archive.attendance && <p className="mt-xs text-label-sm text-text-primary whitespace-pre-wrap"><strong>Asistencia:</strong> {archive.attendance}</p>}
                        <div className="mt-xs flex flex-col gap-xs sm:flex-row">
                          <button
                            type="button"
                            onClick={() => prepareShareDraft(archive)}
                            className="min-h-11 rounded bg-surface-1 px-sm text-left text-label-sm text-accent-gold"
                          >
                            Preparar resumen para copiar
                          </button>
                          <button
                            type="button"
                            onClick={() => publishArchiveToPlayers(archive)}
                            className="min-h-11 rounded bg-semantic-magic/15 px-sm text-left text-label-sm text-semantic-magic"
                          >
                            Publicar recap en la mesa
                          </button>
                          <button
                            type="button"
                            onClick={() => setTopics((current) => ({ ...current, sessionArchives: current.sessionArchives.filter((item) => item.id !== archive.id) }))}
                            className="min-h-11 rounded px-sm text-left text-label-sm text-semantic-danger"
                          >
                            Eliminar archivo
                          </button>
                        </div>
                      </details>
                    ))}
                    {(topics.sessionArchives || []).length === 0 && (
                      <EmptyState
                        compact
                        icon="history"
                        title="Todavía no hay sesiones archivadas"
                        description="Prepara el cierre y guarda el resumen para retomarlo más adelante."
                      />
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === 'places' && (
              <div className="flex flex-col gap-sm">
                <form onSubmit={addPlace} className="flex flex-col gap-xs">
                  <input
                    type="text"
                    value={placeForm.name}
                    onChange={(e) => setPlaceForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="Nombre del lugar o facción"
                    className="min-h-11 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  />
                  <div className="flex flex-wrap items-center gap-xs">
                    {placeForm.image && (
                      <img
                        src={placeForm.image}
                        alt="Vista previa de la imagen del lugar"
                        className="h-14 w-14 rounded object-cover"
                      />
                    )}
                    <label className="inline-flex min-h-11 cursor-pointer items-center gap-xs rounded bg-surface-2 px-sm text-label-sm text-text-secondary">
                      <Icon name="image" size={16} />
                      {placeForm.image ? 'Cambiar imagen' : 'Añadir imagen'}
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="Añadir imagen del lugar"
                        className="sr-only"
                        onChange={(event) => handleTopicImageChange(event, 'image', setPlaceForm)}
                      />
                    </label>
                    {placeForm.image && (
                      <button
                        type="button"
                        onClick={() => setPlaceForm((current) => ({ ...current, image: null }))}
                        className="min-h-11 px-sm text-label-sm text-semantic-danger"
                      >
                        Quitar imagen
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-xs">
                    <input
                      type="text"
                      value={placeForm.secret}
                      onChange={(e) => setPlaceForm((f) => ({ ...f, secret: e.target.value }))}
                      placeholder="Secretos o notas privadas del DM..."
                      className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <button
                      type="submit"
                      className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                    >
                      Añadir
                    </button>
                  </div>
                </form>
                <div className="flex flex-col gap-xs max-h-96 overflow-y-auto">
                  {topics.places.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-start justify-between gap-sm p-sm rounded bg-surface-2 border-subtle text-body-sm"
                    >
                      <div className="flex min-w-0 items-start gap-sm">
                        {p.image ? (
                          <img
                            src={p.image}
                            alt={`Imagen de ${p.name}`}
                            className="h-16 w-16 shrink-0 rounded object-cover"
                          />
                        ) : (
                          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded bg-surface-1 text-text-muted">
                            <Icon name="landscape" size={20} />
                          </span>
                        )}
                        <div className="min-w-0">
                        <p className="font-semibold text-text-primary">{p.name}</p>
                        {p.secret && <p className="text-label-sm text-text-secondary mt-0.5">{p.secret}</p>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setTopics((t) => ({ ...t, places: t.places.filter((x) => x.id !== p.id) }))
                        }
                        className="text-text-muted hover:text-semantic-danger shrink-0"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  {topics.places.length === 0 && (
                    <p className="text-label-sm text-text-muted">Sin lugares registrados.</p>
                  )}
                </div>
              </div>
            )}
          </aside>

          <section
            hidden={dmArea !== 'preparar'}
            className={dmArea === 'preparar' ? 'rounded-lg border-ornate bg-surface-1 p-md' : 'hidden'}
          >
            <CampaignPdfPanel
              key={activeCampaign?.id || 'baldur'}
              onDirect={direct}
              campaignId={activeCampaign?.id || 'baldur'}
              pdfs={Array.isArray(privateCampaignState.pdfLibrary) ? privateCampaignState.pdfLibrary : []}
              onChange={(pdfLibrary) => updatePrivateCampaignState({ pdfLibrary })}
              toast={toast}
            />
          </section>
        </div>
        <div hidden={dmArea !== 'mesa' || sessionFocus} className={dmArea === 'mesa' && !sessionFocus ? 'block' : 'hidden'}>
          <DmToolsPanel
            sceneTimer={campaignState.playerInfo?.sceneTimer}
            publishTimer={sceneTimer => updateCampaignState(current => ({
              playerInfo:{...current.playerInfo,sceneTimer},
            }))}
            activeCampaign={activeCampaign}
            npcs={topics.npcs}
            characters={sessionParticipants}
            toast={toast}
            requestDiceRoll={requestDiceRoll}
            onOpenCombat={() => navigate('/combate')}
            privateCampaignState={privateCampaignState}
            updatePrivateCampaignState={updatePrivateCampaignState}
            isCloudSync={isCloudSync}
            syncStatus={syncStatus}
            initialTab={requestedTool}
            publicSceneTitle={topics.playerBoard.sceneTitle}
            publicSceneId={topics.playerBoard.sceneId}
            onPublishScene={publishScene}
            onClearPublishedScene={clearPublishedScene}
            onOpenProjector={() => window.open('/mesa?projector=1', 'dm-projector', 'popup=yes,width=1280,height=800')}
          />
        </div>
      </main>

      <CampaignModuleLoadDialog
        campaignModule={campaignModuleToLoad}
        currentLists={{
          quests: Array.isArray(topics.quests) ? topics.quests : [],
          npcs: Array.isArray(topics.npcs) ? topics.npcs : [],
          places: Array.isArray(topics.places) ? topics.places : [],
        }}
        onAdd={() => loadCampaignModule(campaignModuleToLoad, 'merge')}
        onReplace={() => loadCampaignModule(campaignModuleToLoad, 'replace')}
        onCancel={closeCampaignModulePreview}
      />
      <ConfirmDialog
        open={Boolean(assignmentConfirmation)}
        title={assignmentConfirmation?.action === 'release' ? 'Liberar personaje' : 'Reasignar personaje'}
        message={assignmentConfirmation
          ? assignmentConfirmation.action === 'release'
            ? `Se liberará ${assignmentConfirmation.characterName} de ${assignmentConfirmation.previousOwner}. La ficha y su progreso se conservarán en la campaña.`
            : `${assignmentConfirmation.characterName} pasará de ${assignmentConfirmation.previousOwner} a ${assignmentConfirmation.nextOwner}. La ficha y su progreso se conservarán.`
          : ''}
        confirmLabel={assignmentConfirmation?.action === 'release' ? 'Liberar asignación' : 'Reasignar'}
        variant={assignmentConfirmation?.action === 'release' ? 'danger' : 'info'}
        onCancel={() => setAssignmentConfirmation(null)}
        onConfirm={() => {
          const pending = assignmentConfirmation;
          setAssignmentConfirmation(null);
          if (!pending) return;
          if (pending.action === 'release') {
            void releaseParticipantCharacter(pending.characterId, true);
            return;
          }
          const target = participantRoster.participants.find((participant) => participant.user_id === pending.participantId);
          if (target) void assignParticipantCharacter(target.user_id, pending.characterId, true);
        }}
      />
      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} query={rulesQuery} onQueryChange={setRulesQuery} />
    </div>
  );
}
