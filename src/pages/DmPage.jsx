import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import RulesModal from '../components/RulesModal';
import DmToolsPanel from '../components/DmToolsPanel';
import { useGame } from '../context/GameContext';
import { CAMPAIGN_MODULES } from '../data/dndData';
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
  session: {
    objectives: [],
    clues: [],
    npcNotes: [],
    nextEncounter: '',
    clock: 0,
  },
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
  } = useGame();
  const topicsKey = `dd5e-dm-topics-${activeCampaign?.id || 'baldur'}`;

  const [topics, setTopics] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(topicsKey) || 'null');
      return parsed && typeof parsed === 'object'
        ? {
            ...DEFAULT_TOPICS,
            ...parsed,
            session: { ...DEFAULT_TOPICS.session, ...(parsed.session || {}) },
          }
        : DEFAULT_TOPICS;
    } catch {
      return DEFAULT_TOPICS;
    }
  });
  const [tab, setTab] = useState('quests');
  const [sessionText, setSessionText] = useState({ objective: '', clue: '', npc: '' });
  const [moduleFilter, setModuleFilter] = useState('recommended');
  const [rulesOpen, setRulesOpen] = useState(false);

  const avgPartyLevel = characters.length
    ? Math.max(1, Math.round(characters.reduce((s, c) => s + c.level, 0) / characters.length))
    : 1;

  const visibleModules =
    moduleFilter === 'recommended'
      ? CAMPAIGN_MODULES.filter((m) => avgPartyLevel >= m.minLevel && avgPartyLevel <= m.maxLevel)
      : CAMPAIGN_MODULES;

  const loadCampaignModule = (mod) => {
    setTopics({
      quests: mod.quests.map((q) => ({ id: crypto.randomUUID(), ...q })),
      npcs: mod.npcs.map((n) => ({ id: crypto.randomUUID(), ...n })),
      places: mod.places.map((p) => ({ id: crypto.randomUUID(), ...p })),
    });
    toast(`Campaña cargada: ${mod.name} (Nv. ${mod.minLevel}–${mod.maxLevel})`, 'heal');
  };

  const [questForm, setQuestForm] = useState({ title: '', status: 'Activa' });
  const [npcForm, setNpcForm] = useState({ name: '', role: '', attitude: 'Neutral' });
  const [placeForm, setPlaceForm] = useState({ name: '', secret: '' });

  useEffect(() => {
    try {
      localStorage.setItem(topicsKey, JSON.stringify(topics));
    } catch {
      /* storage unavailable */
    }
  }, [topics, topicsKey]);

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
        { id: crypto.randomUUID(), name, role: npcForm.role.trim(), attitude: npcForm.attitude },
        ...t.npcs,
      ],
    }));
    setNpcForm({ name: '', role: '', attitude: 'Neutral' });
    toast(`PNJ añadido: ${name}`, 'gold');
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
                {activeCampaign?.name || 'Campaña'} · Sala:{' '}
                <strong className="text-accent-gold">{(activeCampaign?.id || 'baldur').toUpperCase()}</strong>
                {isCloudSync ? (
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
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Compendio de reglas 5e"
              className="w-9 h-9 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
            >
              <Icon name="menu_book" size={18} />
            </button>
            <button
              onClick={() => navigate('/combate')}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border border-accent-gold/50 text-accent-gold hover:bg-surface-hover text-label-lg font-semibold"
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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          {/* Party en vivo */}
          <section className="lg:col-span-7 flex flex-col gap-md">
            <h2 className="epic-heading text-title-md text-accent-gold">
              Party en Vivo ({characters.length})
            </h2>
            {characters.length === 0 ? (
              <div className="bg-surface-1 border-subtle rounded-lg p-lg text-body-sm text-text-secondary">
                No hay personajes en esta campaña.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-md">
                {characters.map((hero) => {
                  const slotSummary = Object.entries(hero.slots || {})
                    .map(([lvl, arr]) => `Nv.${lvl}: ${arr.filter(Boolean).length}/${arr.length}`)
                    .join(' · ');
                  return (
                    <article
                      key={hero.id}
                      className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm"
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
                        <button
                          onClick={() => navigate(`/hoja/${hero.id}`)}
                          className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50 shrink-0"
                        >
                          Hoja
                        </button>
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
                          <button
                            type="button"
                            onClick={() => updateSession({ [key]: (topics.session?.[key] || []).filter((_, i) => i !== index) })}
                            className="text-text-muted hover:text-semantic-danger"
                          >×</button>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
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
        <DmToolsPanel activeCampaign={activeCampaign} toast={toast} />
      </main>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
