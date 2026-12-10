import { useEffect, useRef, useState } from 'react';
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

const randomFrom = (items) => items[Math.floor(Math.random() * items.length)];

export default function DmToolsPanel({ activeCampaign, toast }) {
  const campaignId = activeCampaign?.id || 'baldur';
  const storageKey = `dd5e-dm-tools-${campaignId}`;
  const [tab, setTab] = useState('notas');
  const [data, setData] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return parsed && typeof parsed === 'object'
        ? { quickNote: '', mapUrl: '', mapMarkers: [], secretCards: [], timeline: [], preparation: [], templates: [], ...parsed }
        : { quickNote: '', mapUrl: '', mapMarkers: [], secretCards: [], timeline: [], preparation: [], templates: [] };
    } catch {
      return { quickNote: '', mapUrl: '', mapMarkers: [], secretCards: [], timeline: [], preparation: [], templates: [] };
    }
  });
  const [newMarker, setNewMarker] = useState('');
  const [secretForm, setSecretForm] = useState({ title: '', text: '' });
  const [timelineForm, setTimelineForm] = useState({ title: '', detail: '' });
  const [generator, setGenerator] = useState('');
  const [sceneSeconds, setSceneSeconds] = useState(300);
  const [sceneRunning, setSceneRunning] = useState(false);
  const [templateForm, setTemplateForm] = useState({ type: 'PNJ', name: '', detail: '' });
  const [prepForm, setPrepForm] = useState({ name: '', monsters: '', notes: '' });
  const broadcastRef = useRef(null);

  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch { /* storage unavailable */ }
  }, [data, storageKey]);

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

  const update = (patch) => setData((current) => ({ ...current, ...patch }));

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
    window.setTimeout(() => broadcastRef.current?.postMessage({ type: 'player-view', value: true }), 700);
  };

  const tabs = [
    ['notas', 'Notas'], ['mapa', 'Mapa'], ['secretos', 'Cartas'], ['generador', 'Generador'],
    ['timeline', 'Cronología'], ['pantalla', 'DM Screen'], ['preparacion', 'Preparación'],
    ['timer', 'Temporizador'], ['plantillas', 'Plantillas'], ['segunda', '2ª pantalla'],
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
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-sm">
          <div><strong className="block text-accent-gold">Ventana para jugadores</strong><p className="text-body-sm text-text-secondary">Abre una vista limpia y activa el modo jugador en combate.</p></div>
          <button type="button" onClick={openPlayerWindow} className="px-md py-sm rounded bg-semantic-magic/15 border border-semantic-magic/50 text-semantic-magic font-semibold">Abrir segunda pantalla</button>
        </div>
      )}
    </section>
  );
}
