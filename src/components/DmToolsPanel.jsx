import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import MonsterPortrait from './MonsterPortrait';
import DmRehearsalModal from './DmRehearsalModal';
import { SRD_MONSTERS } from '../data/dndData';
import { evaluateEncounter } from '../utils/character';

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
const DEFAULT_PREP_CHECKLIST = [
  'Repasar continuidad pendiente',
  'Preparar escena y descripción inicial',
  'Revisar PNJ y facciones relevantes',
  'Dejar pistas listas para revelar',
  'Comprobar encuentro y recompensas',
];
const DM_TOOL_GROUPS = [
  {
    label: 'En mesa',
    tabs: [
      ['notas', 'Notas'], ['mapa', 'Mapa'], ['pantalla', 'DM Screen'],
      ['segunda', '2ª pantalla'], ['timer', 'Temporizador'],
    ],
  },
  {
    label: 'Preparación',
    tabs: [
      ['preparacion', 'Preparación'], ['encuentros', 'Encuentros'], ['escenas', 'Escenas'],
      ['plantillas', 'Plantillas'], ['timeline', 'Cronología'], ['relaciones', 'Relaciones'],
    ],
  },
  {
    label: 'Recursos',
    tabs: [
      ['secretos', 'Cartas'], ['generador', 'Generador'], ['trampas', 'Trampas'],
      ['pistas', 'Pistas'], ['tesoro', 'Tesoro'], ['viaje', 'Viaje'],
      ['desafios', 'Desafíos'], ['tiradas', 'Tiradas ocultas'],
    ],
  },
];
const SIMPLE_TOOL_TABS = [
  ['notas', 'Notas'],
  ['preparacion', 'Preparación'],
  ['timer', 'Temporizador'],
  ['encuentros', 'Encuentros'],
  ['segunda', '2ª pantalla'],
];
const DM_TOOL_TABS = DM_TOOL_GROUPS.flatMap(({ tabs }) => tabs);
const SIMPLE_TOOL_TAB_KEYS = new Set(SIMPLE_TOOL_TABS.map(([key]) => key));

const randomFrom = (items) => items[Math.floor(Math.random() * items.length)];
const EMPTY_DATA = {
  quickNote: '',
  mapUrl: '',
  mapMarkers: [],
  secretCards: [],
  timeline: [],
  scenes: [],
  preparation: [],
  relationships: [],
  templates: [],
  traps: [],
  clues: [],
  challenges: [],
  hiddenRolls: [],
  travel: { days: 1, partySize: 4, pace: 'Normal', weather: 'Despejado', route: '', events: [] },
  treasureDraft: null,
  playerDisplay: { showInitiative: true, showHealth: true, showConditions: true, showHeroEffects: false },
};

const normalizeData = (data) => ({
  ...EMPTY_DATA,
  ...data,
  preparation: Array.isArray(data.preparation)
    ? data.preparation.filter((item) => item && typeof item === 'object').map((item, index) => {
      const checklist = Array.isArray(item.checklist)
        ? item.checklist.filter((step) => typeof step === 'string' || (step && typeof step === 'object'))
        : DEFAULT_PREP_CHECKLIST.map((label, step) => ({
          id: `legacy-${item.id || index}-${step}`,
          label,
          completed: false,
        }));
      return {
        ...item,
        checklist: checklist.map((step, stepIndex) => typeof step === 'string'
          ? { id: `legacy-${item.id || index}-${stepIndex}`, label: step, completed: false }
          : {
            ...step,
            id: typeof step.id === 'string' ? step.id : `legacy-${item.id || index}-${stepIndex}`,
            label: typeof step.label === 'string' ? step.label : '',
            completed: Boolean(step.completed),
          }),
      };
    })
    : [],
  relationships: Array.isArray(data.relationships)
    ? data.relationships.filter((item) => item && typeof item === 'object')
    : [],
  scenes: Array.isArray(data.scenes)
    ? data.scenes.filter((item) => item && typeof item === 'object' && typeof item.title === 'string').map((item) => ({
      ...item,
      description: typeof item.description === 'string' ? item.description : '',
      npcs: typeof item.npcs === 'string' ? item.npcs : '',
      clues: typeof item.clues === 'string' ? item.clues : '',
      encounter: typeof item.encounter === 'string' ? item.encounter : '',
      notes: typeof item.notes === 'string' ? item.notes : '',
      status: ['Preparada', 'Actual', 'Cerrada'].includes(item.status) ? item.status : 'Preparada',
    }))
    : [],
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
  npcs = [],
  characters = [],
  toast,
  onOpenCombat,
  privateCampaignState,
  updatePrivateCampaignState,
  isCloudSync,
  syncStatus,
  initialTab,
  publicSceneTitle = '',
  publicSceneId = '',
  onPublishScene,
  onClearPublishedScene,
  onOpenProjector,
  requestDiceRoll,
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
  const [mapViewerOpen, setMapViewerOpen] = useState(false);
  const [mapZoom, setMapZoom] = useState(1);
  const [mapAspectRatio, setMapAspectRatio] = useState(16 / 9);
  const mapExpandButtonRef = useRef(null);
  const mapCloseButtonRef = useRef(null);
  const mapViewerWasOpen = useRef(false);
  const [newMarker, setNewMarker] = useState('');
  const [secretForm, setSecretForm] = useState({ title: '', text: '' });
  const [timelineForm, setTimelineForm] = useState({ title: '', detail: '' });
  const [generator, setGenerator] = useState('');
  const [monsterForm, setMonsterForm] = useState({
    name: SRD_MONSTERS[0]?.name || '',
    quantity: '1',
  });
  const [encounterDraft, setEncounterDraft] = useState({ name: '', monsters: [] });
  const [relationshipForm, setRelationshipForm] = useState({
    from: '',
    to: '',
    type: 'Alianza',
    detail: '',
  });
  const [sceneSeconds, setSceneSeconds] = useState(300);
  const [sceneTotalSeconds, setSceneTotalSeconds] = useState(300);
  const [sceneRunning, setSceneRunning] = useState(false);
  const [customTimerMinutes, setCustomTimerMinutes] = useState('2');
  const [timerPurpose, setTimerPurpose] = useState('Escena');
  const [templateForm, setTemplateForm] = useState({ type: 'PNJ', name: '', detail: '' });
  const [prepForm, setPrepForm] = useState({
    name: '',
    scene: '',
    monsters: '',
    npcs: '',
    clues: '',
    notes: '',
  });
  const [trapForm, setTrapForm] = useState({ name: '', trigger: '', dc: 13, damage: '2d6', clue: '', disarm: '' });
  const [clueForm, setClueForm] = useState({ title: '', type: 'Pista', detail: '', relatedId: '' });
  const [challengeForm, setChallengeForm] = useState({ title: '', skill: '', dc: 13, consequence: '', contributors: '' });
  const [treasureForm, setTreasureForm] = useState({ level: 1, partySize: 4, quality: 'comun' });
  const [treasureItem, setTreasureItem] = useState('');
  const [rollForm, setRollForm] = useState({ label: '', formula: '1d20' });
  const [sceneForm, setSceneForm] = useState({
    title: '',
    description: '',
    npcs: '',
    clues: '',
    encounter: '',
    notes: '',
  });
  const [rehearsalScenario, setRehearsalScenario] = useState(null);
  const broadcastRef = useRef(null);
  const lastInitialTab = useRef(null);

  useEffect(() => {
    if (!mapViewerOpen) {
      if (mapViewerWasOpen.current) mapExpandButtonRef.current?.focus();
      mapViewerWasOpen.current = false;
      return undefined;
    }
    mapViewerWasOpen.current = true;
    mapCloseButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMapViewerOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mapViewerOpen]);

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

  useEffect(() => {
    if (!initialTab) {
      lastInitialTab.current = null;
      return;
    }
    if (lastInitialTab.current === initialTab || !DM_TOOL_TABS.some(([key]) => key === initialTab)) return;
    lastInitialTab.current = initialTab;
    if (!SIMPLE_TOOL_TAB_KEYS.has(initialTab) && data.workspaceMode !== 'advanced') {
      update({ workspaceMode: 'advanced' });
    }
    setTab(initialTab);
  }, [data.workspaceMode, initialTab, update]);

  const setWorkspaceMode = (mode) => {
    update({ workspaceMode: mode });
    if (mode === 'simple' && !SIMPLE_TOOL_TAB_KEYS.has(tab)) setTab('notas');
  };

  const addScene = (event) => {
    event.preventDefault();
    const title = sceneForm.title.trim();
    if (!title) return;
    update({
      scenes: [...data.scenes, {
        id: crypto.randomUUID(),
        ...sceneForm,
        title,
        status: data.scenes.length ? 'Preparada' : 'Actual',
      }],
    });
    setSceneForm({ title: '', description: '', npcs: '', clues: '', encounter: '', notes: '' });
  };

  const moveScene = (sceneId, direction) => {
    const currentIndex = data.scenes.findIndex((scene) => scene.id === sceneId);
    const nextIndex = currentIndex + direction;
    if (currentIndex < 0 || nextIndex < 0 || nextIndex >= data.scenes.length) return;
    const scenes = [...data.scenes];
    [scenes[currentIndex], scenes[nextIndex]] = [scenes[nextIndex], scenes[currentIndex]];
    update({ scenes });
  };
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

  const rollSecret = async (event) => {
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
    const roll = await requestDiceRoll({
      title: rollForm.label.trim() || 'Tirada del DM',
      dice: Array.from({ length: count }, () => sides),
    });
    if (!roll) return;
    const dice = roll.rolls;
    const total = dice.reduce((sum, value) => sum + value, modifier);
    if (roll.manual) {
      toast(`Resultado físico: ${total} (${dice.join(', ')}${modifier ? ` ${modifier > 0 ? '+' : ''}${modifier}` : ''})`, 'gold');
    } else {
      update({
        hiddenRolls: [{ id: crypto.randomUUID(), label: rollForm.label.trim() || 'Tirada oculta', formula: rollForm.formula.trim(), dice, modifier, total, revealed: false }, ...data.hiddenRolls],
      });
    }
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

  const addPreparation = (event) => {
    event.preventDefault();
    const name = prepForm.name.trim();
    if (!name) return;
    update({
      preparation: [{
        id: crypto.randomUUID(),
        ...prepForm,
        name,
        checklist: DEFAULT_PREP_CHECKLIST.map((label) => ({
          id: crypto.randomUUID(),
          label,
          completed: false,
        })),
        createdAt: new Date().toISOString(),
      }, ...data.preparation],
    });
    setPrepForm({ name: '', scene: '', monsters: '', npcs: '', clues: '', notes: '' });
    toast('Preparación guardada como plantilla reutilizable', 'heal');
  };

  const addRelationship = (event) => {
    event.preventDefault();
    const from = relationshipForm.from.trim();
    const to = relationshipForm.to.trim();
    if (!from || !to) {
      toast('Escribe los dos lados de la relación.', 'danger');
      return;
    }
    update({
      relationships: [{
        id: crypto.randomUUID(),
        from,
        to,
        type: relationshipForm.type,
        detail: relationshipForm.detail.trim(),
      }, ...data.relationships],
    });
    setRelationshipForm({ from: '', to: '', type: 'Alianza', detail: '' });
  };

  const addMonsterToEncounter = (event) => {
    event.preventDefault();
    const monster = SRD_MONSTERS.find((item) => item.name === monsterForm.name);
    const quantity = Number(monsterForm.quantity);
    if (!monster || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      toast('Elige una criatura y una cantidad entre 1 y 20.', 'danger');
      return;
    }
    const entries = Array.from({ length: quantity }, (_, index) => ({
      id: crypto.randomUUID(),
      ...monster,
      name: quantity > 1 ? `${monster.name} ${index + 1}` : monster.name,
    }));
    setEncounterDraft((current) => ({
      ...current,
      monsters: [...current.monsters, ...entries],
    }));
  };

  const saveEncounterPlan = () => {
    if (!encounterDraft.monsters.length) {
      toast('Añade al menos una criatura al encuentro.', 'danger');
      return false;
    }
    let savedTemplates;
    try {
      const saved = JSON.parse(localStorage.getItem('dd5e-encounter-library-v1') || '[]');
      if (!Array.isArray(saved)) throw new Error('La biblioteca de encuentros no tiene un formato válido.');
      savedTemplates = saved;
    } catch (error) {
      console.error('No se pudo leer la biblioteca de encuentros.', error);
      toast('No se pudo leer la biblioteca de encuentros guardada.', 'danger');
      return false;
    }
    const template = {
      id: crypto.randomUUID(),
      name: encounterDraft.name.trim() || `Encuentro ${savedTemplates.length + 1}`,
      environment: '',
      savedAt: new Date().toISOString(),
      entries: encounterDraft.monsters.map((monster) => ({
        name: monster.name,
        hp: monster.hp,
        maxHp: monster.hp,
        ac: monster.ac,
        xp: monster.xp,
        initBonus: monster.bonus,
        atkName: monster.atkName,
        atkBonus: monster.atkBonus,
        atkDmg: monster.atkDmg,
      })),
    };
    try {
      localStorage.setItem('dd5e-encounter-library-v1', JSON.stringify([template, ...savedTemplates].slice(0, 30)));
    } catch (error) {
      console.error('No se pudo guardar el encuentro.', error);
      toast('No se pudo guardar el encuentro en este dispositivo.', 'danger');
      return false;
    }
    toast(`Encuentro guardado: ${template.name}. Cárgalo desde la biblioteca de Combate.`, 'heal');
    return true;
  };

  const duplicatePreparation = (preparation) => {
    update({
      preparation: [{
        ...preparation,
        id: crypto.randomUUID(),
        name: `${preparation.name} · nueva sesión`,
        checklist: (preparation.checklist || []).map((item) => ({
          ...item,
          id: crypto.randomUUID(),
          completed: false,
        })),
        createdAt: new Date().toISOString(),
      }, ...data.preparation],
    });
  };

  const togglePreparationItem = (preparationId, checklistId, completed) => {
    update({
      preparation: data.preparation.map((preparation) => preparation.id !== preparationId
        ? preparation
        : {
          ...preparation,
          checklist: preparation.checklist.map((item) => item.id === checklistId
            ? { ...item, completed }
            : item),
        }),
    });
  };

  const setSceneTimer = (seconds) => {
    setSceneSeconds(seconds);
    setSceneTotalSeconds(seconds);
    setSceneRunning(false);
  };

  const setCustomSceneTimer = (event) => {
    event.preventDefault();
    const minutes = Number(customTimerMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 180) {
      toast('El temporizador debe durar entre 1 y 180 minutos.', 'danger');
      return;
    }
    setSceneTimer(minutes * 60);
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

  const advancedMode = data.workspaceMode === 'advanced';
  const toolGroups = advancedMode
    ? DM_TOOL_GROUPS
    : [{ label: 'Esenciales', tabs: SIMPLE_TOOL_TABS }];
  const encounterEvaluation = evaluateEncounter(characters, encounterDraft.monsters);
  const encounterDifficultyStyle = {
    Trivial: 'text-text-secondary',
    Fácil: 'text-semantic-hp',
    Medio: 'text-accent-gold',
    Difícil: 'text-semantic-warning',
    Mortal: 'text-semantic-danger',
  };

  return (
    <section id="dm-tools" className="bg-surface-1 border-ornate rounded-lg p-md flex flex-col gap-md">
      <div className="flex items-center justify-between gap-sm flex-wrap">
        <div>
          <h2 className="epic-heading text-title-md text-accent-gold">Centro de mando</h2>
          <p className="mt-xs text-label-sm text-text-secondary">
            {advancedMode ? 'Herramientas completas para preparar y dirigir.' : 'Lo esencial, con las herramientas avanzadas bajo demanda.'}
          </p>
        </div>
        <div className="flex items-center gap-xs">
          <span className="hidden text-label-sm text-text-secondary sm:inline">Campaña: {activeCampaign?.name}</span>
          <div className="flex rounded bg-surface-2 p-0.5" aria-label="Nivel de herramientas">
            {[
              ['simple', 'Simple'],
              ['advanced', 'Avanzado'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={advancedMode === (mode === 'advanced')}
                onClick={() => setWorkspaceMode(mode)}
                className={`min-h-11 rounded px-sm text-label-sm font-semibold ${
                  advancedMode === (mode === 'advanced')
                    ? 'bg-accent-gold text-on-accent-gold'
                    : 'text-text-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-md">
        {toolGroups.map((group) => (
          <div key={group.label} className="flex flex-col gap-xs">
            <h3 className="text-label-sm font-semibold uppercase tracking-wide text-text-muted">
              {group.label}
            </h3>
            <div className="grid grid-cols-2 gap-xs sm:grid-cols-3 lg:grid-cols-5">
              {group.tabs.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  aria-pressed={tab === key}
                  className={`min-h-11 rounded px-xs text-label-sm font-semibold ${
                    tab === key
                      ? 'bg-accent-gold text-on-accent-gold'
                      : 'bg-surface-2 text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="text-label-sm text-text-muted">
        Atajo: <kbd className="rounded bg-surface-2 px-xs py-0.5">Ctrl+K</kbd> para buscar y abrir herramientas o contenido de campaña.
      </p>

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
              className="relative mx-auto max-h-72 max-w-full cursor-crosshair overflow-hidden rounded-lg border-subtle bg-canvas"
              style={{ aspectRatio: mapAspectRatio, width: `min(100%, ${18 * mapAspectRatio}rem)` }}
              onClick={(event) => { if (newMarker.trim()) addMarker(event); }}
            >
              <img
                src={data.mapUrl}
                alt="Mapa de campaña"
                className="absolute inset-0 h-full w-full object-cover"
                onLoad={(event) => {
                  const { naturalWidth, naturalHeight } = event.currentTarget;
                  if (naturalWidth > 0 && naturalHeight > 0) setMapAspectRatio(naturalWidth / naturalHeight);
                }}
              />
              <button
                ref={mapExpandButtonRef}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setMapZoom(1);
                  setMapViewerOpen(true);
                }}
                aria-label="Ampliar mapa de campaña"
                className="absolute right-sm top-sm z-10 inline-flex min-h-11 items-center gap-xs rounded bg-canvas/90 px-sm text-label-sm font-semibold text-text-primary backdrop-blur"
              >
                <Icon name="open_in_full" size={16} />
                Ampliar
              </button>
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

      {tab === 'escenas' && (
        <div className="flex flex-col gap-md">
          <p className="text-body-sm text-text-secondary">
            Ordena la sesión y guarda los datos privados. Solo el título y la descripción pública se proyectan al grupo.
          </p>
          <form onSubmit={addScene} className="grid grid-cols-1 gap-xs rounded-lg bg-surface-2 p-sm md:grid-cols-2">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary md:col-span-2">
              Nombre de escena
              <input
                required
                value={sceneForm.title}
                onChange={(event) => setSceneForm((current) => ({ ...current, title: event.target.value }))}
                placeholder="Ej. El mercado bajo la lluvia"
                className="min-h-11 rounded bg-surface-1 px-sm text-body-sm text-text-primary"
              />
            </label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary md:col-span-2">
              Descripción para jugadores
              <textarea
                rows={2}
                value={sceneForm.description}
                onChange={(event) => setSceneForm((current) => ({ ...current, description: event.target.value }))}
                placeholder="Texto que verá la party al proyectar esta escena"
                className="min-h-20 resize-y rounded bg-surface-1 px-sm py-xs text-body-sm text-text-primary"
              />
            </label>
            {[
              ['npcs', 'PNJ y facciones'],
              ['clues', 'Pistas'],
              ['encounter', 'Encuentro'],
              ['notes', 'Notas privadas'],
            ].map(([key, label]) => (
              <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                {label}
                <textarea
                  rows={2}
                  value={sceneForm[key]}
                  onChange={(event) => setSceneForm((current) => ({ ...current, [key]: event.target.value }))}
                  className="min-h-16 resize-y rounded bg-surface-1 px-sm py-xs text-body-sm text-text-primary"
                />
              </label>
            ))}
            <button type="submit" className="min-h-11 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold md:col-span-2">
              Añadir escena
            </button>
          </form>

          <ol className="flex flex-col gap-xs">
            {data.scenes.map((scene, index) => {
              const published = publicSceneId === scene.id || (!publicSceneId && publicSceneTitle === scene.title);
              return (
                <li key={scene.id} className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <div className="flex flex-wrap items-center gap-xs">
                    <span className="w-7 text-center text-label-sm text-text-muted">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-body-sm font-semibold text-text-primary">{scene.title}</p>
                      <p className="text-label-sm text-text-secondary">{scene.status}{published ? ' · En proyector' : ''}</p>
                    </div>
                    <select
                      aria-label={`Estado de ${scene.title}`}
                      value={scene.status}
                      onChange={(event) => update({
                        scenes: data.scenes.map((item) => ({
                          ...item,
                          status: item.id === scene.id
                            ? event.target.value
                            : event.target.value === 'Actual' && item.status === 'Actual'
                              ? 'Preparada'
                              : item.status,
                        })),
                      })}
                      className="min-h-11 rounded bg-surface-1 px-xs text-label-sm text-text-primary"
                    >
                      <option>Preparada</option>
                      <option>Actual</option>
                      <option>Cerrada</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => moveScene(scene.id, -1)}
                      disabled={index === 0}
                      aria-label={`Mover ${scene.title} arriba`}
                      className="min-h-11 min-w-11 rounded bg-surface-1 text-text-secondary disabled:opacity-40"
                    >
                      <Icon name="arrow_upward" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveScene(scene.id, 1)}
                      disabled={index === data.scenes.length - 1}
                      aria-label={`Mover ${scene.title} abajo`}
                      className="min-h-11 min-w-11 rounded bg-surface-1 text-text-secondary disabled:opacity-40"
                    >
                      <Icon name="arrow_downward" size={16} />
                    </button>
                  </div>
                  <details className="group mt-xs rounded bg-surface-1 px-sm">
                    <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-label-sm text-text-secondary">
                      <span>Detalles privados y publicación</span>
                      <Icon name="expand_more" size={16} className="transition-transform group-open:rotate-180" />
                    </summary>
                    <div className="flex flex-col gap-xs pb-sm">
                      {scene.description && <p className="text-body-sm text-text-secondary">{scene.description}</p>}
                      {[
                        ['PNJ', scene.npcs],
                        ['Pistas privadas', scene.clues],
                        ['Encuentro', scene.encounter],
                        ['Notas', scene.notes],
                      ].filter(([, value]) => value).map(([label, value]) => (
                        <p key={label} className="text-label-sm text-text-secondary">
                          <strong className="text-text-primary">{label}:</strong> {value}
                        </p>
                      ))}
                      <div className="mt-xs flex flex-wrap gap-xs">
                        <button
                          type="button"
                          onClick={() => setRehearsalScenario({ type: 'scene', ...scene })}
                          className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-text-primary"
                        >
                          Ensayar escena
                        </button>
                        {published ? (
                          <button
                            type="button"
                            onClick={() => onClearPublishedScene?.(scene)}
                            className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-text-secondary"
                          >
                            Retirar del proyector
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPublishScene?.(scene)}
                            className="min-h-11 rounded bg-semantic-magic/15 px-sm text-label-sm font-semibold text-semantic-magic"
                          >
                            Mostrar a jugadores
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => update({ scenes: data.scenes.filter((item) => item.id !== scene.id) })}
                          className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-semantic-danger"
                        >
                          Eliminar escena
                        </button>
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
            {data.scenes.length === 0 && (
              <li className="rounded bg-surface-2 p-md text-body-sm text-text-secondary">
                Aún no hay escenas. Añade el orden de la sesión cuando quieras; no se publica nada sin tu acción.
              </li>
            )}
          </ol>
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
        <div className="flex flex-col gap-md">
          <p className="text-body-sm text-text-secondary">
            Guarda el esquema de una sesión y duplica la plantilla para reutilizar PNJ, pistas y escenas. Cada copia empieza con la lista pendiente.
          </p>
          <form onSubmit={addPreparation} className="grid grid-cols-1 gap-xs sm:grid-cols-2">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary sm:col-span-2">
              Nombre de la preparación
              <input
                required
                value={prepForm.name}
                onChange={(event) => setPrepForm((current) => ({ ...current, name: event.target.value }))}
                placeholder="Ej. Llegada a la ciudad"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            {[
              ['scene', 'Escena inicial'],
              ['monsters', 'Encuentros y enemigos'],
              ['npcs', 'PNJ y facciones'],
              ['clues', 'Pistas y revelaciones'],
            ].map(([key, label]) => (
              <label key={key} className="flex flex-col gap-xs text-label-sm text-text-secondary">
                {label}
                <textarea
                  rows={2}
                  value={prepForm[key]}
                  onChange={(event) => setPrepForm((current) => ({ ...current, [key]: event.target.value }))}
                  className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
                />
              </label>
            ))}
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary sm:col-span-2">
              Notas privadas del DM
              <textarea
                rows={2}
                value={prepForm.notes}
                onChange={(event) => setPrepForm((current) => ({ ...current, notes: event.target.value }))}
                className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
              />
            </label>
            <button type="submit" className="min-h-11 rounded bg-accent-gold text-label-sm font-semibold text-on-accent-gold sm:col-span-2">
              Guardar preparación reutilizable
            </button>
          </form>
          <div className="flex flex-col gap-sm">
            {data.preparation.map((item) => {
              const completedCount = item.checklist.filter((step) => step.completed).length;
              return (
                <article key={item.id} className="rounded-lg border-subtle bg-surface-2 p-sm">
                  <div className="flex flex-col gap-xs sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <h3 className="text-body-md font-semibold text-accent-gold">{item.name}</h3>
                      <p className="text-label-sm text-text-muted">
                        Lista de preparación · {completedCount}/{item.checklist.length} completados
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-xs">
                      <button
                        type="button"
                        onClick={() => duplicatePreparation(item)}
                        className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-text-primary"
                      >
                        Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => update({ preparation: data.preparation.filter((entry) => entry.id !== item.id) })}
                        aria-label={`Eliminar preparación ${item.name}`}
                        className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-semantic-danger"
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>
                  <div className="mt-sm grid grid-cols-1 gap-xs sm:grid-cols-2">
                    {[
                      ['Escena', item.scene],
                      ['Encuentros', item.monsters],
                      ['PNJ y facciones', item.npcs],
                      ['Pistas', item.clues],
                      ['Notas privadas', item.notes],
                    ].filter(([, value]) => value).map(([label, value]) => (
                      <div key={label} className="rounded bg-surface-1 p-sm">
                        <p className="text-label-sm font-semibold text-text-secondary">{label}</p>
                        <p className="mt-xs whitespace-pre-wrap text-body-sm text-text-primary">{value}</p>
                      </div>
                    ))}
                  </div>
                  <ul className="mt-sm flex flex-col gap-xs">
                    {item.checklist.map((step) => (
                      <li key={step.id}>
                        <label className="flex min-h-11 items-center gap-sm rounded bg-surface-1 px-sm text-body-sm text-text-primary">
                          <input
                            type="checkbox"
                            checked={step.completed}
                            onChange={(event) => togglePreparationItem(item.id, step.id, event.target.checked)}
                          />
                          {step.label}
                        </label>
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
            {data.preparation.length === 0 && (
              <p className="text-body-sm text-text-muted">Aún no hay preparaciones guardadas.</p>
            )}
          </div>
        </div>
      )}

      {tab === 'timer' && (
        <div className="flex flex-col gap-md">
          <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
            Para qué usarás el temporizador
            <select
              value={timerPurpose}
              onChange={(event) => setTimerPurpose(event.target.value)}
              className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
            >
              <option>Turno</option>
              <option>Descanso</option>
              <option>Escena</option>
              <option>Personalizado</option>
            </select>
          </label>
          <div className="grid grid-cols-2 gap-xs sm:grid-cols-4">
            {[60, 300, 600, 1800].map((seconds) => (
              <button
                key={seconds}
                type="button"
                onClick={() => setSceneTimer(seconds)}
                className="min-h-11 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold"
              >
                {seconds < 60 ? `${seconds}s` : `${seconds / 60} min`}
              </button>
            ))}
          </div>
          <form onSubmit={setCustomSceneTimer} className="flex flex-col gap-xs sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-xs text-label-sm text-text-secondary">
              Duración personalizada · minutos
              <input
                type="number"
                min="1"
                max="180"
                step="1"
                value={customTimerMinutes}
                onChange={(event) => setCustomTimerMinutes(event.target.value)}
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            <button type="submit" className="min-h-11 rounded bg-surface-2 px-md text-label-sm font-semibold text-accent-gold">
              Ajustar
            </button>
          </form>
          <div className="rounded-lg bg-surface-2 p-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <span className="text-label-sm font-semibold text-text-secondary">{timerPurpose}</span>
              <strong
                role="timer"
                aria-live="off"
                className={`font-stat text-stat-xl tabular-data ${sceneSeconds <= 10 ? 'text-semantic-danger' : 'text-text-primary'}`}
              >
                {String(Math.floor(sceneSeconds / 60)).padStart(2, '0')}:{String(sceneSeconds % 60).padStart(2, '0')}
              </strong>
            </div>
            <div className="mt-xs h-2 overflow-hidden rounded-full bg-surface-1">
              <div
                className={`h-full rounded-full transition-[width] ${sceneSeconds <= 10 ? 'bg-semantic-danger' : 'bg-accent-gold'}`}
                style={{ width: `${sceneTotalSeconds ? (sceneSeconds / sceneTotalSeconds) * 100 : 0}%` }}
              />
            </div>
            <div className="mt-sm grid grid-cols-2 gap-xs">
              <button
                type="button"
                onClick={() => setSceneRunning((running) => !running)}
                disabled={sceneSeconds <= 0}
                className="min-h-11 rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold disabled:opacity-50"
              >
                {sceneRunning ? 'Pausar' : 'Iniciar'}
              </button>
              <button
                type="button"
                onClick={() => setSceneTimer(sceneTotalSeconds)}
                className="min-h-11 rounded bg-surface-1 text-label-sm text-text-primary"
              >
                Reiniciar
              </button>
            </div>
          </div>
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

      {tab === 'relaciones' && (
        <div className="flex flex-col gap-md">
          <div>
            <h3 className="text-label-lg font-semibold text-text-primary">Red de PNJ y facciones</h3>
            <p className="mt-xs text-body-sm text-text-secondary">
              Registra alianzas, rivalidades, deudas o sospechas. Este tablero es privado del DM.
            </p>
          </div>
          <form onSubmit={addRelationship} className="grid grid-cols-1 gap-xs sm:grid-cols-2">
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Quién
              <input
                list={`dm-relationship-entities-${campaignId}`}
                value={relationshipForm.from}
                onChange={(event) => setRelationshipForm((current) => ({ ...current, from: event.target.value }))}
                placeholder="PNJ o facción"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Con quién
              <input
                list={`dm-relationship-entities-${campaignId}`}
                value={relationshipForm.to}
                onChange={(event) => setRelationshipForm((current) => ({ ...current, to: event.target.value }))}
                placeholder="PNJ o facción"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            <datalist id={`dm-relationship-entities-${campaignId}`}>
              {npcs.map((npc) => <option key={npc.id} value={npc.name} />)}
              {data.relationships.flatMap((relationship) => [relationship.from, relationship.to])
                .filter(Boolean)
                .filter((name, index, list) => list.indexOf(name) === index)
                .map((name) => <option key={name} value={name} />)}
            </datalist>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Tipo de relación
              <select
                value={relationshipForm.type}
                onChange={(event) => setRelationshipForm((current) => ({ ...current, type: event.target.value }))}
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              >
                {['Alianza', 'Rivalidad', 'Deuda', 'Sospecha', 'Lealtad', 'Conflicto'].map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Detalle opcional
              <input
                value={relationshipForm.detail}
                onChange={(event) => setRelationshipForm((current) => ({ ...current, detail: event.target.value }))}
                placeholder="Qué los une o enfrenta"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            <button type="submit" className="min-h-11 rounded bg-accent-gold text-label-sm font-semibold text-on-accent-gold sm:col-span-2">
              Añadir relación
            </button>
          </form>
          <ul className="grid grid-cols-1 gap-xs sm:grid-cols-2">
            {data.relationships.map((relationship) => (
              <li key={relationship.id} className="rounded bg-surface-2 p-sm">
                <div className="flex items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="break-words text-body-sm font-semibold text-text-primary">
                      {relationship.from} <span className="text-accent-gold">↔</span> {relationship.to}
                    </p>
                    <p className="mt-xs text-label-sm text-semantic-magic">{relationship.type}</p>
                    {relationship.detail && <p className="mt-xs text-body-sm text-text-secondary">{relationship.detail}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ relationships: data.relationships.filter((item) => item.id !== relationship.id) })}
                    aria-label={`Eliminar relación ${relationship.from} con ${relationship.to}`}
                    className="min-h-11 min-w-11 shrink-0 rounded text-semantic-danger"
                  >
                    ×
                  </button>
                </div>
              </li>
            ))}
            {data.relationships.length === 0 && (
              <li className="text-body-sm text-text-muted">Aún no hay vínculos registrados.</li>
            )}
          </ul>
        </div>
      )}

      {tab === 'encuentros' && (
          <div className="flex flex-col gap-md">
            <div>
              <h3 className="text-label-lg font-semibold text-text-primary">Constructor de encuentros</h3>
              <p className="mt-xs text-body-sm text-text-secondary">
                La estimación usa los personajes presentes y los PX de las criaturas. Es una guía, no sustituye el ajuste del DM.
              </p>
            </div>
            <form onSubmit={addMonsterToEncounter} className="grid grid-cols-1 gap-xs sm:grid-cols-[1fr_8rem_auto]">
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Criatura
                <select
                  value={monsterForm.name}
                  onChange={(event) => setMonsterForm((current) => ({ ...current, name: event.target.value }))}
                  className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                >
                  {SRD_MONSTERS.map((monster) => (
                    <option key={monster.name} value={monster.name}>
                      {monster.name} · {monster.xp} PX
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Cantidad
                <input
                  type="number"
                  min="1"
                  max="20"
                  step="1"
                  value={monsterForm.quantity}
                  onChange={(event) => setMonsterForm((current) => ({ ...current, quantity: event.target.value }))}
                  className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                />
              </label>
              <button type="submit" className="min-h-11 self-end rounded bg-surface-2 px-md text-label-sm font-semibold text-accent-gold">
                Añadir criaturas
              </button>
              <div className="flex items-center gap-sm rounded bg-surface-2 px-sm py-xs sm:col-span-3">
                <MonsterPortrait name={monsterForm.name} size="sm" />
                <span className="text-body-sm font-semibold text-text-primary">{monsterForm.name}</span>
                <span className="ml-auto text-label-sm text-text-secondary">
                  {SRD_MONSTERS.find((monster) => monster.name === monsterForm.name)?.xp ?? 0} PX
                </span>
              </div>
            </form>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              Nombre del encuentro
              <input
                value={encounterDraft.name}
                onChange={(event) => setEncounterDraft((current) => ({ ...current, name: event.target.value }))}
                placeholder="Ej. Emboscada en el camino"
                className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
              />
            </label>
            <div className="flex flex-col gap-xs">
              {encounterDraft.monsters.map((monster) => (
                <div key={monster.id} className="flex min-h-11 items-center justify-between gap-sm rounded bg-surface-2 px-sm">
                  <span className="flex min-w-0 items-center gap-sm text-body-sm text-text-primary">
                    <MonsterPortrait name={monster.name} size="sm" />
                    <span className="truncate">{monster.name} · {monster.xp} PX</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEncounterDraft((current) => ({
                      ...current,
                      monsters: current.monsters.filter((item) => item.id !== monster.id),
                    }))}
                    aria-label={`Quitar ${monster.name}`}
                    className="min-h-11 min-w-11 rounded text-semantic-danger"
                  >
                    ×
                  </button>
                </div>
              ))}
              {encounterDraft.monsters.length === 0 && (
                <p className="text-label-sm text-text-muted">Añade criaturas para ver la estimación.</p>
              )}
            </div>
            <section aria-live="polite" className="rounded-lg border-subtle bg-surface-2 p-md">
              <p className="text-label-sm text-text-secondary">
                Grupo: {characters.length} {characters.length === 1 ? 'personaje' : 'personajes'} · {encounterDraft.monsters.length} criaturas · {encounterEvaluation.rawXp.toLocaleString('es-ES')} PX base
              </p>
              <p className={`mt-xs text-title-md font-semibold ${encounterDifficultyStyle[encounterEvaluation.difficulty] || 'text-text-primary'}`}>
                Dificultad estimada: {encounterEvaluation.difficulty}
              </p>
              <p className="mt-xs text-label-sm text-text-secondary">
                PX ajustados por cantidad: {encounterEvaluation.adjustedXp.toLocaleString('es-ES')}
              </p>
            </section>
            <div className="grid grid-cols-1 gap-xs sm:grid-cols-3">
              <button
                type="button"
                onClick={() => {
                  if (!encounterDraft.monsters.length) {
                    toast('Añade criaturas antes de ensayar el encuentro.', 'danger');
                    return;
                  }
                  setRehearsalScenario({
                    type: 'encounter',
                    title: encounterDraft.name.trim() || 'Ensayo de encuentro',
                    monsters: encounterDraft.monsters,
                  });
                }}
                disabled={!encounterDraft.monsters.length}
                className="min-h-11 rounded bg-semantic-magic/15 text-label-sm font-semibold text-semantic-magic disabled:opacity-40"
              >
                Ensayar sin guardar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (saveEncounterPlan()) onOpenCombat?.();
                }}
                className="min-h-11 rounded bg-accent-gold text-label-sm font-semibold text-on-accent-gold"
              >
                Guardar en biblioteca y abrir combate
              </button>
              <button
                type="button"
                onClick={() => setEncounterDraft({ name: '', monsters: [] })}
                className="min-h-11 rounded bg-surface-2 text-label-sm text-text-secondary"
              >
                Vaciar borrador
              </button>
            </div>
            <a
              href="/assets/monsters/ATTRIBUTION.txt"
              target="_blank"
              rel="noreferrer"
              className="min-h-11 self-start py-xs text-label-sm text-text-secondary underline decoration-accent-gold/50 underline-offset-4 hover:text-accent-gold"
            >
              Créditos de las ilustraciones
            </a>
          </div>
      )}

      {tab === 'segunda' && (
        <div className="flex flex-col gap-sm">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-sm">
            <div><strong className="block text-accent-gold">Ventana para jugadores</strong><p className="text-body-sm text-text-secondary">La vista de jugadores oculta los controles y datos privados del DM.</p></div>
            <div className="flex flex-wrap gap-xs">
              <button type="button" onClick={openPlayerWindow} className="min-h-11 rounded bg-semantic-magic/15 px-md text-label-sm font-semibold text-semantic-magic">Abrir combate</button>
              <button type="button" onClick={onOpenProjector} className="min-h-11 rounded bg-surface-2 px-md text-label-sm font-semibold text-text-primary">Proyectar escena</button>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-xs">
            {[
              ['showInitiative', 'Mostrar iniciativa'],
              ['showHealth', 'Mostrar vida de enemigos'],
              ['showConditions', 'Mostrar condiciones'],
              ['showHeroEffects', 'Compartir efectos de héroes'],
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
      {rehearsalScenario && (
        <DmRehearsalModal
          scenario={rehearsalScenario}
          characters={characters}
          onClose={() => setRehearsalScenario(null)}
        />
      )}
      {mapViewerOpen && createPortal(
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-sm sm:p-lg"
          onClick={() => setMapViewerOpen(false)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="campaign-map-viewer-title"
            className="flex max-h-full w-full max-w-[90rem] flex-col overflow-hidden rounded-xl border border-accent-gold/40 bg-surface-1 shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex flex-wrap items-center justify-between gap-sm border-b border-outline/30 p-sm sm:px-md">
              <h2 id="campaign-map-viewer-title" className="epic-heading text-title-md text-text-primary">
                Mapa de campaña
              </h2>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={() => setMapZoom((zoom) => Math.max(1, Math.round((zoom - 0.25) * 100) / 100))}
                  disabled={mapZoom <= 1}
                  aria-label="Alejar mapa"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 text-text-primary disabled:opacity-40"
                >
                  <Icon name="remove" size={18} />
                </button>
                <span className="min-w-12 text-center text-label-sm text-text-secondary" aria-live="polite">
                  {Math.round(mapZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setMapZoom((zoom) => Math.min(3, Math.round((zoom + 0.25) * 100) / 100))}
                  disabled={mapZoom >= 3}
                  aria-label="Ampliar mapa"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 text-text-primary disabled:opacity-40"
                >
                  <Icon name="add" size={18} />
                </button>
                <button
                  type="button"
                  onClick={() => setMapZoom(1)}
                  disabled={mapZoom === 1}
                  className="min-h-11 rounded bg-surface-2 px-sm text-label-sm text-text-primary disabled:opacity-40"
                >
                  Restablecer
                </button>
                <button
                  type="button"
                  ref={mapCloseButtonRef}
                  onClick={() => setMapViewerOpen(false)}
                  aria-label="Cerrar mapa ampliado"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 text-text-primary"
                >
                  <Icon name="close" size={18} />
                </button>
              </div>
            </header>
            <div
              className="max-h-[calc(100vh-10rem)] overflow-auto p-sm sm:max-h-[calc(100vh-11rem)] sm:p-md"
              tabIndex={0}
              aria-label="Área desplazable del mapa"
            >
              <div className="relative mx-auto" style={{ width: `${mapZoom * 100}%`, minWidth: '100%' }}>
                <img src={data.mapUrl} alt="Mapa de campaña ampliado" className="block h-auto w-full" />
                {data.mapMarkers.map((marker) => (
                  <button
                    key={marker.id}
                    type="button"
                    onClick={() => update({ mapMarkers: data.mapMarkers.filter((item) => item.id !== marker.id) })}
                    aria-label={`Quitar marcador ${marker.name}`}
                    title="Quitar marcador"
                    className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-semantic-danger px-xs py-0.5 text-label-sm font-bold text-white shadow-lg"
                    style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
                  >
                    {marker.name}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>,
        document.body,
      )}
    </section>
  );
}
