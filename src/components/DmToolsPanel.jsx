import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from './Icon';

const QUICK_NAMES = ['Mirael', 'Tharion', 'Ysara', 'Corven', 'Liora', 'Varkan', 'Elara', 'Rhydan'];
const RUMORS = [
  'La campana del puerto suena cuando nadie la toca.',
  'Una sombra compró una habitación tres días antes de llegar al pueblo.',
  'Las semillas extraídas de las catacumbas germinan bajo luna nueva.',
  'Un noble paga por cada mapa que deje fuera una montaña.',
];
const REWARDS = ['Ficha rara', 'Mapa incompleto', '20 PO', 'Objeto sintonizable', 'Favor de un noble'];
const CONFLICTS = ['Una facción busca al mismo objetivo', 'Un aliado oculta un pacto', 'La ruta segura está vigilada'];
const TREASURE_ITEMS = {
  comun: ['Poción de curación', 'Pergamino de conjuro', 'Gema tallada', 'Mapa de una ruta segura'],
  inusual: ['Arma +1', 'Poción de resistencia', 'Bolsa de contención', 'Capa protectora'],
  raro: ['Arma +2', 'Anillo de protección', 'Poción de vuelo', 'Objeto mágico con historia'],
};
const TRAVEL_EVENTS = {
  Despejado: ['Un viajero ofrece información a cambio de comida.', 'Encuentran huellas recientes junto al camino.'],
  Lluvia: ['El barro ralentiza la marcha y borra algunas huellas.', 'Un puente crecido obliga a buscar un vado.'],
  Tormenta: ['Un árbol caído bloquea el sendero.', 'La tormenta obliga al grupo a buscar refugio.'],
  Niebla: ['Una figura se mueve a poca distancia del camino.', 'La niebla oculta una bifurcación.'],
};

const randomFrom = (items) => items[Math.floor(Math.random() * items.length)];
const EMPTY_DATA = {
  quickNote: '',
  mapUrl: '',
  mapMarkers: [],
  secretCards: [],
  timeline: [],
  preparation: [],
  templates: [],
  traps: [],
  clues: [],
  challenges: [],
  hiddenRolls: [],
  travel: { days: 1, partySize: 4, pace: 'Normal', weather: 'Despejado', route: '', events: [] },
  treasureDraft: null,
  playerDisplay: { showInitiative: true, showHealth: true, showConditions: true },
};

const normalizeData = (data) => ({
  ...EMPTY_DATA,
  ...data,
  travel: { ...EMPTY_DATA.travel, ...(data.travel || {}) },
  playerDisplay: { ...EMPTY_DATA.playerDisplay, ...(data.playerDisplay || {}) },
});

const loadData = (key) => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || 'null');
    return parsed && typeof parsed === 'object' ? normalizeData(parsed) : EMPTY_DATA;
  } catch {
    return EMPTY_DATA;
  }
};

export default function DmToolsPanel({
  activeCampaign,
  toast,
  onOpenCombat,
  privateCampaignState,
  updatePrivateCampaignState,
  isCloudSync,
  syncStatus,
}) {
  const campaignId = activeCampaign?.id || 'baldur';
  const storageKey = `dd5e-dm-tools-${campaignId}`;
  const [dataByCampaign, setDataByCampaign] = useState(() => ({
    [storageKey]: loadData(storageKey),
  }));
  const data = normalizeData(
    privateCampaignState?.dmTools || dataByCampaign[storageKey] || loadData(storageKey),
  );
  const [tab, setTab] = useState('notas');
  const [newMarker, setNewMarker] = useState('');
  const [secretForm, setSecretForm] = useState({ title: '', text: '' });
  const [timelineForm, setTimelineForm] = useState({ title: '', detail: '' });
  const [generator, setGenerator] = useState('');
  const [sceneSeconds, setSceneSeconds] = useState(300);
  const [sceneRunning, setSceneRunning] = useState(false);
  const [templateForm, setTemplateForm] = useState({ type: 'PNJ', name: '', detail: '' });
  const [prepForm, setPrepForm] = useState({ name: '', monsters: '', notes: '' });
  const [trapForm, setTrapForm] = useState({ name: '', trigger: '', dc: 13, damage: '2d6', clue: '', disarm: '' });
  const [clueForm, setClueForm] = useState({ title: '', type: 'Pista', detail: '', relatedId: '' });
  const [challengeForm, setChallengeForm] = useState({ title: '', skill: '', dc: 13, consequence: '', contributors: '' });
  const [treasureForm, setTreasureForm] = useState({ level: 1, partySize: 4, quality: 'comun' });
  const [treasureItem, setTreasureItem] = useState('');
  const [rollForm, setRollForm] = useState({ label: '', formula: '1d20' });
  const broadcastRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch { /* storage unavailable */ }
  }, [data, storageKey]);

  useEffect(() => {
    if (isCloudSync && syncStatus === 'syncing') return;
    if (!privateCampaignState?.dmTools) updatePrivateCampaignState?.({ dmTools: data });
  }, [data, isCloudSync, privateCampaignState?.dmTools, syncStatus, updatePrivateCampaignState]);

  useEffect(() => {
    if (!sceneRunning) return undefined;
    const timer = window.setInterval(() => {
      setSceneSeconds((seconds) => {
        if (seconds <= 1) {
          setSceneRunning(false);
          toast('Temporizador de escena terminado', 'danger');
          return 0;
        }
        return seconds - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sceneRunning, toast]);

  useEffect(() => {
    if ('BroadcastChannel' in window) broadcastRef.current = new BroadcastChannel(`dm-player-${campaignId}`);
    return () => broadcastRef.current?.close();
  }, [campaignId]);

  const update = useCallback((patch) => {
    const next = normalizeData({ ...data, ...patch, updatedAt: new Date().toISOString() });
    setDataByCampaign((current) => ({
      ...current,
      [storageKey]: next,
    }));
    if (!isCloudSync || syncStatus !== 'syncing') updatePrivateCampaignState?.({ dmTools: next });
  }, [data, storageKey, isCloudSync, syncStatus, updatePrivateCampaignState]);
  const updateTravel = (patch) =>
    update({ travel: { ...EMPTY_DATA.travel, ...data.travel, ...patch } });

  const addTrap = (event) => {
    event.preventDefault();
    if (!trapForm.name.trim()) return;
    update({ traps: [{ id: crypto.randomUUID(), ...trapForm }, ...data.traps] });
    setTrapForm({ name: '', trigger: '', dc: 13, damage: '2d6', clue: '', disarm: '' });
  };

  const addClue = (event) => {
    event.preventDefault();
    if (!clueForm.title.trim()) return;
    update({ clues: [{ id: crypto.randomUUID(), ...clueForm }, ...data.clues] });
    setClueForm({ title: '', type: 'Pista', detail: '', relatedId: '' });
  };

  const addChallenge = (event) => {
    event.preventDefault();
    if (!challengeForm.title.trim()) return;
    update({ challenges: [{ id: crypto.randomUUID(), status: 'Pendiente', ...challengeForm }, ...data.challenges] });
    setChallengeForm({ title: '', skill: '', dc: 13, consequence: '', contributors: '' });
  };

  const generateTreasure = (event) => {
    event.preventDefault();
    const level = Math.max(1, Math.min(20, Number(treasureForm.level) || 1));
    const partySize = Math.max(1, Number(treasureForm.partySize) || 1);
    const quality = treasureForm.quality;
    const multiplier = quality === 'raro' ? 3 : quality === 'inusual' ? 1.8 : 1;
    const coins = Math.round(level * partySize * (randomFrom([8, 12, 16, 20]) * multiplier));
    const itemPool = TREASURE_ITEMS[quality] || TREASURE_ITEMS.comun;
    const items = level >= 5 || quality !== 'comun' ? [randomFrom(itemPool)] : [];
    update({ treasureDraft: { level, partySize, quality, po: coins, pp: Math.round(coins * 0.4), pc: Math.round(coins * 0.7), items } });
  };

  const addTravelEvent = () => {
    const eventText = randomFrom(TRAVEL_EVENTS[data.travel.weather] || TRAVEL_EVENTS.Despejado);
    updateTravel({ events: [eventText, ...(data.travel.events || [])].slice(0, 10) });
  };

  const rollSecret = (event) => {
    event.preventDefault();
    const match = rollForm.formula.trim().match(/^(\d{1,2})d(\d{1,3})(?:\s*([+-])\s*(\d+))?$/i);
    if (!match || Number(match[1]) < 1 || Number(match[1]) > 50 || Number(match[2]) < 2) {
      toast('Usa una fórmula válida, por ejemplo 1d20+3', 'danger');
      return;
    }
    const [, countText, sidesText, sign, modifierText] = match;
    const count = Number(countText);
    const sides = Number(sidesText);
    const modifier = Number(modifierText || 0) * (sign === '-' ? -1 : 1);
    if (sides > 1000) {
      toast('El dado no puede superar 1000 caras', 'danger');
      return;
    }
    const dice = Array.from({ length: count }, () => Math.floor(Math.random() * sides) + 1);
    const total = dice.reduce((sum, value) => sum + value, modifier);
    update({
      hiddenRolls: [{ id: crypto.randomUUID(), label: rollForm.label.trim() || 'Tirada oculta', formula: rollForm.formula.trim(), dice, modifier, total, revealed: false }, ...data.hiddenRolls],
    });
    setRollForm({ label: '', formula: '1d20' });
  };

  const addMarker = (event) => {
    const rect = event.currentTarget.getBoundingClientRect?.();
    const name = newMarker.trim();
    if (!name) return;
    const position = rect
      ? { x: Math.round(((event.clientX - rect.left) / rect.width) * 100), y: Math.round(((event.clientY - rect.top) / rect.height) * 100) }
      : { x: 50, y: 50 };
    update({ mapMarkers: [...data.mapMarkers, { id: crypto.randomUUID(), name, ...position }] });
    setNewMarker('');
  };

  const addSecretCard = (event) => {
    event.preventDefault();
    if (!secretForm.title.trim()) return;
    update({ secretCards: [{ id: crypto.randomUUID(), revealed: false, ...secretForm }, ...data.secretCards] });
    setSecretForm({ title: '', text: '' });
  };

  const addTimeline = (event) => {
    event.preventDefault();
    if (!timelineForm.title.trim()) return;
    update({ timeline: [{ id: crypto.randomUUID(), at: new Date().toISOString(), ...timelineForm }, ...data.timeline].slice(0, 40) });
    setTimelineForm({ title: '', detail: '' });
  };

  const generateNarrative = (kind) => {
    let text = '';
    if (kind === 'pnj') text = `${randomFrom(QUICK_NAMES)}, ${randomFrom(['tabernero', 'mensajero', 'mercenario', 'erudito'])}: conoce un secreto y quiere algo a cambio.`;
    if (kind === 'rumor') text = randomFrom(RUMORS);
    if (kind === 'encuentro') text = `${randomFrom(['Emboscada', 'Exploración peligrosa', 'Negociación tensa'])} en ${randomFrom(['el puerto', 'el puente', 'las catacumbas', 'el bosque'])}.`;
    if (kind === 'recompensa') text = randomFrom(REWARDS);
    if (kind === 'conflicto') text = randomFrom(CONFLICTS);
    setGenerator(text);
  };

  const addTemplate = (event) => {
    event.preventDefault();
    if (!templateForm.name.trim()) return;
    update({ templates: [{ id: crypto.randomUUID(), ...templateForm }, ...data.templates] });
    setTemplateForm({ type: 'PNJ', name: '', detail: '' });
  };

  const openPlayerWindow = () => {
    window.open(`/combate`, 'dm-player-view', 'popup=yes,width=1280,height=800');
    window.setTimeout(() => broadcastRef.current?.postMessage({
      type: 'player-view',
      value: true,
      settings: data.playerDisplay,
    }), 700);
  };

  const setPlayerDisplayOption = (key, value) => {
    const settings = { ...data.playerDisplay, [key]: value };
    update({ playerDisplay: settings });
    broadcastRef.current?.postMessage({ type: 'player-settings', value: settings });
  };

  const tabs = [
    ['notas', 'Notas'], ['mapa', 'Mapa'], ['secretos', 'Cartas'], ['generador', 'Generador'],
    ['timeline', 'Cronología'], ['pantalla', 'DM Screen'], ['preparacion', 'Preparación'],
    ['timer', 'Temporizador'], ['plantillas', 'Plantillas'], ['segunda', '2ª pantalla'],
    ['trampas', 'Trampas'], ['pistas', 'Pistas'], ['tesoro', 'Tesoro'],
    ['viaje', 'Viaje'], ['desafios', 'Desafíos'], ['tiradas', 'Tiradas ocultas'],
  ];

  return (
    <section className="bg-surface-1 border-ornate rounded-lg p-md flex flex-col gap-md">
      <div className="flex items-center justify-between gap-sm flex-wrap">
        <h2 className="epic-heading text-title-md text-accent-gold">Herramientas rápidas del DM</h2>
        <span className="text-label-sm text-text-secondary">Campaña: {activeCampaign?.name}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-xs">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)} className={`py-xs px-xs rounded text-label-sm font-semibold ${tab === key ? 'bg-accent-gold text-on-accent-gold' : 'bg-surface-2 text-text-secondary hover:text-text-primary'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'notas' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-sm">
          <textarea value={data.quickNote} onChange={(e) => update({ quickNote: e.target.value })} rows={5} placeholder="Notas rápidas: nombres, DC, decisiones…" className="md:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
          <div className="bg-surface-2 border-subtle rounded p-sm text-label-sm text-text-secondary">
            <strong className="block text-accent-gold mb-xs">Recordatorio rápido</strong>
            Acción · Reacción · Acción adicional · Movimiento · Concentración · Ataques de oportunidad
          </div>
        </div>
      )}

      {tab === 'mapa' && (
        <div className="flex flex-col gap-sm">
          <input type="url" value={data.mapUrl} onChange={(e) => update({ mapUrl: e.target.value })} placeholder="URL de mapa o imagen" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
          <div className="flex items-center gap-xs">
            <input value={newMarker} onChange={(e) => setNewMarker(e.target.value)} placeholder="Nombre del marcador" className="flex-1 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <span className="text-label-sm text-text-secondary">Escribe el nombre y pulsa el mapa</span>
          </div>
          {data.mapUrl ? (
            <div
              className="relative h-72 rounded-lg overflow-hidden border-subtle bg-canvas cursor-crosshair"
              onClick={(event) => { if (newMarker.trim()) addMarker(event); }}
            >
              <img src={data.mapUrl} alt="Mapa de campaña" className="w-full h-full object-contain" />
              {data.mapMarkers.map((marker) => (
                <button key={marker.id} type="button" onClick={(event) => { event.stopPropagation(); update({ mapMarkers: data.mapMarkers.filter((item) => item.id !== marker.id) }); }} title="Quitar marcador" className="absolute -translate-x-1/2 -translate-y-1/2 px-xs py-0.5 rounded-full bg-semantic-danger text-white text-label-sm font-bold shadow-lg" style={{ left: `${marker.x}%`, top: `${marker.y}%` }}>
                  {marker.name}
                </button>
              ))}
            </div>
          ) : <p className="text-label-sm text-text-secondary">Añade una URL para mostrar el mapa.</p>}
        </div>
      )}

      {tab === 'secretos' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-sm">
          <form onSubmit={addSecretCard} className="flex flex-col gap-xs bg-surface-2 border-subtle rounded p-sm">
            <input value={secretForm.title} onChange={(e) => setSecretForm((f) => ({ ...f, title: e.target.value }))} placeholder="Título secreto" className="px-sm py-xs rounded bg-surface-1 border-subtle text-body-sm text-text-primary" />
            <textarea value={secretForm.text} onChange={(e) => setSecretForm((f) => ({ ...f, text: e.target.value }))} rows={3} placeholder="Información privada…" className="px-sm py-xs rounded bg-surface-1 border-subtle text-body-sm text-text-primary resize-y" />
            <button type="submit" className="py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Crear carta</button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
            {data.secretCards.map((card) => (
              <button key={card.id} type="button" onClick={() => update({ secretCards: data.secretCards.map((item) => item.id === card.id ? { ...item, revealed: !item.revealed } : item) })} className={`text-left p-sm rounded border ${card.revealed ? 'border-semantic-hp/50 bg-semantic-hp/10' : 'border-accent-gold/40 bg-surface-2'}`}>
                <strong className="block text-accent-gold">{card.title}</strong>
                <span className="text-body-sm text-text-secondary">{card.revealed ? card.text : 'Toca para revelar'}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'generador' && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-xs">
          {[['pnj','PNJ'],['rumor','Rumor'],['encuentro','Encuentro'],['recompensa','Recompensa'],['conflicto','Conflicto']].map(([kind,label]) => (
            <button key={kind} type="button" onClick={() => generateNarrative(kind)} className="py-sm rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50">{label}</button>
          ))}
          {generator && <div className="sm:col-span-5 p-md rounded border-ornate bg-surface-2 text-body-md text-text-primary">{generator}</div>}
        </div>
      )}

      {tab === 'timeline' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={addTimeline} className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-xs">
            <input value={timelineForm.title} onChange={(e) => setTimelineForm((f) => ({ ...f, title: e.target.value }))} placeholder="Evento o escena" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={timelineForm.detail} onChange={(e) => setTimelineForm((f) => ({ ...f, detail: e.target.value }))} placeholder="Detalle" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <button type="submit" className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Añadir</button>
          </form>
          <div className="relative pl-md flex flex-col gap-xs">
            <div className="absolute left-1 top-0 bottom-0 w-px bg-accent-gold/30" />
            {data.timeline.map((item) => (
              <div key={item.id} className="relative pl-sm py-xs">
                <span className="absolute -left-md top-2 w-2 h-2 rounded-full bg-accent-gold" />
                <strong className="block text-text-primary text-body-sm">{item.title}</strong>
                {item.detail && <span className="text-label-sm text-text-secondary">{item.detail}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'pantalla' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-xs">
          {[['Acción', 'Atacar, conjuro, correr, esquivar'], ['Movimiento', 'Velocidad actual'], ['Reacción', 'Fuera de tu turno'], ['Acción adicional', 'Solo si un rasgo la permite'], ['Cobertura', '+2 media · +5 tres cuartos'], ['Descanso corto', '1 hora'], ['Descanso largo', '8 horas'], ['Concentración', 'CD máx. 10 o daño/2']].map(([title, detail]) => (
            <div key={title} className="p-sm rounded bg-surface-2 border-subtle"><strong className="block text-accent-gold text-label-sm">{title}</strong><span className="text-label-sm text-text-secondary">{detail}</span></div>
          ))}
        </div>
      )}

      {tab === 'preparacion' && (
        <form onSubmit={(event) => { event.preventDefault(); if (!prepForm.name.trim()) return; update({ preparation: [{ id: crypto.randomUUID(), ...prepForm }, ...data.preparation] }); setPrepForm({ name: '', monsters: '', notes: '' }); }} className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
          <input value={prepForm.name} onChange={(e) => setPrepForm((f) => ({ ...f, name: e.target.value }))} placeholder="Nombre del encuentro" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
          <input value={prepForm.monsters} onChange={(e) => setPrepForm((f) => ({ ...f, monsters: e.target.value }))} placeholder="Monstruos y cantidades" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
          <input value={prepForm.notes} onChange={(e) => setPrepForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Notas privadas" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
          <button type="submit" className="sm:col-start-3 px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Preparar encuentro</button>
          <div className="sm:col-span-3 flex flex-wrap gap-xs">{data.preparation.map((item) => <div key={item.id} className="px-sm py-xs rounded bg-surface-2 border-subtle"><strong className="text-accent-gold">{item.name}</strong><span className="block text-label-sm text-text-secondary">{item.monsters}</span></div>)}</div>
        </form>
      )}

      {tab === 'timer' && (
        <div className="flex items-center flex-wrap gap-sm">
          {[60, 300, 600, 1800].map((seconds) => <button key={seconds} type="button" onClick={() => { setSceneSeconds(seconds); setSceneRunning(false); }} className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold">{seconds < 60 ? `${seconds}s` : `${seconds / 60}m`}</button>)}
          <strong className={`font-stat text-stat-xl tabular-data ${sceneSeconds <= 10 ? 'text-semantic-danger' : 'text-text-primary'}`}>{String(Math.floor(sceneSeconds / 60)).padStart(2,'0')}:{String(sceneSeconds % 60).padStart(2,'0')}</strong>
          <button type="button" onClick={() => setSceneRunning((running) => !running)} className="px-md py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">{sceneRunning ? 'Pausar' : 'Iniciar'}</button>
        </div>
      )}

      {tab === 'plantillas' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={addTemplate} className="grid grid-cols-1 sm:grid-cols-[120px_1fr_2fr_auto] gap-xs">
            <select value={templateForm.type} onChange={(e) => setTemplateForm((f) => ({ ...f, type: e.target.value }))} className="px-xs py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"><option>PNJ</option><option>Tienda</option><option>Trampa</option><option>Lugar</option></select>
            <input value={templateForm.name} onChange={(e) => setTemplateForm((f) => ({ ...f, name: e.target.value }))} placeholder="Nombre" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={templateForm.detail} onChange={(e) => setTemplateForm((f) => ({ ...f, detail: e.target.value }))} placeholder="Detalles rápidos" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <button type="submit" className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Guardar</button>
          </form>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-xs">{data.templates.map((template) => <div key={template.id} className="p-sm rounded bg-surface-2 border-subtle"><span className="block text-label-sm text-accent-gold">{template.type}</span><strong className="text-body-sm text-text-primary">{template.name}</strong>{template.detail && <p className="text-label-sm text-text-secondary">{template.detail}</p>}</div>)}</div>
        </div>
      )}

      {tab === 'segunda' && (
        <div className="flex flex-col gap-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-sm">
            <div><strong className="block text-accent-gold">Ventana para jugadores</strong><p className="text-body-sm text-text-secondary">La vista de jugadores oculta los controles y datos privados del DM.</p></div>
            <button type="button" onClick={openPlayerWindow} className="px-md py-sm rounded bg-semantic-magic/15 border border-semantic-magic/50 text-semantic-magic font-semibold">Abrir segunda pantalla</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
            {[
              ['showInitiative', 'Mostrar iniciativa'],
              ['showHealth', 'Mostrar vida de enemigos'],
              ['showConditions', 'Mostrar condiciones'],
            ].map(([key, label]) => (
              <label key={key} className="flex items-center gap-xs p-sm rounded bg-surface-2 border-subtle text-label-sm text-text-primary">
                <input type="checkbox" checked={Boolean(data.playerDisplay[key])} onChange={(e) => setPlayerDisplayOption(key, e.target.checked)} />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      {tab === 'trampas' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={addTrap} className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
            <input required value={trapForm.name} onChange={(e) => setTrapForm((form) => ({ ...form, name: e.target.value }))} placeholder="Nombre de la trampa" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={trapForm.trigger} onChange={(e) => setTrapForm((form) => ({ ...form, trigger: e.target.value }))} placeholder="Disparador (placa, puerta...)" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <label className="flex items-center gap-xs text-label-sm text-text-secondary">CD para detectarla <input type="number" min="1" value={trapForm.dc} onChange={(e) => setTrapForm((form) => ({ ...form, dc: e.target.value }))} className="w-20 px-xs py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <input value={trapForm.damage} onChange={(e) => setTrapForm((form) => ({ ...form, damage: e.target.value }))} placeholder="Daño (ej. 2d6)" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={trapForm.clue} onChange={(e) => setTrapForm((form) => ({ ...form, clue: e.target.value }))} placeholder="Pista para detectarla" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={trapForm.disarm} onChange={(e) => setTrapForm((form) => ({ ...form, disarm: e.target.value }))} placeholder="Cómo desactivarla" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <button type="submit" className="sm:col-span-2 py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Guardar trampa</button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-xs">
            {data.traps.map((trap) => (
              <article key={trap.id} className="p-sm rounded bg-surface-2 border-subtle">
                <div className="flex justify-between gap-sm"><strong className="text-accent-gold">{trap.name}</strong><button type="button" onClick={() => update({ traps: data.traps.filter((item) => item.id !== trap.id) })} aria-label={`Eliminar ${trap.name}`} className="text-text-muted hover:text-semantic-danger">×</button></div>
                <p className="text-label-sm text-text-secondary">{trap.trigger || 'Sin disparador'} · CD {trap.dc} · Daño {trap.damage || '—'}</p>
                {trap.clue && <p className="text-label-sm text-text-primary">Pista: {trap.clue}</p>}
                {trap.disarm && <p className="text-label-sm text-text-primary">Desactivación: {trap.disarm}</p>}
              </article>
            ))}
            {data.traps.length === 0 && <p className="text-label-sm text-text-secondary">Aún no hay trampas preparadas.</p>}
          </div>
        </div>
      )}

      {tab === 'pistas' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={addClue} className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
            <input required value={clueForm.title} onChange={(e) => setClueForm((form) => ({ ...form, title: e.target.value }))} placeholder="Personaje, lugar o pista" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <select value={clueForm.type} onChange={(e) => setClueForm((form) => ({ ...form, type: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"><option>Pista</option><option>PNJ</option><option>Lugar</option><option>Facción</option></select>
            <textarea value={clueForm.detail} onChange={(e) => setClueForm((form) => ({ ...form, detail: e.target.value }))} rows={2} placeholder="Detalle privado" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
            <select value={clueForm.relatedId} onChange={(e) => setClueForm((form) => ({ ...form, relatedId: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"><option value="">Sin conectar</option>{data.clues.map((clue) => <option key={clue.id} value={clue.id}>{clue.title}</option>)}</select>
            <button type="submit" className="sm:col-span-2 py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Añadir al tablero</button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-xs">
            {data.clues.map((clue) => {
              const linked = data.clues.find((item) => item.id === clue.relatedId);
              return (
                <article key={clue.id} className="p-sm rounded bg-surface-2 border-subtle">
                  <div className="flex justify-between gap-sm"><span className="text-label-sm text-accent-gold">{clue.type}</span><button type="button" onClick={() => update({ clues: data.clues.filter((item) => item.id !== clue.id).map((item) => item.relatedId === clue.id ? { ...item, relatedId: '' } : item) })} aria-label={`Eliminar ${clue.title}`} className="text-text-muted hover:text-semantic-danger">×</button></div>
                  <strong className="block text-body-sm text-text-primary">{clue.title}</strong>
                  {clue.detail && <p className="text-label-sm text-text-secondary">{clue.detail}</p>}
                  {linked && <p className="mt-xs text-label-sm text-semantic-magic">Conectado con → {linked.title}</p>}
                </article>
              );
            })}
            {data.clues.length === 0 && <p className="text-label-sm text-text-secondary">Añade pistas y relaciónalas entre sí para seguir el misterio.</p>}
          </div>
        </div>
      )}

      {tab === 'tesoro' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={generateTreasure} className="grid grid-cols-2 sm:grid-cols-4 gap-xs items-end">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Nivel medio<input type="number" min="1" max="20" value={treasureForm.level} onChange={(e) => setTreasureForm((form) => ({ ...form, level: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Tamaño del grupo<input type="number" min="1" value={treasureForm.partySize} onChange={(e) => setTreasureForm((form) => ({ ...form, partySize: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <select value={treasureForm.quality} onChange={(e) => setTreasureForm((form) => ({ ...form, quality: e.target.value }))} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"><option value="comun">Sencillo</option><option value="inusual">Inusual</option><option value="raro">Raro</option></select>
            <button type="submit" className="py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Generar botín</button>
          </form>
          {data.treasureDraft && (
            <div className="p-sm rounded bg-surface-2 border-subtle flex flex-col gap-sm">
              <p className="text-label-sm text-text-secondary">Sugerencia ajustable · Nivel {data.treasureDraft.level} · {data.treasureDraft.partySize} aventureros</p>
              <div className="grid grid-cols-3 gap-xs">
                {['po', 'pp', 'pc'].map((coin) => <label key={coin} className="flex flex-col gap-xs text-label-sm text-text-secondary">{coin.toUpperCase()}<input type="number" min="0" value={data.treasureDraft[coin]} onChange={(e) => update({ treasureDraft: { ...data.treasureDraft, [coin]: Math.max(0, Number(e.target.value) || 0) } })} className="px-sm py-xs rounded bg-surface-1 border-subtle text-body-sm text-text-primary" /></label>)}
              </div>
              <ul className="list-disc pl-md text-body-sm text-text-primary">{data.treasureDraft.items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>
              <div className="flex gap-xs">
                <input value={treasureItem} onChange={(e) => setTreasureItem(e.target.value)} placeholder="Añadir objeto o recompensa" className="flex-1 px-sm py-xs rounded bg-surface-1 border-subtle text-body-sm text-text-primary" />
                <button type="button" onClick={() => { if (!treasureItem.trim()) return; update({ treasureDraft: { ...data.treasureDraft, items: [...data.treasureDraft.items, treasureItem.trim()] } }); setTreasureItem(''); }} className="px-sm py-xs rounded bg-surface-1 border-subtle text-label-sm text-accent-gold">Añadir objeto</button>
              </div>
              <button
                type="button"
                onClick={() => {
                  try {
                    localStorage.setItem(`dd5e-pending-treasure-${campaignId}`, JSON.stringify({
                      po: data.treasureDraft.po,
                      pp: data.treasureDraft.pp,
                      pc: data.treasureDraft.pc,
                    }));
                    onOpenCombat?.();
                  } catch {
                    toast('No se pudo preparar el botín para repartir', 'danger');
                  }
                }}
                className="py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold"
              >
                Ajustar y repartir en combate
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'viaje' && (
        <div className="flex flex-col gap-sm">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-xs">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Días<input type="number" min="1" value={data.travel.days} onChange={(e) => updateTravel({ days: Math.max(1, Number(e.target.value) || 1) })} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Grupo<input type="number" min="1" value={data.travel.partySize} onChange={(e) => updateTravel({ partySize: Math.max(1, Number(e.target.value) || 1) })} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Ritmo<select value={data.travel.pace} onChange={(e) => updateTravel({ pace: e.target.value })} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary"><option>Lento</option><option>Normal</option><option>Rápido</option></select></label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">Clima<select value={data.travel.weather} onChange={(e) => updateTravel({ weather: e.target.value })} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">{Object.keys(TRAVEL_EVENTS).map((weather) => <option key={weather}>{weather}</option>)}</select></label>
            <input value={data.travel.route} onChange={(e) => updateTravel({ route: e.target.value })} placeholder="Ruta o destino" aria-label="Ruta o destino" className="self-end px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
          </div>
          <div className="p-sm rounded bg-surface-2 border-subtle text-body-sm text-text-secondary">
            <strong className="text-accent-gold">Plan estimado:</strong> {data.travel.days * ({ Lento: 24, Normal: 30, Rápido: 36 }[data.travel.pace] || 30)} km · {data.travel.days * data.travel.partySize} raciones · {data.travel.days * data.travel.partySize * 3} L de agua para el grupo.
          </div>
          <div className="flex items-center gap-xs"><button type="button" onClick={addTravelEvent} className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Generar evento de camino</button><button type="button" onClick={() => updateTravel({ events: [] })} className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-secondary">Limpiar eventos</button></div>
          {data.travel.events.map((eventText, index) => <p key={`${eventText}-${index}`} className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary">{eventText}</p>)}
        </div>
      )}

      {tab === 'desafios' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={addChallenge} className="grid grid-cols-1 sm:grid-cols-2 gap-xs">
            <input required value={challengeForm.title} onChange={(e) => setChallengeForm((form) => ({ ...form, title: e.target.value }))} placeholder="Nombre del desafío" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input value={challengeForm.skill} onChange={(e) => setChallengeForm((form) => ({ ...form, skill: e.target.value }))} placeholder="Prueba o habilidad (ej. Atletismo)" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <label className="flex items-center gap-xs text-label-sm text-text-secondary">CD <input type="number" min="1" value={challengeForm.dc} onChange={(e) => setChallengeForm((form) => ({ ...form, dc: e.target.value }))} className="w-20 px-xs py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" /></label>
            <input value={challengeForm.contributors} onChange={(e) => setChallengeForm((form) => ({ ...form, contributors: e.target.value }))} placeholder="Quién puede contribuir" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <textarea value={challengeForm.consequence} onChange={(e) => setChallengeForm((form) => ({ ...form, consequence: e.target.value }))} rows={2} placeholder="Consecuencia de éxito o fallo" className="sm:col-span-2 px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary resize-y" />
            <button type="submit" className="sm:col-span-2 py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Crear desafío</button>
          </form>
          {data.challenges.map((challenge) => (
            <article key={challenge.id} className="p-sm rounded bg-surface-2 border-subtle">
              <div className="flex items-start justify-between gap-sm"><div><strong className="text-accent-gold">{challenge.title}</strong><p className="text-label-sm text-text-secondary">{challenge.skill || 'Prueba'} · CD {challenge.dc} · {challenge.contributors || 'Aportes del grupo'}</p></div><div className="flex gap-xs"><button type="button" onClick={() => update({ challenges: data.challenges.map((item) => item.id === challenge.id ? { ...item, status: item.status === 'Completado' ? 'Pendiente' : 'Completado' } : item) })} className="text-label-sm text-semantic-hp">{challenge.status === 'Completado' ? 'Reabrir' : 'Completar'}</button><button type="button" onClick={() => update({ challenges: data.challenges.filter((item) => item.id !== challenge.id) })} aria-label={`Eliminar ${challenge.title}`} className="text-text-muted hover:text-semantic-danger">×</button></div></div>
              {challenge.consequence && <p className="mt-xs text-body-sm text-text-primary">{challenge.consequence}</p>}
              <span className={`text-label-sm ${challenge.status === 'Completado' ? 'text-semantic-hp' : 'text-text-secondary'}`}>{challenge.status}</span>
            </article>
          ))}
          {data.challenges.length === 0 && <p className="text-label-sm text-text-secondary">Define pruebas, CD, participantes y consecuencias.</p>}
        </div>
      )}

      {tab === 'tiradas' && (
        <div className="flex flex-col gap-sm">
          <form onSubmit={rollSecret} className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-xs">
            <input value={rollForm.label} onChange={(e) => setRollForm((form) => ({ ...form, label: e.target.value }))} placeholder="Etiqueta (ej. Percepción del guardia)" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <input required value={rollForm.formula} onChange={(e) => setRollForm((form) => ({ ...form, formula: e.target.value }))} aria-label="Fórmula de dados" placeholder="1d20+3" className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary" />
            <button type="submit" className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold">Tirar en secreto</button>
          </form>
          <p className="text-label-sm text-text-secondary">Los resultados permanecen ocultos hasta que pulses «Revelar».</p>
          {data.hiddenRolls.map((roll) => (
            <div key={roll.id} className="flex items-center justify-between gap-sm p-sm rounded bg-surface-2 border-subtle">
              <div><strong className="block text-body-sm text-text-primary">{roll.label}</strong><span className="text-label-sm text-text-secondary">{roll.formula} · {roll.revealed ? `Dados [${roll.dice.join(', ')}] ${roll.modifier >= 0 ? '+' : ''}${roll.modifier} = ${roll.total}` : 'Resultado oculto'}</span></div>
              <div className="flex gap-xs shrink-0"><button type="button" onClick={() => update({ hiddenRolls: data.hiddenRolls.map((item) => item.id === roll.id ? { ...item, revealed: !item.revealed } : item) })} className="px-sm py-xs rounded bg-surface-1 border-subtle text-label-sm text-accent-gold">{roll.revealed ? 'Ocultar' : 'Revelar'}</button><button type="button" onClick={() => update({ hiddenRolls: data.hiddenRolls.filter((item) => item.id !== roll.id) })} aria-label={`Eliminar tirada ${roll.label}`} className="text-text-muted hover:text-semantic-danger">×</button></div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
