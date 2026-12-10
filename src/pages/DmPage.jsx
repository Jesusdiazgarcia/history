import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import RulesModal from '../components/RulesModal';
import DmToolsPanel from '../components/DmToolsPanel';
import CampaignInviteShareButton from '../components/CampaignInviteShareButton';
import { useGame } from '../context/GameContext';
import { CAMPAIGN_MODULES } from '../data/dndData';
import { countPlayerPollVotes, normalizePlayerPoll, revealPendingClue } from '../utils/sessionBoard';
import { buildSessionArchiveDraft } from '../utils/sessionWrapUp';
import {
  hpPct,
  hpTextClass,
  hpBarClass,
  passivePerception,
  passiveInvestigation,
  passiveInsight,
  effectiveSpeedMeters,
} from '../utils/character';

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
  },
  playerRecap: {
    summary: '',
    sessionTitle: '',
    rewards: '',
    objective: '',
    nextLead: '',
    knownNames: '',
  },
  playerBoard: {
    objectives: [],
    clues: [],
    sceneTitle: '',
    sceneText: '',
  },
  session: {
    objectives: [],
    clues: [],
    npcNotes: [],
    nextEncounter: '',
    clock: 0,
  },
};

const normalizeLines = (value) =>
  Array.isArray(value) ? value.filter((line) => typeof line === 'string') : [];

const normalizeTopics = (parsed) => ({
  ...DEFAULT_TOPICS,
  ...parsed,
  session: { ...DEFAULT_TOPICS.session, ...(parsed?.session || {}) },
  sessionPrep: { ...DEFAULT_TOPICS.sessionPrep, ...(parsed?.sessionPrep || {}) },
  playerRecap: { ...DEFAULT_TOPICS.playerRecap, ...(parsed?.playerRecap || {}) },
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

export default function DmPage() {
  const navigate = useNavigate();
  const {
    characters,
    updateCharacter,
    activeCampaign,
    toast,
    onlineCount,
    isCloudSync,
    syncStatus,
    campaignState,
    updateCampaignState,
    privateCampaignState,
    updatePrivateCampaignState,
  } = useGame();
  const topicsKey = `dd5e-dm-topics-${activeCampaign?.id || 'baldur'}`;

  const [topicsByCampaign, setTopicsByCampaign] = useState(() => ({
    [topicsKey]: loadTopics(topicsKey),
  }));
  const localTopics = topicsByCampaign[topicsKey] || loadTopics(topicsKey);
  const savedPrivateTopics = privateCampaignState.dmTopics;
  const privateTopics = savedPrivateTopics && Object.keys(savedPrivateTopics).length > 0
    ? savedPrivateTopics
    : localTopics;
  const topics = normalizeTopics({
    ...privateTopics,
    ...campaignState.playerInfo,
  });
  const setTopics = useCallback((updater) => {
    const storedPrivateTopics = privateCampaignState.dmTopics;
    const storedTopics = storedPrivateTopics && Object.keys(storedPrivateTopics).length > 0
      ? storedPrivateTopics
      : topicsByCampaign[topicsKey] || loadTopics(topicsKey);
    const previous = normalizeTopics({ ...storedTopics, ...campaignState.playerInfo });
    const next = normalizeTopics(typeof updater === 'function' ? updater(previous) : updater);
    setTopicsByCampaign((current) => ({ ...current, [topicsKey]: next }));
    if (!isCloudSync || syncStatus !== 'syncing') {
      const { attendance, playerRecap, playerBoard, ...privateTopicState } = next;
      updatePrivateCampaignState({ dmTopics: privateTopicState });
      updateCampaignState({ playerInfo: { attendance, playerRecap, playerBoard } });
    }
  }, [
    campaignState.playerInfo,
    isCloudSync,
    privateCampaignState.dmTopics,
    syncStatus,
    topicsByCampaign,
    topicsKey,
    updateCampaignState,
    updatePrivateCampaignState,
  ]);
  const [tab, setTab] = useState('quests');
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
  const [moduleFilter, setModuleFilter] = useState('recommended');
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesQuery, setRulesQuery] = useState('');

  const avgPartyLevel = characters.length
    ? Math.max(1, Math.round(characters.reduce((s, c) => s + c.level, 0) / characters.length))
    : 1;

  const visibleModules =
    moduleFilter === 'recommended'
      ? CAMPAIGN_MODULES.filter((m) => avgPartyLevel >= m.minLevel && avgPartyLevel <= m.maxLevel)
      : CAMPAIGN_MODULES;
  const sessionPrep = { ...DEFAULT_TOPICS.sessionPrep, ...(topics.sessionPrep || {}) };
  const activePoll = normalizePlayerPoll(campaignState.playerPoll);
  const pollCounts = countPlayerPollVotes(activePoll);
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

  const loadCampaignModule = (mod) => {
    setTopics((current) => ({
      ...current,
      quests: mod.quests.map((q) => ({ id: crypto.randomUUID(), ...q })),
      npcs: mod.npcs.map((n) => ({ id: crypto.randomUUID(), ...n })),
      places: mod.places.map((p) => ({ id: crypto.randomUUID(), ...p })),
    }));
    toast(`Campaña cargada: ${mod.name} (Nv. ${mod.minLevel}–${mod.maxLevel})`, 'heal');
  };

  const [questForm, setQuestForm] = useState({ title: '', status: 'Activa' });
  const [npcForm, setNpcForm] = useState({ name: '', role: '', attitude: 'Neutral', voice: '', motivation: '' });
  const [placeForm, setPlaceForm] = useState({ name: '', secret: '' });

  useEffect(() => {
    try {
      localStorage.setItem(topicsKey, JSON.stringify(topics));
    } catch {
      /* storage unavailable */
    }
  }, [topics, topicsKey]);

  useEffect(() => {
    if (isCloudSync && syncStatus === 'syncing') return;
    if (!privateCampaignState.dmTopics || Object.keys(privateCampaignState.dmTopics).length === 0) {
      const { attendance, playerRecap, playerBoard, ...privateTopicState } = topics;
      updatePrivateCampaignState({ dmTopics: privateTopicState });
      updateCampaignState({ playerInfo: { attendance, playerRecap, playerBoard } });
    }
  }, [
    isCloudSync,
    privateCampaignState.dmTopics,
    syncStatus,
    topics,
    updateCampaignState,
    updatePrivateCampaignState,
  ]);

  const adjustHeroHp = (hero, amount) => {
    const next = Math.max(0, Math.min(hero.hp.max, hero.hp.current + amount));
    updateCharacter(hero.id, (c) => ({ ...c, hp: { ...c.hp, current: next } }));
  };

  const addQuest = (e) => {
    e.preventDefault();
    const title = questForm.title.trim();
    if (!title) return;
    setTopics((t) => ({
      ...t,
      quests: [{ id: crypto.randomUUID(), title, status: questForm.status }, ...t.quests],
    }));
    setQuestForm({ title: '', status: 'Activa' });
    toast(`Trama añadida: ${title}`, 'gold');
  };

  const cycleQuestStatus = (id) => {
    const order = ['Activa', 'Completada', 'Fallida'];
    setTopics((t) => ({
      ...t,
      quests: t.quests.map((q) =>
        q.id === id ? { ...q, status: order[(order.indexOf(q.status) + 1) % order.length] } : q,
      ),
    }));
  };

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
        },
        ...t.npcs,
      ],
    }));
    setNpcForm({ name: '', role: '', attitude: 'Neutral', voice: '', motivation: '' });
    toast(`PNJ añadido: ${name}`, 'gold');
  };

  const archiveSession = (event) => {
    event.preventDefault();
    if (!sessionArchiveForm.title.trim() || !sessionArchiveForm.summary.trim()) return;
    setTopics((current) => ({
      ...current,
      sessionArchives: [{
        id: crypto.randomUUID(),
        title: sessionArchiveForm.title.trim(),
        summary: sessionArchiveForm.summary.trim(),
        decisions: sessionArchiveForm.decisions.trim(),
        rewards: sessionArchiveForm.rewards.trim(),
        pending: sessionArchiveForm.pending.trim(),
        attendance: sessionArchiveForm.attendance.trim(),
        savedAt: new Date().toISOString(),
      }, ...(current.sessionArchives || [])],
    }));
    setSessionArchiveForm({ title: '', summary: '', decisions: '', rewards: '', pending: '', attendance: '' });
    toast('Sesión archivada', 'heal');
  };

  const prepareSessionWrapUp = () => {
    setSessionArchiveForm(buildSessionArchiveDraft({
      topics,
      characters,
      campaignState,
      sessionNumber: (topics.sessionArchives || []).length + 1,
    }));
    setShareDraft('');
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

  const revealSessionClue = (clueIndex) => {
    setTopics((current) => {
      const revealed = revealPendingClue(
        current.session,
        current.playerBoard,
        clueIndex,
      );
      if (!revealed) return current;
      return {
        ...current,
        ...revealed,
      };
    });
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
    updateCampaignState({
      playerPoll: {
        id: crypto.randomUUID(),
        question,
        options: labels.map((label) => ({ id: crypto.randomUUID(), label })),
        votes: {},
        createdAt: new Date().toISOString(),
      },
    });
    setPollForm({ question: '', options: '' });
    toast('Votación publicada en la mesa del grupo', 'heal');
  };

  const publishArchiveToPlayers = (archive) => {
    updatePlayerRecap({
      summary: archive.summary,
      sessionTitle: archive.title,
      rewards: archive.rewards || '',
    });
    toast('Resumen de sesión publicado para la party', 'heal');
  };

  const updateSession = (patch) =>
    setTopics((current) => ({
      ...current,
      session: { ...DEFAULT_TOPICS.session, ...(current.session || {}), ...patch },
    }));

  const addPlace = (e) => {
    e.preventDefault();
    const name = placeForm.name.trim();
    if (!name) return;
    setTopics((t) => ({
      ...t,
      places: [
        { id: crypto.randomUUID(), name, secret: placeForm.secret.trim() },
        ...t.places,
      ],
    }));
    setPlaceForm({ name: '', secret: '' });
    toast(`Lugar añadido: ${name}`, 'gold');
  };

  if (activeCampaign?.isRemote && activeCampaign.role !== 'owner') {
    return (
      <main className="min-h-screen bg-canvas text-text-primary flex items-center justify-center p-md">
        <section className="max-w-md rounded-lg border-ornate bg-surface-1 p-lg text-center">
          <h1 className="epic-heading text-title-lg text-accent-gold">Zona privada del DM</h1>
          <p className="mt-sm text-body-sm text-text-secondary">
            En esta campaña, solo el DM puede abrir notas y herramientas privadas.
          </p>
          <button
            type="button"
            onClick={() => navigate('/mesa')}
            className="mt-md px-md py-sm rounded bg-accent-gold text-on-accent-gold font-semibold"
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
          <button onClick={() => navigate('/')} className="flex items-center gap-md text-left min-w-0">
            <div className="w-10 h-10 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0">
              <Icon name="shield_person" size={22} />
            </div>
            <div className="min-w-0">
              <h1 className="epic-heading font-display text-headline-lg text-text-primary truncate">
                Mesa del DM
              </h1>
              <p className="text-body-sm text-text-secondary truncate">
                {activeCampaign?.name || 'Campaña'} ·{' '}
                {activeCampaign?.isRemote ? 'Campaña compartida' : 'Solo en este dispositivo'}
                {isCloudSync && activeCampaign?.isRemote ? (
                  <span
                    className={`ml-2 px-1.5 py-0.5 rounded-full text-[11px] font-semibold ${
                      syncStatus === 'error'
                        ? 'bg-semantic-danger/15 text-semantic-danger'
                        : syncStatus === 'syncing'
                          ? 'bg-semantic-warning/15 text-semantic-warning'
                          : 'bg-semantic-hp/15 text-semantic-hp'
                    }`}
                  >
                    {syncStatus === 'error'
                      ? '● Error de sincronización'
                      : syncStatus === 'syncing'
                        ? '● Guardando…'
                        : `● Guardado · ${onlineCount} en línea`}
                  </span>
                ) : (
                  <span className="ml-2 px-1.5 py-0.5 rounded-full bg-surface-2 text-text-secondary text-[11px] font-semibold">
                    ● Solo local
                  </span>
                )}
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
              className="w-9 h-9 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
            >
              <Icon name="menu_book" size={18} />
            </button>
            <button
              type="button"
              onClick={() => navigate('/mesa')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border-subtle px-md text-label-lg text-text-primary hover:text-accent-gold"
            >
              <Icon name="groups" size={16} />
              <span>Mesa compartida</span>
            </button>
            <button
              type="button"
              onClick={() => navigate('/mesa?preview=dm')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-semantic-magic/15 px-md text-label-lg text-semantic-magic hover:bg-semantic-magic/25"
            >
              <Icon name="visibility" size={16} />
              <span>Vista de jugador</span>
            </button>
            <button
              onClick={() => navigate('/combate')}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 border border-accent-gold/50 px-md text-accent-gold hover:bg-surface-hover text-label-lg font-semibold"
            >
              <Icon name="swords" size={16} />
              <span>Combate</span>
            </button>
            <button
              onClick={() => navigate('/')}
              className="px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-text-primary text-label-lg"
            >
              Roster
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-lg py-lg pb-24 page-enter flex flex-col gap-lg">
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-md" aria-label="Resumen de atención">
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
            <p className="text-label-sm text-text-muted">
              {(topics.session?.objectives || []).length} objetivos abiertos · {(topics.session?.clues || []).length} pistas pendientes
            </p>
            <button
              type="button"
              onClick={() => {
                setTab('session');
                document.getElementById('dm-workspace')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="self-start px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:bg-surface-hover"
            >
              Continuar preparando sesión
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-accent-gold/35 bg-surface-1 p-md lg:p-lg">
          <div className="flex flex-col gap-sm sm:flex-row sm:items-start sm:justify-between">
            <div>
              <span className="text-label-sm font-semibold uppercase tracking-wider text-accent-gold">Preparación guiada</span>
              <h2 className="epic-heading mt-xs text-title-md text-text-primary">Prepara una primera sesión</h2>
              <p className="mt-xs max-w-3xl text-body-sm text-text-secondary">
                Un gancho, un obstáculo y un cierre bastan para empezar. Este borrador se guarda como nota privada del DM.
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-surface-2 px-sm py-xs text-label-sm text-text-secondary">
              Paso {prepStep + 1} de 3
            </span>
          </div>
          <div className="my-md grid grid-cols-3 gap-xs" aria-hidden="true">
            {[0, 1, 2].map((step) => (
              <span key={step} className={`h-1 rounded-full ${step <= prepStep ? 'bg-accent-gold' : 'bg-surface-2'}`} />
            ))}
          </div>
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

        <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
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
                      {isRec && (
                        <span className="px-1.5 py-0.5 rounded bg-semantic-hp/20 text-semantic-hp text-[11px] font-semibold">
                          Recomendada
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-text-primary text-body-md mt-0.5">{mod.name}</h3>
                    <p className="text-label-sm text-text-muted">{mod.theme}</p>
                    <p className="text-label-sm text-text-secondary mt-1">{mod.summary}</p>
                    <details className="mt-2 text-label-sm text-text-secondary">
                      <summary className="cursor-pointer text-accent-gold font-semibold">
                        Guía rápida del DM
                      </summary>
                      <div className="mt-1.5 flex flex-col gap-1 border-t border-outline/20 pt-1.5">
                        <p><strong className="text-text-primary">Gancho:</strong> {mod.hook}</p>
                        <p><strong className="text-text-primary">Antagonista:</strong> {mod.antagonist}</p>
                        <p><strong className="text-text-primary">Encuentros:</strong> {mod.encounters.join(' · ')}</p>
                        <p><strong className="text-text-primary">Recompensas:</strong> {mod.rewards}</p>
                        <p className="text-semantic-hp"><strong>Tip DM:</strong> {mod.dmTips}</p>
                      </div>
                    </details>
                  </div>
                  <button
                    type="button"
                    onClick={() => loadCampaignModule(mod)}
                    className="w-full py-xs rounded bg-surface-1 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                  >
                    Cargar en Mesa DM
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <div id="dm-workspace" className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start scroll-mt-24">
          {/* Party en vivo */}
          <section className="lg:col-span-7 flex flex-col gap-md">
            <h2 className="epic-heading text-title-md text-accent-gold">
              Party en Vivo ({characters.filter((hero) => topics.attendance[hero.id] !== false).length}/{characters.length})
            </h2>
            {characters.length === 0 ? (
              <div className="bg-surface-1 border-subtle rounded-lg p-lg text-body-sm text-text-secondary">
                No hay personajes en esta campaña.
              </div>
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
                          <p className="text-label-sm text-text-secondary truncate">
                            {hero.classLine} · CA <strong className="text-accent-gold">{hero.ac}</strong> ·{' '}
                            {effectiveSpeedMeters(hero).toLocaleString('es-ES')} m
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
                            {hero.hp.current}/{hero.hp.max}
                            {(hero.hp.temp || 0) > 0 && (
                              <span className="text-semantic-hp ml-1">+{hero.hp.temp}</span>
                            )}
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-surface-2 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${hpBarClass(hero)}`}
                            style={{ width: `${hpPct(hero)}%` }}
                          />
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
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Temas de campaña */}
          <aside className="lg:col-span-5 bg-surface-1 border-ornate rounded-lg p-md flex flex-col gap-md">
            <h2 className="epic-heading text-title-md text-accent-gold">Temas de Campaña</h2>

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
                <form onSubmit={addQuest} className="flex items-center gap-xs">
                  <input
                    type="text"
                    value={questForm.title}
                    onChange={(e) => setQuestForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Nueva misión o trama..."
                    className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  />
                  <button
                    type="submit"
                    className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                  >
                    Añadir
                  </button>
                </form>
                <div className="flex flex-col gap-xs max-h-96 overflow-y-auto">
                  {topics.quests.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-sm p-sm rounded bg-surface-2 border-subtle text-body-sm"
                    >
                      <span className="text-text-primary">{q.title}</span>
                      <div className="flex items-center gap-xs shrink-0">
                        <button
                          type="button"
                          onClick={() => cycleQuestStatus(q.id)}
                          className={`px-2 py-0.5 rounded-full text-label-sm font-semibold ${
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
                          onClick={() =>
                            setTopics((t) => ({ ...t, quests: t.quests.filter((x) => x.id !== q.id) }))
                          }
                          className="text-text-muted hover:text-semantic-danger"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                  {topics.quests.length === 0 && (
                    <p className="text-label-sm text-text-muted">Sin misiones registradas.</p>
                  )}
                </div>
              </div>
            )}

            {tab === 'npcs' && (
              <div className="flex flex-col gap-sm">
                <form onSubmit={addNpc} className="flex flex-col gap-xs">
                  <div className="grid grid-cols-2 gap-xs">
                    <input
                      type="text"
                      value={npcForm.name}
                      onChange={(e) => setNpcForm((f) => ({ ...f, name: e.target.value }))}
                      placeholder="Nombre del PNJ"
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <select
                      value={npcForm.attitude}
                      onChange={(e) => setNpcForm((f) => ({ ...f, attitude: e.target.value }))}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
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
                      placeholder="Rol o ubicación (ej. Tabernero en Baldur)"
                      className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <button
                      type="submit"
                      className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
                    >
                      Añadir
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
                    <input
                      type="text"
                      value={npcForm.voice}
                      onChange={(e) => setNpcForm((f) => ({ ...f, voice: e.target.value }))}
                      placeholder="Voz o gesto distintivo"
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <input
                      type="text"
                      value={npcForm.motivation}
                      onChange={(e) => setNpcForm((f) => ({ ...f, motivation: e.target.value }))}
                      placeholder="Motivación o deseo"
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                  </div>
                </form>
                <div className="flex flex-col gap-xs max-h-96 overflow-y-auto">
                  {topics.npcs.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-center justify-between gap-sm p-sm rounded bg-surface-2 border-subtle text-body-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary truncate">{n.name}</p>
                        {n.role && <p className="text-label-sm text-text-secondary truncate">{n.role}</p>}
                        {n.voice && <p className="text-label-sm text-text-secondary">Voz: {n.voice}</p>}
                        {n.motivation && <p className="text-label-sm text-text-secondary">Busca: {n.motivation}</p>}
                      </div>
                      <div className="flex items-center gap-xs shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-full text-label-sm font-semibold ${
                            n.attitude === 'Aliado'
                              ? 'bg-semantic-hp/20 text-semantic-hp'
                              : n.attitude === 'Hostil'
                                ? 'bg-semantic-danger/20 text-semantic-danger'
                                : 'bg-surface-1 text-text-secondary'
                          }`}
                        >
                          {n.attitude}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setTopics((t) => ({ ...t, npcs: t.npcs.filter((x) => x.id !== n.id) }))
                          }
                          className="text-text-muted hover:text-semantic-danger"
                        >
                          ×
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
                    Solo estos campos aparecen en el grupo de aventureros. Mantén aquí la información que la party ya conoce; las notas privadas y los secretos no se comparten.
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
                  <h3 className="text-label-lg font-semibold text-accent-gold">Tablero y escena para la party</h3>
                  <p className="mt-xs text-label-sm text-text-secondary">
                    Solo lo que escribas aquí aparece en la mesa compartida. Mantén las notas privadas en las secciones del DM.
                  </p>
                  <div className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2">
                    {[
                      ['objectives', 'Objetivos compartidos', 'Un objetivo por línea.'],
                      ['clues', 'Pistas que ya conocen', 'Una pista por línea.'],
                    ].map(([key, label, placeholder]) => (
                      <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                        {label}
                        <textarea
                          rows={3}
                          value={(Array.isArray(topics.playerBoard?.[key]) ? topics.playerBoard[key] : []).join('\n')}
                          onChange={(event) => updatePlayerBoard({
                            [key]: event.target.value.split('\n').map((line) => line.trim()).filter(Boolean),
                          })}
                          placeholder={placeholder}
                          className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                        />
                      </label>
                    ))}
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Título de la escena actual
                      <input
                        type="text"
                        value={topics.playerBoard?.sceneTitle || ''}
                        onChange={(event) => updatePlayerBoard({ sceneTitle: event.target.value })}
                        placeholder="Ej. El puente bajo la lluvia"
                        className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                      Descripción o handout de texto
                      <textarea
                        rows={3}
                        value={topics.playerBoard?.sceneText || ''}
                        onChange={(event) => updatePlayerBoard({ sceneText: event.target.value })}
                        placeholder="Describe lo que el grupo puede ver o leer."
                        className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                      />
                    </label>
                  </div>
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
                        onClick={() => updateCampaignState({ playerPoll: null })}
                        className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-semantic-danger"
                      >
                        Cerrar votación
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
                      Preparar cierre
                    </button>
                  </div>
                  <form onSubmit={archiveSession} className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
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
                    <button type="submit" className="sm:col-span-2 py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Guardar en el archivo</button>
                  </form>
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
                    {(topics.sessionArchives || []).length === 0 && <p className="text-label-sm text-text-muted">Todavía no hay sesiones archivadas.</p>}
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
                    className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  />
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
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary">{p.name}</p>
                        {p.secret && <p className="text-label-sm text-text-secondary mt-0.5">{p.secret}</p>}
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
        </div>
        <DmToolsPanel
          activeCampaign={activeCampaign}
          toast={toast}
          onOpenCombat={() => navigate('/combate')}
          privateCampaignState={privateCampaignState}
          updatePrivateCampaignState={updatePrivateCampaignState}
          isCloudSync={isCloudSync}
          syncStatus={syncStatus}
        />
      </main>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} query={rulesQuery} onQueryChange={setRulesQuery} />
    </div>
  );
}
