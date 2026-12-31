import { STARTING_ITEM_PARTS } from '../data/startingItems';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useReturn } from '../utils/navigation';
import { v4 as uuidv4 } from 'uuid';
import Icon from '../components/Icon';
import CharacterBackstory from '../components/CharacterBackstory';
import CharacterSex from '../components/CharacterSex';
import AppSelect from '../components/AppSelect';
import SubclassOptions from '../components/sheet/SubclassOptions';
import { draconicHp } from '../utils/progression';
import { classAdvances } from '../data/classAdvances';
import ConfirmDialog from '../components/ConfirmDialog';
import ArmorShield from '../components/ArmorShield';
import BeginnerTip from '../components/BeginnerTip';
import {
  auditBuilderState,
  computeOriginBonuses,
  resolveCompatibleBackgroundSelection,
} from '../utils/builderGuidance';
import {
  ORIGIN_FEATS,
  buildSpeciesOutcome,
  defaultSpeciesSelection,
  getSpeciesRule,
  sanitizeSpeciesSelection,
  speciesSelectionIssues,
} from '../utils/speciesChoices';
import { useGame } from '../context/GameContext';
import {
  ALIGNMENTS,
  ATTRS,
  BACKGROUNDS,
  CLASSES,
  LINEAGES,
  POINT_BUDGET,
  POINT_COST,
  SKILLS,
  SUBCLASSES,
} from '../data/dndData';
import {
  mod,
  signed,
  xpForLevel,
  buildClassSlots,
  computeArmorAc,
  isThirdCasterSubclass,
} from '../utils/character';
import { readImageFile } from '../utils/imageFile';
import {
  DEFAULT_PORTRAIT_FOCUS,
  normalizePortraitFocus,
  portraitFocusStyle,
} from '../utils/portraitFocus';

const INITIAL_BASES = { fue: 15, des: 12, con: 14, int: 8, sab: 10, car: 13 };
const originSelectionFor = (background) => ({ mode: 'twoOne', keys: background.abilityOptions.slice(0, 2) });
const RECOMMENDED_ATTRS = {
  Guerrero: ['fue', 'con'],
  Paladín: ['fue', 'car'],
  Bárbaro: ['fue', 'con'],
  Pícaro: ['des', 'car'],
  Explorador: ['des', 'sab'],
  Monje: ['des', 'sab'],
  Mago: ['int', 'con'],
  Clérigo: ['sab', 'con'],
  Druida: ['sab', 'con'],
  Bardo: ['car', 'des'],
  Brujo: ['car', 'con'],
  Hechicero: ['car', 'con'],
};
const RANDOM_NAMES = [
  'Theron Valerius',
  'Seraiah Nocturna',
  'Bramwell Puñoferro',
  'Elowen Hojabrisa',
  'Kaelith Ceniza',
  'Dorian Escudoplata',
  'Vespera Sombraluna',
  'Garrick Piedrarroja',
  'Nyxia Llamafuego',
  'Aldric Corazónfirme',
];

function ArtBand({ src, alt, title, selected, badge }) {
  return (
    <div className="relative h-32 w-full overflow-hidden rounded-t-[7px] bg-surface-hover sm:h-44 lg:h-48">
      {src && (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="h-full w-full object-cover object-[center_35%] transition-transform duration-500 group-hover:scale-[1.04]"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-surface-2/85 via-surface-2/15 to-transparent" />
      {badge}
      <span
        className={`absolute bottom-xs left-md epic-heading text-title-md drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)] ${
          selected ? 'text-accent-gold' : 'text-text-primary'
        }`}
      >
        {title}
      </span>
    </div>
  );
}

const GOLD = {
  label: 'Oro Inicial',
  name: '150 PO',
  note: 'Fondo de campaña inicial.',
  weight: 0,
};

const EQUIPMENT = {
  Bárbaro: [
    { label: 'Defensa', name: 'Ropa de Explorador (sin armadura)', note: 'CA Resultante: 14 (10 + DES + CON)', weight: 0.9, ornate: true },
    { label: 'Armas y foco', name: 'Hacha Grande + Jabalinas (x4)', note: 'Impacto: +5 · Daño: 1d12+3', weight: 6.8, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Bardo: [
    { label: 'Armadura', name: 'Armadura de Cuero', note: 'CA Resultante: 13', weight: 5.9, ornate: true },
    { label: 'Armas y foco', name: 'Estoque + Daga', note: 'Impacto: +5 · Daño: 1d8+3', weight: 2.3, ornate: true },
    { label: 'Paquete de Equipo', name: 'Kit de Artista', note: 'Laúd, disfraz, velas, perfume.', weight: 5.4 },
    { label: 'Foco', name: 'Componentes y foco arcano', note: 'Necesario para conjuros de bardo.', weight: 0.5 },
    GOLD,
  ],
  Brujo: [
    { label: 'Armadura', name: 'Armadura de Cuero', note: 'CA Resultante: 13', weight: 5.9, ornate: true },
    { label: 'Armas y foco', name: 'Dagas (x2) + Foco Arcano', note: 'Impacto: +5 · Daño: 1d4+3', weight: 1.4, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Erudito', note: 'Libro, tinta, pluma, pergamino.', weight: 3.6 },
    GOLD,
  ],
  Clérigo: [
    { label: 'Defensa', name: 'Cota de Escamas + Escudo', note: 'CA Resultante: 16 (14 + 2 escudo)', weight: 21.3, ornate: true },
    { label: 'Armas y foco', name: 'Maza + Símbolo Sagrado', note: 'Impacto: +4 · Daño: 1d6+2', weight: 2.7, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Sacerdote', note: 'Vestiduras, incienso, raciones.', weight: 9.1 },
    GOLD,
  ],
  Druida: [
    { label: 'Defensa', name: 'Cuero + Escudo de Madera', note: 'CA Resultante: 14 (12 + 2 escudo)', weight: 8.2, ornate: true },
    { label: 'Armas y foco', name: 'Bastón + Hoz', note: 'Impacto: +4 · Daño: 1d6+2', weight: 2.3, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Explorador: [
    { label: 'Defensa', name: 'Cota de Escamas + Escudo', note: 'CA Resultante: 16 (14 + 2 escudo)', weight: 21.8, ornate: true },
    { label: 'Armas y foco', name: 'Arco Largo + Flechas (x20)', note: 'Impacto: +5 · Daño: 1d8+3', weight: 1.4, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Guerrero: [
    { label: 'Defensa', name: 'Cota de Malla + Escudo', note: 'CA Resultante: 18 (16 + 2 escudo)', weight: 29.5, ornate: true },
    { label: 'Armas y foco', name: 'Espada Larga + Jabalinas (x5)', note: 'Impacto: +5 · Daño: 1d8+3', weight: 5.9, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Hechicero: [
    { label: 'Armadura', name: 'Ropa Arcana', note: 'CA Resultante: 12 (10 + DES)', weight: 1.4, ornate: true },
    { label: 'Armas y foco', name: 'Dagas (x2) + Foco Arcano', note: 'Impacto: +4 · Daño: 1d4+2', weight: 1.4, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Dungeonero', note: 'Palanqueta, púas, cuerda, antorchas.', weight: 5.4 },
    GOLD,
  ],
  Mago: [
    { label: 'Armadura', name: 'Ropa de Erudito', note: 'CA Resultante: 12 (10 + DES)', weight: 1.4, ornate: true },
    { label: 'Armas y foco', name: 'Bastón + Daga', note: 'Impacto: +4 · Daño: 1d6+2', weight: 2.3, ornate: true },
    { label: 'Grimorio', name: 'Grimorio + componentes', note: 'Tus conjuros escritos y foco arcano.', weight: 1.8 },
    { label: 'Paquete de Equipo', name: 'Paquete de Erudito', note: 'Libro, tinta, pluma, pergamino.', weight: 3.6 },
    GOLD,
  ],
  Monje: [
    { label: 'Defensa', name: 'Vestiduras de Monje', note: 'CA Resultante: 15 (10 + DES + SAB)', weight: 1.4, ornate: true },
    { label: 'Armas y foco', name: 'Bastón + Dardos (x10)', note: 'Impacto: +4 · Daño: 1d6+2', weight: 2.3, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Paladín: [
    { label: 'Defensa', name: 'Cota de Malla + Escudo de Templario', note: 'CA Resultante: 18 (16 + 2 escudo)', weight: 27.7, ornate: true },
    { label: 'Armas y foco', name: 'Espada Larga + Jabalinas (x5)', note: 'Impacto: +5 · Daño: 1d8+2', weight: 5.9, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
  Pícaro: [
    { label: 'Armadura', name: 'Armadura de Cuero', note: 'CA Resultante: 14', weight: 5.9, ornate: true },
    { label: 'Armas y foco', name: 'Dagas (x2) + Ballesta Ligera', note: 'Impacto: +5 · Daño: 1d4+3', weight: 3.2, ornate: true },
    { label: 'Herramientas', name: 'Herramientas de Ladrón + Disfraz', note: 'Ganzúas, espejo, cuerdas.', weight: 1.8 },
    { label: 'Paquete de Equipo', name: 'Paquete de Granuja', note: 'Mochila, cuerda, campana, yeso.', weight: 4.5 },
    GOLD,
  ],
  default: [
    { label: 'Armadura', name: 'Armadura de Cuero', note: 'CA Resultante: 13', weight: 5.9, ornate: true },
    { label: 'Armas y foco', name: 'Dagas (x2)', note: 'Impacto: +4 · Daño: 1d4+2', weight: 0.9, ornate: true },
    { label: 'Paquete de Equipo', name: 'Paquete de Explorador', note: 'Mochila, saco de dormir, antorchas, raciones.', weight: 26.8 },
    GOLD,
  ],
};

// Cada objeto se muestra y se guarda por separado.
const startingEquipment = (className) => (EQUIPMENT[className] || EQUIPMENT.default).flatMap((entry) => {
  const parts = STARTING_ITEM_PARTS[entry.name];
  return parts ? parts.map((item) => ({ ...item, label: entry.label, ornate: entry.ornate })) : [entry];
});

const buildSlots = (classDef, lvl, subclass) =>
  isThirdCasterSubclass(classDef.name, subclass)
    ? buildClassSlots('third', lvl)
    : classDef.magic
      ? buildClassSlots(classDef.caster || 'full', lvl)
      : { slots: {} };

const STEPS = ['Especie', 'Trasfondo', 'Clase', 'Atributos', 'Personaje'];
const STEP_TIPS = [
  'Elige el linaje que te resulte interesante. Sus rasgos y velocidad se aplican automáticamente a la ficha.',
  'El trasfondo cuenta de dónde viene tu héroe y añade competencias. Puedes priorizar la historia sobre la optimización.',
  'La clase define lo que haces mejor durante la aventura. Si tienes dudas, revisa la descripción antes de elegir.',
  'Reparte los 27 puntos entre atributos. Prioriza los que aparecen destacados para tu clase; puedes reajustarlos antes de continuar.',
  'Revisa el resumen y el nombre. Al guardar, tu ficha queda lista para jugar y puedes cambiar detalles después.',
];
const LINEAGE_GLOWS = {
  Humano: 'rgba(86, 145, 172, 0.18)',
  Elfo: 'rgba(92, 163, 119, 0.2)',
  Enano: 'rgba(168, 104, 60, 0.2)',
  Mediano: 'rgba(177, 154, 77, 0.18)',
  Dragonborn: 'rgba(180, 79, 58, 0.2)',
  Gnomo: 'rgba(79, 135, 157, 0.2)',
  Goliat: 'rgba(144, 126, 102, 0.2)',
  Orco: 'rgba(104, 137, 65, 0.2)',
  Tiefling: 'rgba(166, 74, 84, 0.2)',
  Aasimar: 'rgba(196, 164, 92, 0.2)',
};

const playStyles = {
  Proteger: ['Paladín', 'Guerrero'], Magia: ['Mago', 'Hechicero', 'Brujo'],
  Sigilo: ['Pícaro', 'Explorador'], Curación: ['Clérigo', 'Druida'],
  Persuasión: ['Bardo'], 'Cuerpo a cuerpo': ['Bárbaro', 'Monje'],
};

export default function BuilderPage() {
  const { activeCampaign, combatUserId } = useGame();
  const draftKey = 'dd5e-forge-v1-' + (activeCampaign?.isRemote ? combatUserId + ':' : '') + (activeCampaign?.id || 'baldur');
  const [version, reset] = useState(0);
  return <Forge key={draftKey + ':' + version} draftKey={draftKey} onReset={() => reset(v => v + 1)}/>;
}

function Forge({ draftKey, onReset }) {
  const [draft] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey));
      if (saved?.step >= 1 && saved.step <= 5 && saved.bases && saved.originSelection?.keys &&
          Array.isArray(saved.pickedSkills) && CLASSES.some(c => c.name === saved.cls) &&
          LINEAGES.some(c => c.name === saved.lineage) && BACKGROUNDS.some(c => c.name === saved.background)) return saved;
    } catch { /* No hay un borrador compatible. */ }
    return {};
  });
  const [style, setStyle] = useState(draft.style || '');
  const failed = useRef(false);
  const navigate = useNavigate();
  const goBack = useReturn();
  const { addCharacter, toast, beginnerMode } = useGame();

  const [step, setStep] = useState(() => draft.step ?? 1);
  const [name, setName] = useState(() => draft.name ?? 'Nuevo Héroe');
  const [backstory, setBackstory] = useState(() => typeof draft.backstory === 'string' ? draft.backstory : '');
  const [sex, setSex] = useState(() => typeof draft.sex === 'string' ? draft.sex : '');
  const [lineage, setLineage] = useState(() => LINEAGES.find(c => c.name === draft.lineage) ?? LINEAGES[0]);
  const [speciesSelection, setSpeciesSelection] = useState(() => {
    const initialLineage = LINEAGES.find(c => c.name === draft.lineage) ?? LINEAGES[0];
    return draft.speciesSelection
      ? sanitizeSpeciesSelection(draft.speciesSelection, initialLineage.name)
      : defaultSpeciesSelection(initialLineage.name);
  });
  const [background, setBackground] = useState(() => BACKGROUNDS.find(c => c.name === draft.background) ?? BACKGROUNDS[0]);
  const [originSelection, setOriginSelection] = useState(() => draft.originSelection ?? originSelectionFor(BACKGROUNDS[0]));
  const [alignment, setAlignment] = useState(() => draft.alignment ?? ALIGNMENTS[0]);
  const [cls, setCls] = useState(() => CLASSES.find(c => c.name === draft.cls) ?? CLASSES[0]);
  const [subclass, setSubclass] = useState(() => draft.subclass ?? '');
  const [level, setLevel] = useState(() => draft.level ?? 1);
  const [pickedSkills, setPickedSkills] = useState(() => draft.pickedSkills ?? ['atletismo', 'intimidación']);
  const [bases, setBases] = useState(() => draft.bases ?? INITIAL_BASES);
  const [portrait, setPortrait] = useState(() => draft.portrait ?? null);
  const [portraitFocus, setPortraitFocus] = useState(() => draft.portraitFocus ?? DEFAULT_PORTRAIT_FOCUS);
  const [originFeedback, setOriginFeedback] = useState('');
  const [confirmDiscardDraft, setConfirmDiscardDraft] = useState(false);

  useEffect(() => {
    const data = { step, name, backstory, sex, lineage: lineage.name, speciesSelection, background: background.name, originSelection, alignment,
      cls: cls.name, subclass, level, pickedSkills, bases, portrait, portraitFocus, style };
    try { localStorage.setItem(draftKey, JSON.stringify(data)); }
    catch {
      if (!failed.current) toast('No hay espacio para guardar el borrador de la Forja.', 'danger');
      failed.current = true;
    }
  }, [draftKey, step, name, backstory, sex, lineage, speciesSelection, background, originSelection, alignment, cls, subclass, level, pickedSkills, bases, portrait, portraitFocus, style, toast]);
  const clearDraft = () => {
    try { localStorage.removeItem(draftKey); } catch { toast('No se pudo borrar el borrador.', 'danger'); }
  };

  const originBonuses = useMemo(
    () => computeOriginBonuses(originSelection, background),
    [originSelection, background],
  );

  const chooseLineage = (nextLineage) => {
    setLineage(nextLineage);
    setSpeciesSelection(defaultSpeciesSelection(nextLineage.name));
  };

  const chooseBackground = (nextBackground) => {
    setBackground(nextBackground);
    setOriginFeedback('');
    setOriginSelection((current) => resolveCompatibleBackgroundSelection(current, nextBackground));
  };

  const inspireCharacter = () => {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const nextName = pick(RANDOM_NAMES);
    const nextLineage = pick(LINEAGES);
    const nextBg = pick(BACKGROUNDS);
    const nextAlign = pick(ALIGNMENTS);
    const nextCls = pick(CLASSES);
    setName(nextName);
    chooseLineage(nextLineage);
    chooseBackground(nextBg);
    setAlignment(nextAlign);
    chooseClass(nextCls);
    toast(`Inspiración: ${nextName} (${nextLineage.name} · ${nextCls.name})`, 'gold');
  };

  const handlePortrait = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setPortrait(await readImageFile(file));
      setPortraitFocus(DEFAULT_PORTRAIT_FOCUS);
    } catch (error) {
      console.error('No se pudo cargar el retrato del personaje.', error);
      toast(error.message, 'danger');
    }
  };

  const spent = useMemo(
    () => ATTRS.reduce((sum, a) => sum + POINT_COST[bases[a.key]], 0),
    [bases],
  );
  const remaining = POINT_BUDGET - spent;

  const totals = useMemo(
    () =>
      Object.fromEntries(
        ATTRS.map((a) => [a.key, bases[a.key] + (originBonuses[a.key] || 0)]),
      ),
    [bases, originBonuses],
  );

  const speciesRule = useMemo(() => getSpeciesRule(lineage.name), [lineage.name]);
  const speciesOutcome = useMemo(
    () => buildSpeciesOutcome(lineage, speciesSelection, level),
    [lineage, speciesSelection, level],
  );
  const conMod = mod(totals.con);
  const hpInitial = cls.hpBase + conMod + ((lineage.hpPerLevel || 0) * level);
  const selectedSubclass = level >= 3 && SUBCLASSES[cls.name]?.includes(subclass) ? subclass : '';
  const subText = selectedSubclass ? ` (${selectedSubclass})` : '';
  const classLine = `${lineage.name} · ${cls.name}${subText} ${level}`;
  const scales = draconicHp(cls.name, selectedSubclass, level);
  const hpMax = hpInitial + (level - 1) * (Math.floor(cls.die / 2) + 1 + conMod) + scales + speciesOutcome.hpBonus;
  const finalAc = scales || selectedSubclass === 'Colegio de la Danza'
    ? computeArmorAc({ classLine, stats: totals }) : cls.ac + (cls.shield ? 2 : 0);
  const startingFeatures = classAdvances(cls.name, 1).map(([title]) => title).join(', ');

  const stepAttr = (key, delta) => {
    const next = bases[key] + delta;
    if (next < 8 || next > 15) return;
    const newSpent = spent - POINT_COST[bases[key]] + POINT_COST[next];
    if (newSpent > POINT_BUDGET) {
      toast('No quedan suficientes puntos (máx. 27)', 'danger');
      return;
    }
    setBases({ ...bases, [key]: next });
  };

  const skillLimit = cls.skillCount || 2;
  const builderAudit = useMemo(() => {
    const base = auditBuilderState({
      name,
      background,
      originSelection,
      cls,
      subclass,
      level,
      pickedSkills,
      remaining,
      skillLimit,
    });
    const takenSkills = [...new Set([...(background?.skills || []), ...pickedSkills])];
    const speciesIssues = speciesSelectionIssues(lineage.name, speciesSelection, takenSkills);
    const issues = [...speciesIssues, ...base.issues];
    return { ...base, issues, canSave: issues.length === 0 };
  }, [name, background, originSelection, cls, subclass, level, pickedSkills, remaining, skillLimit, lineage.name, speciesSelection]);

  const toggleSkill = (key) => {
    if (pickedSkills.includes(key)) {
      setPickedSkills(pickedSkills.filter((k) => k !== key));
      return;
    }
    if (pickedSkills.length >= skillLimit) {
      toast(`Solo puedes elegir ${skillLimit} habilidades de ${cls.name}`, 'danger');
      return;
    }
    setPickedSkills([...pickedSkills, key]);
  };

  const chooseClass = (nextCls) => {
    const limit = nextCls.skillCount || 2;
    setCls(nextCls);
    if (nextCls.name !== cls.name) setSubclass('');
    setPickedSkills((prev) => {
      const retained = [...new Set(prev)].filter((key) => nextCls.skills.includes(key)).slice(0, limit);
      const suggested = nextCls.skills.filter((key) => !retained.includes(key));
      return [...retained, ...suggested.slice(0, limit - retained.length)];
    });
  };

  const resetPoints = () => {
    setBases(Object.fromEntries(ATTRS.map((a) => [a.key, 8])));
  };

  const distributeRecommended = (role = cls) => {
    const priority = RECOMMENDED_ATTRS[role.name] || [];
    const ordered = [...priority, ...ATTRS.map((attr) => attr.key).filter((key) => !priority.includes(key))];
    const scores = [15, 14, 13, 12, 10, 8];
    setBases(Object.fromEntries(ordered.map((key, index) => [key, scores[index]])));
  };

  const go = (target) => {
    if (target >= 4 && level >= 3 && SUBCLASSES[cls.name] && !selectedSubclass) {
      setStep(3);
      toast('Elige una subclase de ' + cls.name + ' para continuar.', 'danger');
      requestAnimationFrame(() => {
        const options = document.querySelector('[data-subclass]');
        options?.scrollIntoView({ block: 'center' });
        options?.querySelector('input')?.focus({ preventScroll: true });
      });
      return;
    }
    const classIssue = builderAudit.issues.find(item => item.step === 3);
    if (target >= 4 && classIssue) {
      setStep(3);
      toast(classIssue.text, 'danger');
      return;
    }
    setStep(target);
  };

  const [saving,setSaving] = useState(false);
  const newHeroId = useRef(null);
  const finalize = async () => {
    if (saving) return;
    if (!builderAudit.canSave) {
      const issue = builderAudit.issues[0];
      toast(issue.text, 'danger');
      setStep(issue.step);
      return;
    }
    newHeroId.current ||= uuidv4();
    const id = newHeroId.current;
    const skills = {};
    pickedSkills.forEach((k) => {
      skills[k] = 1;
    });
    background.skills.forEach((k) => {
      skills[k] = Math.max(1, skills[k] || 0);
    });
    speciesOutcome.extraSkills.forEach((k) => {
      skills[k] = Math.max(1, skills[k] || 0);
    });

    const { slots, pactSlots, pactLevel } = buildSlots(cls, level, selectedSubclass);

    const equipment = startingEquipment(cls.name).filter((e) => e.weight > 0);

    setSaving(true);
    const saved = await addCharacter({
      id,
      name: name.trim() || 'Nuevo Héroe',
      race: lineage.name,
      background: background.name,
      backstory: backstory.trim(),
      sex: sex.trim(),
      classLine,
      levelHistory: selectedSubclass ? [cls.name + ' ' + level + ' · ' + selectedSubclass] : [],
      shortClass: `${lineage.name} · ${cls.name} ${level}`,
      level,
      portrait,
      portraitFocus: normalizePortraitFocus(portraitFocus),
      icon: 'shield_person',
      alignment,
      stats: totals,
      savesProf: Object.fromEntries(
        ATTRS.map((a) => [a.key, cls.saves.includes(a.key)]),
      ),
      skills,
      hp: { current: Math.max(1, hpMax), max: Math.max(1, hpMax), temp: 0 },
      ac: finalAc,
      speed: speciesOutcome.speed,
      initBonus: speciesOutcome.initBonus,
      measurementSystem: 'metric',
      inspiration: speciesOutcome.inspiration,
      hitDice: `${level}d${cls.die}`,
      exp: xpForLevel(level),
      attacks: cls.attacks.map((a) => ({ ...a })),
      slots,
      pactSlots,
      casting: isThirdCasterSubclass(cls.name, selectedSubclass) ? 'int' : cls.casting,
      pactLevel,
      coins: { pc: 0, pp: 0, pe: 0, po: 150, ppt: 0 },
      inventory: equipment.map((e) => ({ name: e.name, weight: e.weight, quantity: e.quantity ?? 1, rarity: 'comun' })),
      resources: speciesOutcome.resources,
      traits: [
        { name: `Rasgos de ${lineage.name}`, desc: lineage.traits },
        ...speciesOutcome.traits,
        { name: 'Rasgos iniciales de ' + cls.name, desc: startingFeatures || cls.desc },
      ],
      notes: '',
    });

    setSaving(false);
    if (!saved) return;
    toast(`${name.trim() || 'Nuevo Héroe'} guardado y listo para combate`, 'heal');
    clearDraft();
    navigate(`/hoja/${id}`, { replace: true });
  };

  const equipment = startingEquipment(cls.name);

  return (
    <div
      className="min-h-screen bg-canvas text-text-primary antialiased"
      style={{
        backgroundImage: `radial-gradient(ellipse at 82% 8%, ${LINEAGE_GLOWS[lineage.name] || 'rgba(229, 181, 103, 0.14)'}, transparent 42%)`,
      }}
    >
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-md py-sm sm:px-lg sm:py-md flex flex-wrap items-center justify-between gap-sm sm:gap-md">
          <button onClick={goBack} title="Volver" className="flex min-h-11 items-center gap-sm text-left">
            <Icon name="arrow_back" className="text-accent-gold" />
            <div className="w-10 h-10 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0">
              <Icon name="shield_person" size={22} />
            </div>
            <div>
              <h1 className="fantasy-title epic-heading font-display text-title-lg text-text-primary sm:text-headline-lg">
                Forja de Personaje
              </h1>
              <p className="text-body-sm text-text-secondary">
                D&D 5.ª edición · Paso {step} de 5: {STEPS[step - 1]}
              </p>
            </div>
          </button>

          <nav aria-label="Pasos de creación" className="hidden md:flex items-center gap-xs">
            {STEPS.map((label, i) => (
              <div key={label} className="flex items-center gap-xs">
                {i > 0 && (
                  <span className="text-text-secondary" aria-hidden="true">
                    ›
                  </span>
                )}
                <button
                  onClick={() => go(i + 1)}
                  disabled={i + 1 > step}
                  aria-current={step === i + 1 ? 'step' : undefined}
                  className={`px-md py-xs rounded-full text-label-sm font-semibold transition-colors ${
                    step === i + 1
                      ? 'bg-accent-gold text-on-accent-gold font-bold'
                      : i + 1 < step
                        ? 'bg-surface-2 border border-accent-gold/40 text-accent-gold'
                        : 'bg-surface-2 border-subtle text-text-secondary'
                  } disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {i + 1}. {label}
                </button>
              </div>
            ))}
          </nav>

          <div className="flex items-center gap-sm">
            {beginnerMode && (
              <BeginnerTip compact title={`Guía rápida · ${STEPS[step - 1]}`}>
                {STEP_TIPS[step - 1]}
              </BeginnerTip>
            )}
            <button
              type="button"
              onClick={inspireCharacter}
              aria-label="Generar un personaje de inspiración"
              title="Generar un personaje de inspiración"
              className="inline-flex min-h-11 items-center gap-xs px-md rounded bg-surface-2 border border-accent-gold/50 text-accent-gold hover:bg-surface-hover text-label-lg"
            >
              <Icon name="auto_awesome" size={16} />
              <span className="hidden sm:inline">Inspiración</span>
            </button>
          </div>
          <div
            className="flex basis-full gap-1 md:hidden"
            role="progressbar"
            aria-label="Progreso de creación"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={step}
            aria-valuetext={`Paso ${step} de ${STEPS.length}: ${STEPS[step - 1]}`}
          >
            {STEPS.map((label, index) => (
              <span
                key={label}
                aria-hidden="true"
                className={`h-1 flex-1 rounded-full ${index < step ? 'bg-accent-gold' : 'bg-surface-2'}`}
              />
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-lg py-lg pb-28 lg:pb-lg">
        <details className="mb-md rounded-lg border-subtle bg-surface-1 p-md">
          <summary className="flex min-h-11 cursor-pointer items-center text-accent-gold">
            {step < 4
              ? `Creación guiada · Paso ${step} de ${STEPS.length}`
              : `Creación guiada · ${cls.name} · ${hpMax} PG · CA ${finalAc}`}
          </summary>
          <p className="my-sm text-text-secondary">¿Cómo quieres jugar? Al elegir una clase se recomiendan habilidades y atributos. Puedes ajustarlos en los pasos siguientes.</p>
          <div className="flex flex-wrap gap-xs">{Object.keys(playStyles).map(label => <button key={label} aria-pressed={style === label}
            className="min-h-11 rounded bg-surface-2 px-sm py-xs aria-pressed:text-accent-gold" onClick={() => setStyle(label)}>{label}</button>)}</div>
          {CLASSES.filter(c => playStyles[style]?.includes(c.name)).map(c => <button key={c.name}
            className="mt-sm block min-h-11 rounded border-subtle bg-surface-2 p-sm text-left" onClick={() => { chooseClass(c); distributeRecommended(c); toast('Clase y atributos recomendados aplicados', 'gold'); }}>
            <strong className="text-accent-gold">{c.name} · {RECOMMENDED_ATTRS[c.name]?.join(' / ').toUpperCase()}</strong> {c.desc}
          </button>)}
          <button type="button" className="mt-md min-h-11 text-text-secondary hover:text-semantic-danger" onClick={() => setConfirmDiscardDraft(true)}>Descartar borrador local</button>
        </details>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <div
            className={
              step === 5
                ? 'order-last lg:order-first lg:col-span-8'
                : 'lg:col-span-12'
            }
          >
            <div key={step} className="page-enter flex flex-col gap-lg">
            {step === 1 && (
              <>
                <section className="bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                  <div className="flex items-center justify-between">
                    <h2 className="epic-heading text-headline-lg text-accent-gold">
                      Elige una especie
                    </h2>
                    <span className="text-label-sm text-text-secondary">
                      {lineage.bonusLabel} · {lineage.speed.toLocaleString('es-ES')} m
                    </span>
                  </div>
                  <p className="text-body-sm text-text-secondary -mt-sm">
                    Sus rasgos y velocidad se aplican automáticamente. Las mejoras de atributo se eligen en el trasfondo.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                    {LINEAGES.map((l) => (
                      <button
                        key={l.name}
                        onClick={() => chooseLineage(l)}
                        aria-pressed={lineage.name === l.name}
                        className={`card-lift group p-0 rounded-lg bg-surface-2 text-left flex flex-col overflow-hidden transition-colors ${
                          lineage.name === l.name
                            ? 'border-ornate'
                            : 'border-subtle hover:border-accent-gold/50'
                        }`}
                      >
                        <ArtBand
                          src={l.art}
                          alt={`Ilustración de ${l.name}`}
                          title={l.name}
                          selected={lineage.name === l.name}
                        />
                        <span className="px-md pt-sm flex flex-col gap-xs">
                          <span className="text-label-sm text-accent-gold font-semibold">
                            {l.bonusLabel}
                          </span>
                          <span className="text-body-sm text-text-secondary">{l.desc}</span>
                          <span className="border-t border-outline/30 pt-xs pb-md text-label-sm text-text-primary">
                            <strong className="block text-accent-gold">Rasgos · velocidad {l.speed} m</strong>
                            {l.traits}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                  {(speciesRule.sizes.length > 1 || speciesRule.choices?.length || speciesRule.skillOptions?.length || speciesRule.originFeat) && (
                    <div className="mt-sm rounded-lg border border-accent-gold/35 bg-surface-2 p-md flex flex-col gap-sm">
                      <div>
                        <h3 className="text-label-lg font-semibold text-accent-gold">
                          Opciones de {lineage.name} (D&amp;D 2024)
                        </h3>
                        <p className="text-label-sm text-text-secondary">
                          {lineage.traits}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
                        {speciesRule.sizes.length > 1 && (
                          <div className="flex flex-col gap-xs">
                            <span className="text-label-sm font-semibold text-text-primary">Tamaño</span>
                            <AppSelect
                              ariaLabel={`Tamaño de ${lineage.name}`}
                              value={speciesSelection.size}
                              options={speciesRule.sizes.map((size) => ({ value: size, label: size }))}
                              onChange={(size) => setSpeciesSelection((prev) => ({ ...prev, size }))}
                            />
                          </div>
                        )}
                        {speciesRule.choices?.length > 0 && (
                          <div className="flex flex-col gap-xs">
                            <span className="text-label-sm font-semibold text-text-primary">{speciesRule.choiceLabel}</span>
                            <AppSelect
                              ariaLabel={speciesRule.choiceLabel}
                              value={speciesSelection.choice}
                              options={[
                                { value: '', label: `Elige ${speciesRule.choiceLabel.toLowerCase()}` },
                                ...speciesRule.choices,
                              ]}
                              onChange={(choice) => setSpeciesSelection((prev) => ({ ...prev, choice }))}
                            />
                          </div>
                        )}
                        {speciesRule.skillOptions?.length > 0 && (
                          <div className="flex flex-col gap-xs">
                            <span className="text-label-sm font-semibold text-text-primary">{speciesRule.skillLabel}</span>
                            <AppSelect
                              ariaLabel={speciesRule.skillLabel}
                              value={speciesSelection.skill}
                              options={[
                                { value: '', label: 'Elige una habilidad' },
                                ...speciesRule.skillOptions.map((key) => ({
                                  value: key,
                                  label: SKILLS.find((s) => s.key === key)?.name || key,
                                })),
                              ]}
                              onChange={(skill) => setSpeciesSelection((prev) => ({ ...prev, skill }))}
                            />
                          </div>
                        )}
                        {speciesRule.originFeat && (
                          <div className="flex flex-col gap-xs sm:col-span-2">
                            <span className="text-label-sm font-semibold text-text-primary">
                              Dote de origen adicional (Versátil)
                            </span>
                            <AppSelect
                              ariaLabel="Dote de origen adicional de Humano"
                              value={speciesSelection.originFeatId}
                              options={[
                                { value: '', label: 'Elige una dote de origen' },
                                ...ORIGIN_FEATS.map((feat) => ({ value: feat.id, label: feat.name })),
                              ]}
                              onChange={(originFeatId) => setSpeciesSelection((prev) => ({ ...prev, originFeatId }))}
                            />
                            {speciesOutcome.originFeat && (
                              <p className="text-label-sm text-text-secondary">
                                {speciesOutcome.originFeat.desc}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </section>

              </>
            )}

            {step === 2 && (
              <section className="bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                <h2 className="epic-heading text-headline-lg text-accent-gold">
                  Elige tu trasfondo
                </h2>
                <p className="text-body-sm text-text-secondary -mt-sm">
                  El trasfondo define las habilidades y ventajas iniciales. Podrás escribir tu historia en el último paso.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-md">
                  {BACKGROUNDS.map((b) => (
                    <button
                      key={b.name}
                      onClick={() => chooseBackground(b)}
                      aria-pressed={background.name === b.name}
                      className={`card-lift p-md rounded-lg bg-surface-2 text-left flex flex-col gap-xs transition-colors ${
                        background.name === b.name
                          ? 'border-ornate'
                          : 'border-subtle hover:border-accent-gold/50'
                      }`}
                    >
                      <span className="font-semibold text-text-primary text-body-md">{b.name}</span>
                      <span
                        className={`text-label-sm ${
                          background.name === b.name ? 'text-accent-gold' : 'text-text-secondary'
                        }`}
                      >
                        Habilidades: {b.skillsLabel}
                      </span>
                      <span className="text-body-sm text-text-secondary">{b.desc}</span>
                    </button>
                  ))}
                </div>
                <div className="rounded-lg border border-accent-gold/35 bg-surface-2/70 p-md">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <div>
                      <h3 className="epic-heading text-title-md text-accent-gold">Mejoras de atributo del trasfondo</h3>
                      <p className="mt-1 text-body-sm text-text-secondary">Elige +2 y +1, o tres mejoras de +1, entre los atributos de este trasfondo.</p>
                    </div>
                    <div className="flex rounded-md border border-outline/50 p-0.5">
                      {[['twoOne', '+2 / +1'], ['threeOne', '+1 / +1 / +1']].map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setOriginSelection((current) => ({
                            mode,
                            keys: mode === 'threeOne'
                              ? [...current.keys, background.abilityOptions.find((key) => !current.keys.includes(key))]
                              : current.keys.slice(0, 2),
                          }))}
                          className={`rounded px-sm py-xs text-label-sm font-semibold ${originSelection.mode === mode ? 'bg-accent-gold text-on-accent-gold' : 'text-text-secondary hover:text-text-primary'}`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-3">
                    {originSelection.keys.slice(0, originSelection.mode === 'threeOne' ? 3 : 2).map((key, index) => (
                      <div key={`${index}-${key}`} className="flex items-center gap-sm rounded bg-surface-1 px-sm py-xs text-body-sm">
                        <span className="font-stat text-accent-gold">{originSelection.mode === 'threeOne' ? '+1' : index === 0 ? '+2' : '+1'}</span>
                        <AppSelect
                          ariaLabel={`Atributo con bonificación ${index + 1}`}
                          value={key}
                          className="min-w-0 flex-1"
                          options={background.abilityOptions.map((option) => ({
                            value: option,
                            label: ATTRS.find((attr) => attr.key === option)?.name || option,
                          }))}
                          onChange={(nextKey) => {
                            const visibleKeys = originSelection.keys.slice(0, originSelection.mode === 'threeOne' ? 3 : 2);
                            if (visibleKeys.some((item, idx) => idx !== index && item === nextKey)) {
                              setOriginFeedback('Ese atributo ya recibe una bonificación. Elige otro distinto o cámbialo primero en la otra ranura.');
                              return;
                            }
                            setOriginFeedback('');
                            setOriginSelection((current) => {
                              const nextKeys = [...current.keys];
                              nextKeys[index] = nextKey;
                              return { ...current, keys: nextKeys };
                            });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  {originFeedback && (
                    <p role="status" className="mt-xs text-label-sm text-semantic-warning">
                      {originFeedback}
                    </p>
                  )}
                </div>
              </section>
            )}

            {step === 3 && (
              <>
                <section className="bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                  <div className="flex flex-wrap items-center justify-between gap-sm">
                    <h2 className="epic-heading text-headline-lg text-accent-gold">Elige una clase</h2>
                    <div className="flex flex-wrap items-center gap-sm">
                      <span className="text-label-sm text-text-secondary uppercase">Nivel Inicial</span>
                      <AppSelect
                        ariaLabel="Nivel inicial"
                        value={String(level)}
                        onChange={(val) => setLevel(parseInt(val, 10))}
                        className="w-28"
                        options={Array.from({ length: 20 }, (_, i) => ({ value: String(i + 1), label: `Nivel ${i + 1}` }))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                    {CLASSES.map((c) => (
                      <button
                        key={c.name}
                        onClick={() => chooseClass(c)}
                        className={`card-lift group p-0 rounded-lg bg-surface-2 text-left flex flex-col overflow-hidden transition-colors ${
                          cls.name === c.name
                            ? 'border-ornate'
                            : 'border-subtle hover:border-accent-gold/50'
                        }`}
                      >
                        <ArtBand
                          src={c.art}
                          alt={`Ilustración de ${c.name}`}
                          title={c.name}
                          selected={cls.name === c.name}
                          badge={
                            <span
                              className={`absolute top-xs right-sm px-xs py-[1px] rounded bg-canvas/70 backdrop-blur text-label-sm font-bold tabular-data ${
                                cls.name === c.name ? 'text-accent-gold' : 'text-text-secondary'
                              }`}
                            >
                              d{c.die}
                            </span>
                          }
                        />
                        <span className="px-md py-md flex flex-col gap-xs text-body-sm text-text-secondary">
                          {c.desc}
                          <span className="border-t border-outline/30 pt-xs text-label-sm text-text-primary">
                            {[['Rasgos', c.features], ['Armas', c.weapons], ['Armadura', c.armor], ['Magia', c.magic ? 'Sí' : 'No de base']].map(([label, text]) => (
                              <span key={label} className="block"><strong className="text-accent-gold">{label}: </strong>{text}</span>
                            ))}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>

                <section className="bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                  {level >= 3 && SUBCLASSES[cls.name]
                    ? <SubclassOptions name={cls.name} value={selectedSubclass} onChange={setSubclass} />
                    : <p className="text-body-sm text-text-secondary">Elegirás tu subclase al alcanzar el nivel 3 de {cls.name}.</p>}
                  <div className="flex items-center justify-between gap-sm flex-wrap">
                    <h2 className="epic-heading text-headline-lg text-accent-gold">
                      Habilidades de {cls.name}
                    </h2>
                    <span className="px-sm py-xs rounded-full bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-bold tabular-data">
                      {pickedSkills.length} / {skillLimit} elegidas
                    </span>
                  </div>
                  <p className="text-body-sm text-text-secondary -mt-sm">
                    Marca {skillLimit} que quieras dominar. Al cambiar de clase te sugeriremos opciones válidas.
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-sm">
                    {cls.skills.map((key) => {
                      const checked = pickedSkills.includes(key);
                      const sk = SKILLS.find((s) => s.key === key);
                      if (!sk) return null;
                      return (
                        <label
                          key={key}
                          className={`flex items-center gap-sm p-sm rounded bg-surface-2 cursor-pointer transition-colors ${
                            checked ? 'border-ornate' : 'border-subtle hover:border-accent-gold/40'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSkill(key)}
                            className="rounded bg-canvas border accent-[#e5b567]"
                          />
                          <span
                            className={`text-body-sm ${
                              checked ? 'text-text-primary font-medium' : 'text-text-secondary'
                            }`}
                          >
                            {sk.name} ({ATTRS.find((a) => a.key === sk.attr)?.label})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>
              </>
            )}

            {step === 4 && (
              <section className="bg-surface-1 border-ornate rounded-lg p-lg flex flex-col gap-md">
                <div className="flex flex-wrap items-center justify-between gap-sm border-b border-outline/40 pb-md">
                  <div>
                    <h2 className="epic-heading text-headline-lg text-accent-gold">
                      Reparte tus atributos
                    </h2>
                    <p className="text-body-sm text-text-secondary">
                      No hace falta conocer las reglas: sigue las recomendaciones o ajusta cada valor.
                    </p>
                  </div>
                  <div className="px-md py-sm rounded-lg bg-surface-2 border border-accent-gold/45 flex items-center gap-sm">
                    <span className="text-label-sm text-text-secondary uppercase">Puntos Restantes</span>
                    <span
                      className={`font-stat text-stat-lg tabular-data ${
                        remaining < 0 ? 'text-semantic-danger' : 'text-accent-gold'
                      }`}
                    >
                      {remaining} / {POINT_BUDGET}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <p className="text-label-sm text-text-secondary">
                    Los valores recomendados favorecen a {cls.name}; las mejoras del trasfondo ya están incluidas.
                  </p>
                  <div className="flex flex-wrap gap-sm">
                    <button
                      type="button"
                      onClick={resetPoints}
                      className="min-h-11 rounded bg-surface-2 px-md text-text-secondary hover:text-text-primary text-label-sm"
                    >
                      Reiniciar
                    </button>
                    <button
                      type="button"
                      onClick={() => distributeRecommended()}
                      className="min-h-11 rounded border border-accent-gold/45 bg-accent-gold/15 px-md text-accent-gold hover:bg-accent-gold/25 text-label-sm font-semibold"
                    >
                      Usar distribución sugerida
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-md">
                  {ATTRS.map((a) => {
                    const racial = originBonuses[a.key] || 0;
                    const total = totals[a.key];
                    return (
                      <div
                        key={a.key}
                        className="bg-surface-2 border-subtle rounded-lg p-md flex flex-col items-center gap-sm"
                      >
                        <div className="w-full flex items-center justify-between">
                          <span className="epic-heading text-title-md text-text-secondary inline-flex items-center gap-1">
                            {a.label}
                            {(RECOMMENDED_ATTRS[cls.name] || []).includes(a.key) && (
                              <span
                                title="Atributo recomendado para tu clase"
                                className="px-1 py-0.5 rounded bg-semantic-hp/15 text-semantic-hp text-label-sm font-bold normal-case tracking-normal"
                              >
                                ★ Rec.
                              </span>
                            )}
                          </span>
                          {racial > 0 ? (
                            <span className="px-xs py-0.5 rounded bg-accent-gold/15 text-accent-gold text-label-sm font-semibold tabular-data">
                              +{racial} Trasfondo
                            </span>
                          ) : (
                            <span className="text-label-sm text-text-secondary">Base</span>
                          )}
                        </div>
                        <span className="font-stat text-stat-xl text-accent-gold tabular-data">
                          {signed(mod(total))}
                        </span>
                        <div className="flex items-center gap-sm">
                          <button
                            type="button"
                            onClick={() => stepAttr(a.key, -1)}
                            aria-label={`Reducir ${a.name}`}
                            className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary hover:border-accent-gold flex items-center justify-center font-bold"
                          >
                            -
                          </button>
                          <span className="font-stat text-stat-lg text-text-primary tabular-data w-8 text-center">
                            {total}
                          </span>
                          <button
                            type="button"
                            onClick={() => stepAttr(a.key, 1)}
                            aria-label={`Aumentar ${a.name}`}
                            className="min-h-11 min-w-11 rounded bg-surface-1 border-subtle text-text-primary hover:border-accent-gold flex items-center justify-center font-bold"
                          >
                            +
                          </button>
                        </div>
                        <span className="text-label-sm text-text-secondary tabular-data">
                          Coste: {POINT_COST[bases[a.key]]} pts
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {step === 5 && (
              <section className="bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                <div>
                  <h2 className="epic-heading text-headline-lg text-accent-gold">
                    Últimos detalles
                  </h2>
                  <p className="text-body-sm text-text-secondary">
                    Ponle nombre y revisa tu equipo inicial. El retrato y la historia son opcionales.
                  </p>
                </div>
                <h2 className="epic-heading text-headline-lg text-accent-gold">
                  Equipamiento Inicial de Clase
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
                  {equipment.map((item) => (
                    <div
                      key={item.name}
                      className={`p-md rounded-lg bg-surface-2 flex flex-col gap-xs ${
                        item.ornate ? 'border-ornate' : 'border-subtle'
                      }`}
                    >
                      <span
                        className={`text-label-sm uppercase font-bold ${
                          item.ornate ? 'text-accent-gold' : 'text-text-secondary'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="text-body-md font-semibold text-text-primary">
                        {item.name}{item.quantity > 1 ? ` ×${item.quantity}` : ''}
                      </span>
                      <span className="text-body-sm text-text-secondary">{item.note}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
            </div>
            {step < 5 && (
              <div className="hidden lg:flex items-center justify-between gap-md border-t border-outline/30 pt-md">
                <button
                  type="button"
                  onClick={() => go(step - 1)}
                  disabled={step === 1}
                  className="inline-flex min-h-11 items-center gap-xs rounded-md px-sm text-label-sm font-medium text-text-secondary transition-colors hover:bg-surface-2 hover:text-text-primary disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Icon name="arrow_back" size={16} />
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => go(step + 1)}
                  className="inline-flex min-h-14 min-w-[14rem] items-center justify-between gap-lg rounded-md bg-accent-gold px-lg py-sm text-left font-semibold text-on-accent-gold shadow-md shadow-accent-gold/15 transition-[transform,filter,box-shadow] duration-150 hover:-translate-y-0.5 hover:brightness-110 hover:shadow-lg active:translate-y-0"
                >
                  <span>
                    <span className="block text-label-sm font-medium opacity-80">Siguiente paso</span>
                    <span className="block text-label-lg">{STEPS[step]}</span>
                  </span>
                  <Icon name="arrow_forward" size={18} />
                </button>
              </div>
            )}
          </div>

          {step === 5 && (
            <aside className="order-first lg:order-last lg:col-span-4 bg-surface-1/95 border-ornate rounded-lg p-lg flex flex-col gap-md lg:sticky lg:top-24">
            <div className="relative h-32 overflow-hidden rounded-lg border-subtle">
              <img
                key={lineage.name}
                src={lineage.art}
                alt=""
                className="h-full w-full object-cover object-[center_35%] transition-transform duration-500"
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(90deg, rgba(9,11,16,.92), rgba(9,11,16,.18)), linear-gradient(0deg, ${LINEAGE_GLOWS[lineage.name]} 0%, transparent 90%)`,
                }}
              />
              <div className="absolute inset-x-4 bottom-3">
                <span className="text-label-sm uppercase tracking-wider text-text-secondary">
                  Raza elegida
                </span>
                <h2 className="epic-heading text-title-lg text-text-primary">{lineage.name}</h2>
              </div>
            </div>
            <div className="flex items-center gap-md border-b border-outline/40 pb-md">
              <div className="group relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0 overflow-hidden">
                <Icon name="shield_person" size={34} />
                {portrait && (
                  <img
                    src={portrait}
                    alt="Retrato del nuevo personaje"
                    className="portrait-image absolute inset-0 w-full h-full object-cover"
                    style={portraitFocusStyle(portraitFocus)}
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <label
                  htmlFor="character-name"
                  className="text-label-sm text-text-secondary block mb-xs"
                >
                  Nombre del personaje
                </label>
                <input
                  id="character-name"
                  type="text"
                  aria-label="Nombre del personaje"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-surface-2 border-subtle rounded px-sm py-xs epic-heading text-title-md text-text-primary focus:border-accent-gold focus:outline-none"
                />
                <p className="text-body-sm text-text-secondary mt-xs truncate">
                  {cls.name}{subText} · Nivel {level}
                </p>
                <label className="mt-xs inline-flex items-center gap-xs text-label-sm text-accent-gold cursor-pointer hover:underline">
                  <Icon name="photo_camera" size={14} />
                  <span>{portrait ? 'Cambiar retrato' : 'Subir retrato'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handlePortrait}
                  />
                </label>
              </div>
            </div>
            {portrait && (
              <details className="rounded-lg border-subtle bg-surface-2">
                <summary className="min-h-11 cursor-pointer px-sm py-xs text-label-sm font-semibold text-accent-gold">
                  Ajustar encuadre del retrato
                </summary>
                <div className="flex flex-col gap-sm border-t border-outline/30 p-sm">
                  <div className="relative h-40 overflow-hidden rounded-md border-subtle bg-canvas">
                    <img
                      src={portrait}
                      alt="Vista previa del encuadre del retrato"
                      className="portrait-image h-full w-full object-cover"
                      style={portraitFocusStyle(portraitFocus)}
                    />
                  </div>
                  {[
                    ['x', 'Horizontal', 0, 100, 1, '%'],
                    ['y', 'Vertical', 0, 100, 1, '%'],
                    ['zoom', 'Zoom', 100, 180, 5, '%'],
                  ].map(([key, label, min, max, stepSize, suffix]) => {
                    const value = key === 'zoom'
                      ? Math.round(portraitFocus.zoom * 100)
                      : portraitFocus[key];
                    return (
                      <label key={key} className="flex min-h-11 flex-col justify-center gap-xs text-label-sm text-text-secondary">
                        <span className="flex justify-between">
                          <span>{label}</span>
                          <span className="tabular-data">{value}{suffix}</span>
                        </span>
                        <input
                          type="range"
                          min={min}
                          max={max}
                          step={stepSize}
                          value={value}
                          onChange={(event) => {
                            const nextValue = Number(event.target.value);
                            setPortraitFocus((current) => normalizePortraitFocus({
                              ...current,
                              [key]: key === 'zoom' ? nextValue / 100 : nextValue,
                            }));
                          }}
                          className="w-full accent-accent-gold"
                        />
                      </label>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setPortraitFocus(DEFAULT_PORTRAIT_FOCUS)}
                    className="min-h-11 self-start rounded bg-surface-1 px-sm text-label-sm text-text-secondary"
                  >
                    Restablecer encuadre
                  </button>
                </div>
              </details>
            )}

            <CharacterSex value={sex} onChange={setSex} />
            <CharacterBackstory creating value={backstory} onChange={setBackstory} />
            <div className="grid grid-cols-3 gap-sm text-center">
              <div className="bg-surface-2 border-subtle rounded p-sm">
                <span className="text-label-sm text-text-secondary block">PG Inicial</span>
                <span className="font-stat text-stat-lg text-semantic-hp tabular-data">
                  {Math.max(1, hpMax)}
                </span>
              </div>
              <div className="flex items-center justify-center bg-surface-2 border-subtle rounded p-sm">
                <ArmorShield value={finalAc} title={`CA Base: ${finalAc}`} className="h-[3.7rem] w-[2.9rem]" />
              </div>
              <div className="bg-surface-2 border-subtle rounded p-sm">
                <span className="text-label-sm text-text-secondary block">Velocidad</span>
                <span className="font-stat text-stat-lg text-text-primary tabular-data">
                  {lineage.speed.toLocaleString('es-ES')} m
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-xs text-body-sm">
              <h3 className="epic-heading text-title-md text-accent-gold">Competencias y Rasgos</h3>
              <div className="p-sm rounded bg-surface-2 border-subtle flex justify-between gap-sm">
                <span className="text-text-secondary">Salvaciones</span>
                <span className="text-text-primary font-medium text-right">
                  {cls.saves.map((s) => ATTRS.find((a) => a.key === s).name).join(', ')}
                </span>
              </div>
              <div className="p-sm rounded bg-surface-2 border-subtle flex justify-between gap-sm">
                <span className="text-text-secondary">Sentidos</span>
                <span className="text-text-primary font-medium text-right">{lineage.short}</span>
              </div>
              <div className="p-sm rounded bg-surface-2 border-subtle flex justify-between gap-sm">
                <span className="text-text-secondary">Trasfondo</span>
                <span className="text-text-primary font-medium text-right">{background.name}</span>
              </div>
              <div className="p-sm rounded bg-surface-2 border-subtle flex justify-between gap-sm items-center">
                <span className="text-text-secondary">Alineamiento</span>
                <AppSelect
                  ariaLabel="Alineamiento"
                  value={alignment}
                  onChange={setAlignment}
                  className="min-w-[10rem]"
                  options={ALIGNMENTS}
                />
              </div>
              <div className="p-sm rounded bg-surface-2 border-subtle">
                <span className="text-label-sm text-text-secondary block mb-xs">
                  Habilidades de clase
                </span>
                <span className="text-text-primary font-medium">
                  {pickedSkills
                    .map((k) => SKILLS.find((s) => s.key === k)?.name)
                    .join(', ')}
                </span>
              </div>
            </div>

            <div className="p-md rounded bg-surface-2 border-subtle text-body-sm">
              <span className="epic-heading text-label-sm text-accent-gold block mb-xs">
                Rasgos de Clase
              </span>
              <p className="text-text-secondary">{startingFeatures || cls.desc}{subText}</p>
            </div>

            {(builderAudit.issues.length > 0 || builderAudit.warnings.length > 0) && (
              <section aria-label="Revisión antes de guardar" className="rounded-lg border border-accent-gold/35 bg-surface-2 p-sm text-label-sm flex flex-col gap-xs">
                <p className="font-semibold text-accent-gold">
                  {builderAudit.issues.length > 0 ? 'Pendiente antes de guardar' : 'Sugerencias opcionales'}
                </p>
                {builderAudit.issues.map((item, idx) => (
                  <div key={`issue-${idx}`} className="rounded bg-semantic-danger/10 p-xs text-semantic-danger">
                    <p><strong>{item.text}</strong> {item.fix}</p>
                    {item.step !== 5 && (
                      <button type="button" onClick={() => setStep(item.step)} className="mt-1 min-h-11 underline font-semibold">
                        Ir al paso {item.step} ({STEPS[item.step - 1]})
                      </button>
                    )}
                  </div>
                ))}
                {builderAudit.warnings.map((item, idx) => (
                  <div key={`warn-${idx}`} className="rounded bg-semantic-warning/10 p-xs text-semantic-warning">
                    <p>{item.text} {item.fix}</p>
                    {item.step !== 5 && (
                      <button type="button" onClick={() => setStep(item.step)} className="mt-1 min-h-11 underline font-semibold">
                        Revisar paso {item.step}
                      </button>
                    )}
                  </div>
                ))}
              </section>
            )}

              <button
                type="button"
                onClick={finalize}
                disabled={saving || !builderAudit.canSave}
                className="min-h-11 w-full py-sm rounded bg-semantic-hp text-on-semantic-hp font-bold hover:brightness-110 text-label-lg disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Confirmar y Abrir Hoja de Combate
              </button>
            </aside>
          )}
        </div>
      </main>

      {/* Mobile step footer */}
      <footer className="screen-actions lg:hidden fixed bottom-0 inset-x-0 z-30 glass-panel border-t border-outline/40 p-sm pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-12px_32px_rgba(0,0,0,0.24)] backdrop-blur-xl flex items-center gap-xs sm:gap-sm">
        <button
          type="button"
          onClick={() => go(Math.max(1, step - 1))}
          disabled={step === 1}
          className="inline-flex min-h-11 w-24 shrink-0 items-center justify-center gap-xs rounded-md border border-outline/30 bg-surface-1/90 px-xs text-label-sm font-medium text-text-secondary transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-40 sm:w-28 sm:px-sm"
        >
          <Icon name="arrow_back" size={16} />
          Anterior
        </button>
        {step < 5 ? (
          <button
            type="button"
            onClick={() => go(step + 1)}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-sm rounded-md bg-accent-gold px-sm py-xs text-left font-bold text-on-accent-gold shadow-md shadow-accent-gold/15"
          >
            <span className="flex flex-col leading-tight">
              <span className="text-label-sm font-medium opacity-80">Paso {step + 1} de {STEPS.length} · Siguiente</span>
              <span className="text-label-lg">{STEPS[step]}</span>
            </span>
            <Icon name="arrow_forward" size={18} />
          </button>
        ) : (
          <button
            onClick={finalize}
                disabled={saving || !builderAudit.canSave}
            className="flex-1 py-sm rounded bg-semantic-hp text-on-semantic-hp font-semibold text-label-lg disabled:opacity-45"
          >
            Entrar en Combate
          </button>
        )}
      </footer>
      <ConfirmDialog
        open={confirmDiscardDraft}
        variant="danger"
        title="¿Descartar el borrador?"
        message="Se borrará el borrador guardado en este dispositivo y empezarás un personaje nuevo desde el paso 1."
        confirmLabel="Descartar borrador"
        onConfirm={() => { setConfirmDiscardDraft(false); clearDraft(); onReset(); }}
        onCancel={() => setConfirmDiscardDraft(false)}
      />
    </div>
  );
}
