import { hasGrimoire } from '../utils/spellcasting';
import { AnimatedValue, CardArt, ClassFrame, ConditionChange, LifeFill } from '../components/GameArt';
import { attackSound, playSound } from '../utils/gameSound';
import { announceRest } from '../utils/gameArt';
import PlayGuide from '../components/PlayGuide';
import { spendCampDie } from '../utils/camp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icon';
import CharacterBackstory from '../components/CharacterBackstory';
import CharacterSex from '../components/CharacterSex';
import AppSelect from '../components/AppSelect';
import ArmorShield from '../components/ArmorShield';
import { useReturn, useVisitState } from '../utils/navigation';
import ConfirmDialog from '../components/ConfirmDialog';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import BeginnerTip from '../components/BeginnerTip';
import MechanicHelp from '../components/MechanicHelp';
import RuleHint from '../components/RuleHint';
import RulesModal from '../components/RulesModal';
import DiceTray from '../components/sheet/DiceTray';
import LevelUpModal from '../components/sheet/LevelUpModal';
import SubclassRecovery from '../components/sheet/SubclassRecovery';
import ClassResources from '../components/sheet/ClassResources';
import SubclassActions from '../components/sheet/SubclassActions';
import { attackDamage, remainingAttacks, visibleTargets } from '../utils/turnOptions';
import LevelCelebration from '../components/sheet/LevelCelebration';
import ExperienceBar from '../components/sheet/ExperienceBar';
import { canAdvance, levelForm, previewLevel } from '../utils/levelUp';
import { rewardProgress } from '../utils/encounterRewards';
import FeatActions from '../components/sheet/FeatActions';
import TurnSummary from '../components/sheet/TurnSummary';
import InventoryPanel from '../components/sheet/InventoryPanel';
import StatBreakdownPanel from '../components/sheet/StatBreakdownPanel';
import ProgressionTree from '../components/sheet/ProgressionTree';
import DeedsHistory from '../components/DeedsHistory';
import PersonalJournalPanel from '../components/PersonalJournalPanel';
import './SheetPage.css';
import { buildJournalKnownReferences } from '../utils/personalJournal';
import PortraitStateOverlay from '../components/PortraitStateOverlay';
import { appendDeed } from '../utils/deeds';
import { canEquipItem, equipmentChange } from '../utils/inventoryVisual';
import { announceMechanic, checkMechanic } from '../utils/contextualLearning';
import { resolvePortraitStates } from '../utils/portraitStates';
import { preparedIdsFor } from '../utils/subclassSpells';
import { useGame } from '../context/GameContext';
import {
  ATTRS,
  SKILLS,
  SPELLS,
} from '../data/dndData';
import {
  CHARACTER_CONDITIONS,
  COINS,
  MAX_QUICK_SKILLS,
  QUICK_SKILL_KEYS,
  SKILL_HINTS,
  profClass,
  readQuickSkills,
} from './sheet/sheetData';
import { portraitFocusStyle } from '../utils/portraitFocus';
import { getSyncStatusLabel } from '../utils/syncStatus';
import { suggestActionChecks } from '../utils/actionGuidance';
import { actionPlan, resolveSubclassAction, subclassKits } from '../utils/subclassActions';
import { modifierOptionsFor } from '../utils/subclassReactions';
import { consumeInventoryItem, undoInventoryItemUse } from '../utils/inventoryUsage';
import { COIN_OPTIONS, previewCoinTransaction } from '../utils/economy';
import {
  mod,
  profBonus,
  signed,
  skillTotal,
  initiativeProfile,
  attackCriticalMinimum,
  feyCheckBonus,
  saveTotal,
  passivePerception,
  hpPct,
  hpBadge,
  hpBarClass,
  inventoryWeight,
  carryingCapacity,
  getCharExp,
  characterPactSlots,
  characterSpellSlots,
  castingAbility,
  castingModifier,
  hitDiceCounts,
  hitDiceSpentByType,
  effectiveRollMode,
  effectiveD20Total,
  exhaustionD20Penalty,
  canStartRest,
  subclassDie,
  applyCharacterDamage,
  activeCharacterConditions,
  healCharacter,
  undoHpChange,
  endConcentration,
  setCurrentHp,
  needsDeathSave,
  resolveDeathSave,
  armorRuleEffects,
  parseAndRollFormula,
  diceSidesForFormula,
  formatCharacterSummary,
  getAttackBonus,
  effectiveMaxHp,
  effectiveSpeedMeters,
  computeArmorAc,
  damagePool,
  applyRest,
  coinTotalPc,
  consolidateToGold,
  spendCoins,
  jumpDistances,
} from '../utils/character';

function GuidedDropdown({ value, options, onChange, ariaLabel, descriptions = {} }) {
  const selected = options.find((option) => option.value === value) || options[0];

  return (
    <details className="group relative">
      <summary
        aria-label={ariaLabel}
        className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm rounded border border-outline/40 bg-surface-2 px-sm text-body-sm text-text-primary hover:border-accent-gold/50 [&::-webkit-details-marker]:hidden"
      >
        <span className="truncate">{selected.label}</span>
        <Icon name="expand_more" size={18} className="shrink-0 text-accent-gold transition-transform group-open:rotate-180" />
      </summary>
      <div className="absolute z-30 mt-xs max-h-72 w-full overflow-y-auto rounded-lg border border-outline/60 bg-surface-1 p-xxs shadow-xl">
        {options.map((option) => {
          const isSelected = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={(event) => {
                onChange(option.value);
                event.currentTarget.closest('details')?.removeAttribute('open');
              }}
              className={`flex w-full items-center justify-between gap-sm rounded px-sm py-xs text-left text-body-sm transition-colors ${
                isSelected
                  ? 'bg-accent-gold/15 text-accent-gold'
                  : 'text-text-primary hover:bg-surface-2'
              }`}
            >
              <span className="min-w-0">
                <span className="block font-semibold">{option.label}</span>
                {descriptions[option.value] && (
                  <span className="block text-label-sm text-text-secondary">{descriptions[option.value]}</span>
                )}
              </span>
              {isSelected && <Icon name="check" size={16} className="shrink-0" />}
            </button>
          );
        })}
      </div>
    </details>
  );
}

export default function SheetPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const goBack = useReturn();
  const [searchParams] = useSearchParams();
  const {
    characters,
    activeCampaign, combatUserId, tableSelection,
    campaignState,
    updateCharacter,
    removeCharacter,
    toast,
    broadcastRoll,
    beginnerMode,
    requestDiceRoll,
    updateCampaignState,
    isCloudSync,
    syncStatus,
    onlineCount,
    lastSyncedAt,
    syncReview,
    isCampaignLoading,
  } = useGame();
  const char = characters.find((c) => c.id === id);
  const personalNotesKey = `dd5e-player-notes-v1-${activeCampaign?.isRemote ? combatUserId + ':' : ''}${activeCampaign?.id || 'baldur'}-${id}`;
  const quickSkillsKey = `dd5e-quick-skills-v1-${activeCampaign?.id || 'baldur'}-${id}`;
  const { hash } = useLocation();
  const tab = ({ '#equipo': 'equipo', '#progreso': 'equipo', '#atributos': 'atributos', '#magia': 'magia' })[hash] || 'combate';
  const setTab = section => navigate('#' + section);
  const [quickTurnOpen, setQuickTurnOpen] = useState(() => searchParams.get('turno') === '1');
  const [readingMode, setReadingMode] = useState(false);
  const [personalNotesState, setPersonalNotesState] = useState({ key: '', value: '' });
  const [quickSkillsState, setQuickSkillsState] = useState({ key: '', value: QUICK_SKILL_KEYS });
  const [goalDraft, setGoalDraft] = useState('');
  const [log, setLog] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(`dd5e-log-${id}`) || '[]');
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      setPersonalNotesState({
        key: personalNotesKey,
        value: localStorage.getItem(personalNotesKey) || '',
      });
    } catch (error) {
      console.error('No se pudieron cargar las notas personales.', error);
      setPersonalNotesState({ key: personalNotesKey, value: '' });
    }
  }, [personalNotesKey]);

  useEffect(() => {
    setQuickSkillsState({ key: quickSkillsKey, value: readQuickSkills(quickSkillsKey) });
  }, [quickSkillsKey]);

  useEffect(() => {
    if (quickSkillsState.key !== quickSkillsKey) return;
    try {
      localStorage.setItem(quickSkillsKey, JSON.stringify(quickSkillsState.value));
    } catch (error) {
      console.error('No se pudieron guardar los atajos de tiradas.', error);
    }
  }, [quickSkillsKey, quickSkillsState]);

  useEffect(() => {
    if (personalNotesState.key !== personalNotesKey) return;
    try {
      localStorage.setItem(personalNotesKey, personalNotesState.value);
    } catch (error) {
      console.error('No se pudieron guardar las notas personales.', error);
    }
  }, [personalNotesKey, personalNotesState]);
  const [trayOpen, setTrayOpen] = useVisitState('trayOpen', () => window.matchMedia('(min-width: 960px)').matches);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(null);
  const [itemForm, setItemForm] = useState({ name: '', weight: 1, quantity: 1, category: '', slot: '', rarity: 'comun' });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [equipPrompt, setEquipPrompt] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesQuery, setRulesQuery] = useState('');
  const [formulaInput, setFormulaInput] = useState('2d6+4');
  const [spendForm, setSpendForm] = useState({ amount: 10, unit: 'po' });
  const [pendingSpend, setPendingSpend] = useState(null);
  const [levelUpForm, setLevelUpForm] = useState(null);
  const [promotion, setPromotion] = useState(null);
  const [delta, setDelta] = useState(8);
  const [rollMode, setRollMode] = useState('normal');
  const [guidedRoll, setGuidedRoll] = useState({
    kind: 'skill',
    skill: SKILLS[0].key,
    ability: ATTRS[0].key,
    dc: 12,
    mode: 'normal',
  });
  const [guidedRollResult, setGuidedRollResult] = useState(null);
  const [guidedBalance, setGuidedBalance] = useState(false);
  const [explainedRoll, setExplainedRoll] = useState(null);
  const [sheetAdjustment, setSheetAdjustment] = useState(null);
  const [modifierBusy, setModifierBusy] = useState(false);
  const [actionDescription, setActionDescription] = useState('');
  const [flash, setFlash] = useState(null);
  const [form, setForm] = useState({
    name: '',
    bonus: 7,
    bonusSource: 'fixed',
    dmg: '1d6+4',
    type: 'Perforante',
  });
  const flashTimer = useRef(null);


  const hitDieMatchAll = useMemo(() => [...(char?.hitDice || '').matchAll(/(\d+)d(\d+)/g)], [char?.hitDice]);
  const dieOptions = useMemo(
    () => [...new Set(hitDieMatchAll.map((m) => Number(m[2])))].sort((a, b) => b - a),
    [hitDieMatchAll],
  );
  const firstDieSides = dieOptions.length ? dieOptions[0] : 8;
  const hitDieSides = Number((char?.hitDice || '').match(/d(\d+)/)?.[1] || firstDieSides);
  const spentDiceByType = useMemo(
    () => hitDiceSpentByType(char),
    [char],
  );
  const remainingDiceByType = useMemo(
    () => Object.fromEntries(
      Object.entries(hitDiceCounts(char?.hitDice)).map(([sides, count]) => [
        sides,
        count - (spentDiceByType[sides] || 0),
      ]),
    ),
    [char?.hitDice, spentDiceByType],
  );
  const availableDieSides = useMemo(
    () => dieOptions.filter((sides) => remainingDiceByType[sides] > 0),
    [dieOptions, remainingDiceByType],
  );
  const printPreparedSpells = useMemo(() => {
    let customSpells = [];
    try {
      const stored = JSON.parse(localStorage.getItem('dd5e-custom-spells-v1') || '[]');
      if (Array.isArray(stored)) customSpells = stored;
    } catch {
      customSpells = [];
    }
    const prepared = new Set(preparedIdsFor(char).map(String));
    return [...SPELLS, ...customSpells]
      .filter(spell => spell && prepared.has(String(spell.id)) && typeof spell.name === 'string' && spell.name.trim())
      .sort((a, b) => Number(a.level) - Number(b.level) || a.name.localeCompare(b.name, 'es'));
  }, [char]);
  const effectiveMax = char ? effectiveMaxHp(char) : 0;
  const displayedCurrentHp = char ? Math.min(char.hp.current, effectiveMax) : 0;
  const armorEffects = char ? armorRuleEffects(char) : [];

  const [chosenDieSides, setChosenDieSides] = useState(firstDieSides);

  const chooseDie = (sides) => setChosenDieSides(sides);

  useEffect(() => {
    setChosenDieSides(firstDieSides);
  }, [firstDieSides]);

  useEffect(() => {
    if (availableDieSides.length && !availableDieSides.includes(chosenDieSides)) {
      setChosenDieSides(availableDieSides[0]);
    }
  }, [availableDieSides, chosenDieSides]);

  useEffect(() => {
    if (!modalOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setModalOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(`dd5e-log-${id}`, JSON.stringify(log));
    } catch {
      /* storage unavailable */
    }
  }, [log, id]);

  if (!char && activeCampaign?.isRemote && activeCampaign.role === 'member' && isCampaignLoading) {
    return (
      <main className="mx-auto flex min-h-[55vh] max-w-3xl items-center justify-center p-md" aria-live="polite">
        <p className="rounded-lg border border-outline/30 bg-surface-1 px-md py-sm text-body-sm text-text-secondary">
          Comprobando qué fichas tienes asignadas…
        </p>
      </main>
    );
  }
  if (!char && activeCampaign?.isRemote && activeCampaign.role === 'member') {
    const message = syncStatus === 'error'
      ? 'No pudimos comprobar tu acceso a esta ficha. Vuelve a la mesa e inténtalo otra vez.'
      : syncStatus === 'offline'
        ? 'Necesitas conexión para comprobar las fichas asignadas a esta campaña.'
        : 'Esta ficha no está asignada a tu cuenta. Pídele al DM que te la asigne desde Grupo.';
    return (
      <main className="mx-auto flex min-h-[55vh] max-w-3xl flex-col items-center justify-center gap-sm p-md text-center">
        <Icon name={syncStatus === 'error' ? 'sync_problem' : 'person_search'} size={28} className="text-accent-gold" />
        <h1 className="epic-heading text-title-lg text-text-primary">Ficha no disponible</h1>
        <p className="max-w-[36rem] text-body-sm text-text-secondary">{message}</p>
        <button
          type="button"
          onClick={() => navigate('/mesa')}
          className="min-h-11 rounded border border-accent-gold/40 bg-surface-1 px-md text-label-sm font-semibold text-accent-gold hover:bg-surface-2"
        >
          Volver a la mesa
        </button>
      </main>
    );
  }
  if (!char) return <Navigate to="/" replace />;

  const remoteSave = Boolean(isCloudSync && activeCampaign?.isRemote);
  const saveStatus = syncReview
    ? {
      label: 'Conflicto por revisar',
      icon: 'sync_problem',
      detail: 'Tu copia local está protegida. Usa el aviso de sincronización para comparar los cambios.',
      tone: 'border-semantic-danger/40 bg-semantic-danger/10 text-semantic-danger',
    }
    : !remoteSave
      ? {
        label: 'Guardado en este dispositivo',
        icon: 'save',
        detail: 'La ficha se conserva localmente en este dispositivo.',
        tone: 'border-outline/30 bg-surface-2 text-text-secondary',
      }
      : syncStatus === 'error'
        ? {
          label: 'Error · copia local protegida',
          icon: 'sync_problem',
          detail: 'La copia local se conserva. Revisa el aviso de sincronización y vuelve a intentarlo.',
          tone: 'border-semantic-danger/40 bg-semantic-danger/10 text-semantic-danger',
        }
        : syncStatus === 'offline'
          ? {
            label: 'Sin conexión · guardado local',
            icon: 'cloud_off',
            detail: 'Los cambios pendientes se sincronizarán al recuperar la conexión.',
            tone: 'border-semantic-warning/40 bg-semantic-warning/10 text-semantic-warning',
          }
          : {
            label: getSyncStatusLabel(syncStatus, onlineCount, lastSyncedAt),
            icon: syncStatus === 'synced' ? 'cloud_done' : 'sync',
            detail: syncStatus === 'synced'
              ? 'La ficha ya está sincronizada con la campaña.'
              : 'Los cambios se están enviando a la campaña compartida.',
            tone: syncStatus === 'synced'
              ? 'border-semantic-hp/40 bg-semantic-hp/10 text-semantic-hp'
              : 'border-outline/30 bg-surface-2 text-text-secondary',
          };

  const update = (updater) => updateCharacter(char.id, updater);
  const personalNotes = personalNotesState.key === personalNotesKey
    ? personalNotesState.value
    : '';

  const addCharacterGoal = (event) => {
    event.preventDefault();
    const text = goalDraft.trim();
    if (!text) return;
    update((character) => ({
      ...character,
      goals: [
        ...(Array.isArray(character.goals) ? character.goals : []),
        { id: crypto.randomUUID(), text, completed: false },
      ],
    }));
    setGoalDraft('');
  };

  const confirmDelete = () => {
    removeCharacter(char.id);
    navigate('/');
  };

  const openRulesFor = (query = '') => {
    setRulesQuery(query);
    setRulesOpen(true);
  };

  const desMod = initiativeProfile(char).bonus;
  const prof = profBonus(char.level);
  const badge = hpBadge(char);
  const capacity = carryingCapacity(char);
  const weight = inventoryWeight(char);
  const portraitStates = resolvePortraitStates(char);
  const sheetModifierOptions = sheetAdjustment && !sheetAdjustment.applied?.length
    ? modifierOptionsFor(char, sheetAdjustment.context) : [];
  const guidedBalanceAction = subclassKits(char).flatMap(k => k.actions)
    .find(a => a.title === 'Restaurar el equilibrio' && (a.balance?.current || 0) >= 1);

  const recordDeed = (heroId, deed) => updateCampaignState((current) => ({
    deedsByCharacter: appendDeed(current.deedsByCharacter, heroId, deed),
  }));

  const addLog = (entry) => {
    setLog((list) => [{ id: crypto.randomUUID(), ...entry }, ...list].slice(0, 40));
    broadcastRoll?.({
      player: char.name,
      characterId: char.id,
      label: entry.label,
      total: entry.total,
      detail: entry.detail,
      kind: entry.kind,
    });
  };

  const triggerFlash = (type) => {
    clearTimeout(flashTimer.current);
    setFlash(type);
    flashTimer.current = setTimeout(() => setFlash(null), 600);
  };

  const rollDamage = async (name, formula, critical = false, impact = '') => {
    const damage = damagePool(formula, critical);
    if (!damage) {
      toast('La fórmula de daño no es válida', 'danger');
      return;
    }
    const roll = damage.dice.length
      ? await requestDiceRoll({ title: `Daño: ${name}`, damage, impact, optionalDamage: Boolean(impact) && !critical })
      : null;
    if (damage.dice.length && !roll) return;
    const res = parseAndRollFormula(formula, critical, roll?.rolls || null);
    if (!res) return;
    announceMechanic('damage-roll');
    const tag = critical ? ' (CRÍTICO)' : '';
    const diceDetail = damage.notation;
    setExplainedRoll({
      label: `Daño: ${name}${tag}`,
      equation: `${res.detail} = ${res.total}`,
      outcome: [impact, diceDetail, critical && 'Dados duplicados por crítico'].filter(Boolean).join(' · '),
      tone: critical ? 'heal' : 'gold',
    });
    if (!roll?.manual) {
      addLog({
        kind: 'damage',
        label: `Daño${tag}: ${name}`,
        total: res.total,
        detail: `${diceDetail} · ${res.detail}`,
      });
    }
    toast(`Daño ${name}${tag}: ${res.total} (${diceDetail})`, critical ? 'heal' : 'gold');
  };

  const rollCheck = async (label, bonus, checkKind = 'ability', damageFormula = null, ability = null, skillKey = null, weapon = null) => {
    const { mode: effectiveMode, autoFail, cannotAct } = effectiveRollMode(
      char,
      checkKind,
      rollMode,
      ability,
      skillKey,
    );
    if (cannotAct) {
      toast(`${label}: no puedes realizar acciones mientras estés incapacitado`, 'danger');
      return;
    }
    const roll = await requestDiceRoll({
      title: label,
      attack: checkKind === 'attack',
      damage: checkKind === 'attack' ? damagePool(damageFormula) : null,
      mode: effectiveMode,
      dice: effectiveMode === 'normal' ? [20] : [20, 20],
    });
    if (!roll) return;
    const [r1, secondRoll] = roll.rolls;
    const r2 = effectiveMode === 'normal' ? r1 : secondRoll;
    const rolled = effectiveMode === 'adv' ? Math.max(r1, r2) : effectiveMode === 'dis' ? Math.min(r1, r2) : r1;
    const d20 = subclassDie(char, rolled, checkKind, ability);
    const total = effectiveD20Total(char, d20 + bonus);
    const exhaustionPenalty = exhaustionD20Penalty(char);
    if (checkKind === 'attack') {
      playSound(attackSound(weapon || { name: label }));
    }
    const isAttackCritical = checkKind === 'attack' && d20 >= attackCriticalMinimum(char, weapon);
    const isAttackFumble = checkKind === 'attack' && d20 === 1;
    announceMechanic(checkMechanic(checkKind));
    const modeTag = `${effectiveMode === 'adv' ? ' [Ventaja]' : effectiveMode === 'dis' ? ' [Desventaja]' : ''}${autoFail ? ' [Fallo automático]' : ''}`;
    const rollDetail = (effectiveMode === 'normal' ? String(rolled) : `${r1}/${r2}→${rolled}`) +
      (rolled !== d20 ? ' → 10 (Dragón)' : '');
    setSheetAdjustment({
      context: {
        kind: checkKind === 'ability' ? 'ability' : checkKind,
        self: true, mode: effectiveMode, allowUnconfirmedMiss: checkKind === 'attack',
        critical: isAttackCritical, fumble: isAttackFumble,
      }, total, label, natural: d20, guided: false, applied: [],
    });
    setExplainedRoll({
      label: `${label}${modeTag}`,
      equation: `d20: ${rollDetail} ${signed(bonus)}${exhaustionPenalty ? ` −${exhaustionPenalty} (agotamiento)` : ''} = ${total}`,
      outcome: isAttackCritical
        ? d20 + ' natural · crítico' + (d20 < 20 ? ' de Campeón' : '')
        : isAttackFumble
          ? '1 natural · pifia'
          : autoFail
            ? 'Fallo automático por condición'
            : checkKind !== 'attack' && (d20 === 20 || d20 === 1)
              ? `${d20} natural · sin éxito o fallo automático`
          : effectiveMode === 'adv'
            ? 'Ventaja: se conserva el dado más alto'
            : effectiveMode === 'dis'
              ? 'Desventaja: se conserva el dado más bajo'
              : 'Tirada normal',
      tone: isAttackCritical ? 'heal' : isAttackFumble || autoFail ? 'danger' : 'gold',
    });
    if (isAttackCritical) {
      toast(`${label}${modeTag}: ¡CRÍTICO NATURAL! (${total})`, 'heal');
    } else if (isAttackFumble) {
      toast(`${label}${modeTag}: ¡PIFIA! (${total})`, 'danger');
    } else {
      toast(`${label}${modeTag}: ${total} (d20: ${rollDetail}${signed(bonus)})${autoFail ? ' · fallo automático' : ''}`, autoFail ? 'danger' : 'gold');
    }
    if (!roll.manual) {
      addLog({
        kind: isAttackCritical ? 'crit' : isAttackFumble ? 'fumble' : 'normal',
        label: `${label}${modeTag}`,
        total,
        detail: `${rollDetail}${signed(bonus)}`,
      });
    }
    if (checkKind === 'attack' && damageFormula && !isAttackFumble && !autoFail) {
      await rollDamage(label, damageFormula, isAttackCritical, `Ataque ${total} (d20: ${rollDetail} ${signed(bonus)})`);
    }
  };

  const rollGuidedCheck = async (event) => {
    event.preventDefault();
    const skill = SKILLS.find((item) => item.key === guidedRoll.skill) || SKILLS[0];
    const bonus = guidedRoll.kind === 'skill'
      ? skillTotal(char, skill)
      : saveTotal(char, guidedRoll.ability);
    const checkKind = guidedRoll.kind === 'skill' ? 'ability' : 'save';
    const { mode: rolledMode, autoFail } = effectiveRollMode(
      char,
      checkKind,
      guidedRoll.mode,
      guidedRoll.kind === 'save' ? guidedRoll.ability : skill.attr,
      guidedRoll.kind === 'skill' ? skill.key : null,
    );
    let mode = rolledMode;
    let balanceOutcome = null;
    if (guidedBalance && guidedRoll.mode !== 'normal' && guidedBalanceAction) {
      balanceOutcome = resolveSubclassAction([char], char.id, {
        id: crypto.randomUUID(), key: guidedBalanceAction.key, rolls: [], mode: guidedRoll.mode,
      }, []);
      if (balanceOutcome.error) {
        toast(balanceOutcome.error, 'danger');
        return;
      }
      mode = 'normal';
    }
    const roll = await requestDiceRoll({
      title: guidedRoll.kind === 'skill' ? skill.name : `Salvación ${guidedRoll.ability.toUpperCase()}`,
      mode,
      dice: mode === 'normal' ? [20] : [20, 20],
    });
    if (!roll) return;
    if (balanceOutcome) {
      const updated = balanceOutcome.characters.find(entry => entry.id === char.id);
      update(current => current === char ? updated : current);
      setGuidedBalance(false);
    }
    const [first, secondRoll] = roll.rolls;
    const second = mode === 'normal' ? null : secondRoll;
    const rolled = second === null
      ? first
      : mode === 'adv'
        ? Math.max(first, second)
        : Math.min(first, second);
    const natural = subclassDie(char, rolled, checkKind, skill?.attr);
    const total = effectiveD20Total(char, natural + bonus);
    const exhaustionPenalty = exhaustionD20Penalty(char);
    const dc = Math.max(1, Number(guidedRoll.dc) || 10);
    const success = !autoFail && total >= dc;
    const label = guidedRoll.kind === 'skill' ? skill.name : `Salvación ${guidedRoll.ability.toUpperCase()}`;
    const dice = (second === null ? String(rolled) : `${first}/${second} → ${rolled}`) +
      (natural !== rolled ? ' → 10 (Dragón)' : '');
    announceMechanic(checkMechanic(checkKind));
    setGuidedRollResult({ label, dice, bonus, total, dc, success, autoFail, mode });
    setSheetAdjustment({
      context: { kind: checkKind, self: true, mode },
      total, label, natural, guided: true, dc, applied: [],
    });
    setExplainedRoll({
      label,
      equation: `d20: ${dice} ${signed(bonus)}${exhaustionPenalty ? ` −${exhaustionPenalty} (agotamiento)` : ''} = ${total}`,
      outcome: `${success ? 'Éxito' : autoFail ? 'Fallo automático por condición' : 'Fallo'} contra CD ${dc}`,
      tone: success ? 'heal' : 'gold',
    });
    if (!roll.manual) {
      addLog({
        kind: 'normal',
        label: `${label} vs CD ${dc}`,
        total,
        detail: `${dice}${signed(bonus)}`,
      });
    }
    toast(`${label}: ${total} vs CD ${dc} · ${success ? 'Éxito' : 'Fallo'}${autoFail ? ' automático' : ''}`, success ? 'heal' : 'danger');
  };

  const applySheetRollModifier = async (option) => {
    if (!sheetAdjustment || modifierBusy) return;
    const { action } = option;
    const plan = actionPlan(char, action, { count: 1 });
    if (plan.error) {
      toast(plan.error, 'danger');
      return;
    }
    setModifierBusy(true);
    try {
      const diceRoll = plan.dice.length
        ? await requestDiceRoll({ title: action.title, dice: plan.dice })
        : { rolls: [] };
      if (!diceRoll) return;
      const result = resolveSubclassAction([char], char.id, {
        id: crypto.randomUUID(), key: action.key, rolls: diceRoll.rolls,
        roll: sheetAdjustment.total, mode: sheetAdjustment.context.mode,
      }, []);
      if (result.error) {
        toast(result.error, 'danger');
        return;
      }
      const updated = result.characters.find(entry => entry.id === char.id);
      update(current => current === char ? updated : current);
      const modifier = result.modifier;
      if (!modifier) return;
      const newTotal = modifier.after;
      setSheetAdjustment(previous => previous ? {
        ...previous, total: newTotal, applied: [...(previous.applied || []), action.title],
      } : previous);
      if (sheetAdjustment.guided) {
        setGuidedRollResult(previous => previous ? {
          ...previous, total: newTotal, success: !previous.autoFail && newTotal >= previous.dc,
        } : previous);
      }
      addLog({ kind: 'normal', label: `${sheetAdjustment.label} · ${action.title}`,
        total: newTotal, detail: `${signed(modifier.delta)} desde ${modifier.before}` });
      toast(`${action.title}: ${signed(modifier.delta)} → ${newTotal}`, 'gold');
    } finally {
      setModifierBusy(false);
    }
  };

  const rollDie = async (sides) => {
    const roll = await requestDiceRoll({ title: `Dado d${sides}`, dice: [sides] });
    if (!roll) return;
    const [value] = roll.rolls;
    setExplainedRoll({
      label: `Dado d${sides}`,
      equation: `1d${sides} = ${value}`,
      outcome: 'Resultado del dado',
      tone: 'gold',
    });
    if (!roll.manual) {
      addLog({
        kind: sides === 20 && value === 20 ? 'crit' : sides === 20 && value === 1 ? 'fumble' : 'normal',
        label: `Dado d${sides}`,
        total: value,
        detail: `1d${sides}`,
      });
    }
    toast(
      `d${sides}: ${value}`,
      sides === 20 && value === 20 ? 'heal' : sides === 20 && value === 1 ? 'danger' : 'gold',
    );
  };

  const modifyHp = (mode, mult = 1) => {
    const raw = Number(delta);
    if (!Number.isInteger(raw) || raw < 1 || raw > 999) {
      toast('Escribe una cantidad entera entre 1 y 999 PG.', 'danger');
      return;
    }
    const amount = Math.floor(raw * mult);
    if (!amount) return toast('La resistencia reduce el daño a 0 PG.', 'gold');
    if (char.dead || char.deathSaves?.dead) {
      toast('El personaje ha muerto. Consulta con el DM antes de modificar sus PG.', 'danger');
      return;
    }
    const damageResult = mode === 'damage' ? applyCharacterDamage(char, amount) : null;
    const after = damageResult?.character ?? healCharacter(char, amount);
    if (after === char) return toast('Ya tienes todos los PG.', 'gold');
    if (!update(c => c === char ? after : mode === 'damage'
      ? applyCharacterDamage(c, amount).character : healCharacter(c, amount))) return;
    const undo = {
      label: 'Deshacer',
      onClick: () => update(c => undoHpChange(c, char, after)),
    };
    if (mode === 'damage') {
      const concSpell = char.concentration;
      const lost = displayedCurrentHp - damageResult.current;
      const summary = [
        lost ? `−${lost} PG` : '',
        damageResult.wardAbsorbed ? `Protección arcana absorbió ${damageResult.wardAbsorbed}` : '',
        damageResult.absorbed ? `−${damageResult.absorbed} PG temporales` : '',
        damageResult.dead ? 'El personaje ha muerto' : displayedCurrentHp === 0
          ? `Fallos contra muerte ${after.deathSaves.fail}/3` : '',
      ].filter(Boolean).join(' · ');
      triggerFlash('damage');
      if (!damageResult.damage) return toast(summary, 'gold', undo);
      if (concSpell) announceMechanic('concentration');
      if (concSpell && damageResult.current === 0) {
        toast(`${summary} · Pierdes la concentración en ${concSpell}`, 'danger', undo);
      } else if (concSpell) {
        const dc = Math.max(10, Math.floor(damageResult.damage / 2));
        const conSaveBonus = saveTotal(char, 'con');
        toast(`${summary} · Concentración CD ${dc}`, 'danger', [
          undo,
          {
            label: `Tirar CON (CD ${dc})`,
            onClick: async () => {
              const hasWarCaster = (char.traits || []).some((t) =>
                /Conjurador de Guerra|Lanzador en combate/.test(t.name),
              );
              const { mode } = effectiveRollMode(char, 'save', hasWarCaster ? 'adv' : 'normal', 'con');
              const roll = await requestDiceRoll({
                title: `Concentración (${concSpell})`,
                mode,
                dice: mode === 'normal' ? [20] : [20, 20],
              });
              if (!roll) return;
              const [first, secondRoll] = roll.rolls;
              const second = mode === 'normal' ? null : secondRoll;
              const rolled = second === null
                ? first
                : mode === 'adv' ? Math.max(first, second) : Math.min(first, second);
              const finalDie = subclassDie(char, rolled, 'concentration');
              const total = effectiveD20Total(char, finalDie + conSaveBonus);
              const ok = total >= dc;
              if (!roll.manual) {
                addLog({
                  kind: 'normal',
                  label: `Concentración (${concSpell})${hasWarCaster ? ' [Ventaja]' : ''}`,
                  total,
                  detail: `${finalDie}${signed(conSaveBonus)} vs CD ${dc}`,
                });
              }
              if (!ok) {
                update(c => c.concentration === concSpell && c.concentrationId === char.concentrationId
                  ? endConcentration(c) : c);
                toast(`Fallo (${total} vs CD ${dc}): Concentración perdida`, 'danger');
              } else {
                toast(
                  `Éxito (${total} vs CD ${dc}): Mantienes ${concSpell}${hasWarCaster ? ' (Conjurador)' : ''}`,
                  'heal',
                );
              }
            },
          },
        ]);
      } else {
        toast(summary, 'danger', undo);
      }
    } else {
      playSound('heal');
      triggerFlash('heal');
      const healed = after.hp.current - displayedCurrentHp;
      toast(`+${healed} PG curados`, 'heal', undo);
    }
  };

  const rollDeathSave = async () => {
    const roll = await requestDiceRoll({ title: 'Salvación contra muerte', dice: [20] });
    if (!roll) return;
    const [natural] = roll.rolls;
    const result = resolveDeathSave(char, natural);
    if (result.result === 'ignored') {
      toast('No se tira: el personaje ya está estable o muerto', 'gold');
      return;
    }
    if (!update(c => resolveDeathSave(c, natural).character)) return;
    announceMechanic('death-save');
    if (!roll.manual) {
      addLog({
        kind: result.result === 'dead' ? 'fumble' : result.result === 'revived' ? 'crit' : 'normal',
        label: 'Salvación contra muerte',
        total: result.total,
        detail: `d20: ${natural}${result.total !== natural ? ` −${exhaustionD20Penalty(char)} por agotamiento` : ''} = ${result.total} · Éxitos ${result.character.deathSaves.ok}/3 · Fallos ${result.character.deathSaves.fail}/3 · ${result.character.hp.current} PG`,
      });
    }
    if (result.result === 'revived') {
      recordDeed(char.id, { type: 'great', label: 'Volvió en sí con un 20 natural' });
    }
    const messages = {
      revived: '20 natural: recuperas 1 PG y vuelves en ti',
      'critical-failure': `1 natural: dos fallos (${result.character.deathSaves.fail}/3)`,
      failure: `Fallo (${result.character.deathSaves.fail}/3)`,
      success: `Éxito (${result.character.deathSaves.ok}/3)`,
      stable: 'Tres éxitos: quedas estable a 0 PG',
      dead: 'Tres fallos: el personaje ha muerto',
    };
    const tone = ['dead', 'critical-failure', 'failure'].includes(result.result) ? 'danger' : 'heal';
    toast(messages[result.result], tone);
  };

  const performRest = (type) => {
    if (!canStartRest(char)) return toast('Necesitas al menos 1 PG para iniciar un descanso.', 'gold');
    if (!update((c) => applyRest(c, type))) return;
    if (type === 'long' && applyRest(char, type).hp.current > char.hp.current) playSound('heal');
    announceMechanic(type === 'short' ? 'short-rest' : 'long-rest');
    announceRest(type);
    if (type === 'short') {
      toast('Descanso corto completado. Para recuperar PG, pulsa «Gastar dado» en Combate.', 'gold');
    } else {
      triggerFlash('heal');
      toast('Descanso largo completado. Se restauran los recursos y termina la concentración.', 'heal');
    }
  };

  const cycleSkill = (key) =>
    update((c) => ({
      ...c,
      skills: { ...c.skills, [key]: ((c.skills?.[key] || 0) + 1) % 3 },
    }));

  const toggleInspiration = () =>
    update((c) => ({ ...c, inspiration: !c.inspiration }));

  const toggleCondition = (condition) => {
    const accepted = update((c) => {
      const current = activeCharacterConditions(c);
      const removing = current.includes(condition);
      const next = removing
        ? current.filter((item) => item !== condition)
        : [...current, condition];
      const losesConcentration = !removing &&
        ['Incapacitado', 'Paralizado', 'Petrificado', 'Aturdido', 'Inconsciente'].includes(condition);
      const changed = { ...c, conditions: next };
      return losesConcentration || (removing && condition === 'Concentración')
        ? endConcentration(changed) : changed;
    });
    if (accepted && !activeCharacterConditions(char).includes(condition)) {
      announceMechanic(condition === 'Concentración' ? 'concentration' : 'conditions');
    }
    return accepted;
  };

  const toggleSlot = (level, idx) =>
    update((c) => {
      if (level === 'pact') {
        const arr = [...characterPactSlots(c)];
        arr[idx] = !arr[idx];
        return { ...c, slots: characterSpellSlots(c), pactSlots: arr };
      }
      const arr = [...(characterSpellSlots(c)[level] || [])];
      arr[idx] = !arr[idx];
      return { ...c, slots: { ...characterSpellSlots(c), [level]: arr } };
    });

  const openAttackModal = (index = null) => {
    if (index === null) {
      setEditingIndex(null);
      setForm({ name: '', bonus: 7, bonusSource: 'fixed', dmg: '1d6+4', type: 'Perforante' });
    } else {
      const atk = char.attacks[index];
      setEditingIndex(index);
      setForm({
        name: atk.name,
        bonus: getAttackBonus(char, atk),
        bonusSource: atk.bonusSource === 'spell' ? 'spell' : 'fixed',
        dmg: atk.dmg,
        type: atk.type,
      });
    }
    setModalOpen(true);
  };

  const saveAttack = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;
    const attack = {
      name,
      bonus: parseInt(form.bonus, 10) || 0,
      bonusSource: form.bonusSource,
      dmg: form.dmg.trim() || '1d6',
      type: form.type.trim() || '—',
    };
    update((c) => {
      const list = [...(c.attacks || [])];
      if (editingIndex === null) list.push(attack);
      else list[editingIndex] = attack;
      return { ...c, attacks: list };
    });
    setModalOpen(false);
    setEditingIndex(null);
    setForm({ name: '', bonus: 7, bonusSource: 'fixed', dmg: '1d6+4', type: 'Perforante' });
    toast(
      editingIndex === null ? `Ataque añadido: ${name}` : `Ataque actualizado: ${name}`,
      'gold',
    );
  };

  const deleteAttack = (index) => {
    const removed = attacks[index];
    update((c) => ({ ...c, attacks: c.attacks.filter((_, i) => i !== index) }));
    toast(`Ataque eliminado: ${removed?.name || ''}`, 'danger', removed ? {
      label: 'Deshacer',
      onClick: () => update((c) => {
        const list = [...(c.attacks || [])];
        list.splice(index, 0, removed);
        return { ...c, attacks: list };
      }),
    } : null);
  };

  const addItem = (e) => {
    e.preventDefault();
    const name = itemForm.name.trim();
    if (!name) return;
    const weight = Math.max(0, Number(itemForm.weight) || 0);
    const quantity = Math.max(1, Math.floor(Number(itemForm.quantity) || 1));
    const newItem = {
      name,
      weight,
      quantity,
      ...(itemForm.category ? { category: itemForm.category } : {}),
      ...(itemForm.slot ? { slot: itemForm.slot } : {}),
      rarity: itemForm.rarity || 'comun',
      ...(itemForm.consumable || itemForm.category === 'consumable' ? { consumable: true } : {}),
      ...(itemForm.notes?.trim() ? { notes: itemForm.notes.trim() } : {}),
      ...(itemForm.maxUses ? { maxUses: itemForm.maxUses, uses: itemForm.maxUses } : {}),
    };
    update((c) => ({ ...c, inventory: [...(c.inventory || []), newItem] }));
    setItemForm({ name: '', weight: 1, quantity: 1, category: '', slot: '', rarity: 'comun' });
    toast(`Objeto añadido: ${name}`, 'gold');
  };

  const updateItemMeta = (index, patch) => {
    update((c) => ({
      ...c,
      inventory: (c.inventory || []).map((item, i) => {
        if (i !== index) return item;
        const next = { ...item, ...patch };
        if (patch.category === 'consumable') next.consumable = true;
        if (patch.slot === '') delete next.slot;
        if (patch.category === '') delete next.category;
        return next;
      }),
    }));
  };

  const removeItem = (index) => {
    const removed = (char.inventory || [])[index];
    update((c) => ({ ...c, inventory: c.inventory.filter((_, i) => i !== index) }));
    if (removed) {
      const note = removed.attuned ? ' (estaba sintonizado)' : removed.equipped ? ' (estaba equipado)' : '';
      toast(`Objeto eliminado: ${removed.name}${note}`, 'danger', {
        label: 'Deshacer',
        onClick: () => update((c) => {
          const list = [...(c.inventory || [])];
          list.splice(index, 0, removed);
          return { ...c, inventory: list };
        }),
      });
    }
  };

  const toggleEquip = (index, confirmed = false) => {
    const targetItem = (char.inventory || [])[index];
    if (!targetItem) return;
    if (!targetItem.equipped && !canEquipItem(targetItem)) {
      toast('Los consumibles no se equipan. Cambia su categoría o ranura si quieres equiparlo.', 'gold');
      return;
    }
    const change = equipmentChange(char.inventory || [], index);
    if (!change) return;
    const { next: nextInv, replaced } = change;
    if (replaced.length && !confirmed) {
      setEquipPrompt({ id: char.id, index, inventory: char.inventory, replaced });
      return;
    }
    const oldAc = computeArmorAc(char);
    const autoAc = computeArmorAc({ ...char, inventory: nextInv })
      ?? (oldAc !== null && oldAc === char.ac ? 10 + mod(char.stats?.des ?? 10) : null);
    const changed = update((c) => ({
      ...c,
      inventory: nextInv,
      ac: autoAc !== null ? autoAc : c.ac,
    }));
    if (changed && autoAc !== null && autoAc !== char.ac) {
      toast(`CA actualizada a ${autoAc} según equipo`, 'gold');
    }
  };

  const adjustTraitUses = (index, deltaUses) =>
    update((c) => ({
      ...c,
      traits: (c.traits || []).map((t, i) => {
        if (i !== index) return t;
        const max = t.maxUses || 1;
        const cur = t.uses ?? max;
        return { ...t, uses: Math.max(0, Math.min(max, cur + deltaUses)) };
      }),
    }));

  const enableTraitUses = (index) =>
    update((c) => ({
      ...c,
      traits: (c.traits || []).map((t, i) =>
        i === index ? { ...t, maxUses: 1, uses: 1, resetOn: 'long' } : t,
      ),
    }));

  const attunedCount = (char.inventory || []).filter((item) => item.attuned).length;

  const toggleAttune = (index) => {
    const item = (char.inventory || [])[index];
    if (!item) return;
    if (!item.attuned && attunedCount >= 3) {
      toast('Máximo 3 objetos sintonizados (regla D&D 5e)', 'danger');
      return;
    }
    update((c) => ({
      ...c,
      inventory: c.inventory.map((it, i) =>
        i === index ? { ...it, attuned: !it.attuned } : it,
      ),
    }));
  };

  const copySummary = async () => {
    const text = formatCharacterSummary(char);
    try {
      await navigator.clipboard.writeText(text);
      toast('Resumen copiado al portapapeles', 'heal');
    } catch {
      toast('No se pudo copiar al portapapeles', 'danger');
    }
  };

  const rollCustomFormula = async (e) => {
    e.preventDefault();
    const diceSides = diceSidesForFormula(formulaInput);
    if (!diceSides) {
      toast('Fórmula inválida (ej. 2d6+4 o 1d20+1d4)', 'danger');
      return;
    }
    const roll = diceSides.length
      ? await requestDiceRoll({ title: `Fórmula: ${formulaInput}`, dice: diceSides })
      : null;
    if (diceSides.length && !roll) return;
    const res = parseAndRollFormula(formulaInput, false, roll?.rolls || null);
    if (!res) {
      toast('No se pudo resolver el resultado de los dados', 'danger');
      return;
    }
    setExplainedRoll({
      label: `Fórmula ${formulaInput}`,
      equation: `${res.detail} = ${res.total}`,
      outcome: 'Resultado de la tirada',
      tone: 'gold',
    });
    if (!roll?.manual) {
      addLog({ kind: 'normal', label: `Fórmula ${formulaInput}`, total: res.total, detail: res.detail });
    }
    toast(`${formulaInput}: ${res.total} (${res.detail})`, 'gold');
  };

  const setItemWeight = (index, value) =>
    update((c) => ({
      ...c,
      inventory: c.inventory.map((item, i) =>
        i === index ? { ...item, weight: Math.max(0, Number(value) || 0) } : item,
      ),
    }));

  const setItemQuantity = (index, value) =>
    update((c) => ({
      ...c,
      inventory: c.inventory.map((item, i) =>
        i === index
          ? { ...item, quantity: Math.max(1, Math.floor(Number(value) || 1)) }
          : item,
      ),
    }));

  const toggleSaveProf = (key) =>
    update((c) => ({
      ...c,
      savesProf: { ...c.savesProf, [key]: !c.savesProf?.[key] },
    }));

  const spendHitDie = async () => {
    if (char.dead) {
      toast('Un personaje muerto no puede gastar dados de golpe', 'danger');
      return;
    }
    if (char.hp.current>=effectiveMaxHp(char)) return toast('Ya tienes todos los PG.','gold');
    const sides = Number(chosenDieSides);
    if (!(remainingDiceByType[sides] > 0)) {
      toast(`No quedan dados de golpe d${sides}: descansa para recuperarlos`, 'danger');
      return;
    }
    const dieRoll = await requestDiceRoll({ title: `Dado de golpe d${sides}`, dice: [sides] });
    if (!dieRoll) return;
    const [value] = dieRoll.rolls;
    const heal = spendCampDie(char,sides,value).hp.current-char.hp.current;
    if (!update(c => spendCampDie(c, sides, value))) return;
    if (heal > 0) playSound('heal');
    triggerFlash('heal');
    toast(`Dado de golpe: +${heal} PG (d${sides}: ${value})`, 'heal');
  };

  const { exp: currentExp, max: isMaxLevel, goal: nextLevelXp } = rewardProgress(char, 0);
  const milestones = campaignState.progression === 'milestones';
  const canLevelUp = canAdvance(char, milestones);
  const nextLvl = Number(char.level) + 1;
  const preview = levelUpForm && previewLevel(char, levelUpForm, milestones);

  const levelUp = () => {
    if (isMaxLevel) {
      toast('Nivel máximo alcanzado (20)', 'gold');
      return;
    }
    if (!canLevelUp) {
      toast(
        milestones ? 'Espera a que el DM otorgue un hito.' : `Necesitas ${nextLevelXp.toLocaleString('es-ES')} PX para subir a nivel ${nextLvl}`,
        'danger',
      );
      return;
    }
    setLevelUpForm(levelForm(char));
  };

  const rollLevelUpHitDie = async (sides) => {
    const roll = await requestDiceRoll({ title: `Dado de golpe de nivel d${sides}`, dice: [sides] });
    if (!roll) return null;
    return roll.rolls[0];
  };

  const confirmLevelUp = (e) => {
    e.preventDefault();
    if (!preview?.next) return;
    const accepted = update(c => c === char ? preview.next : previewLevel(c, levelUpForm, milestones).next || c);
    if (!accepted) return;
    announceMechanic('level-up');
    recordDeed(char.id, { type: 'great', label: `Alcanzó el nivel ${nextLvl}` });
    setLevelUpForm(null);
    setPromotion(preview.promotion);
    playSound('celebrate');
  };


  const addExp = (amount) => update((c) => ({ ...c, exp: getCharExp(c) + amount }));

  const setStat = (key, value) =>
    update((c) => ({ ...c, stats: { ...c.stats, [key]: value } }));

  const setHpField = (field, value) =>
    update((c) => ({ ...c, hp: { ...c.hp, [field]: value } }));

  const balancePc = coinTotalPc(char.coins);
  const spendPreview = previewCoinTransaction({
    coins: char.coins,
    amount: spendForm.amount,
    unit: spendForm.unit,
  });
  const setCoin = (key, value) => {
    const coins = { ...char.coins, [key]: value };
    if (coinTotalPc(coins) === null) {
      toast('Introduce una cantidad entera de monedas válida.', 'danger');
      return;
    }
    update((c) => ({ ...c, coins: { ...c.coins, [key]: value } }));
  };

  const consolidateCoins = () => {
    if (balancePc === null) return;
    if (!update((c) => ({ ...c, coins: consolidateToGold(c.coins) ?? c.coins }))) return;
    playSound('coins');
    toast('Bolsa convertida a oro, con el resto en plata y cobre.', 'gold');
  };

  const handleSpendCoins = (e) => {
    e.preventDefault();
    const preview = previewCoinTransaction({
      coins: char.coins,
      amount: spendForm.amount,
      unit: spendForm.unit,
    });
    if (!preview.valid) {
      toast(preview.error, 'danger');
      return;
    }
    setPendingSpend(preview);
  };

  const confirmSpendCoins = () => {
    if (!pendingSpend) return;
    const { amount, unit } = pendingSpend;
    let applied = false;
    const ok = update((c) => {
      const nextCoins = spendCoins(c.coins, amount, unit);
      if (!nextCoins) return c;
      applied = true;
      return { ...c, coins: nextCoins };
    });
    setPendingSpend(null);
    if (!ok || !applied) {
      toast('No tienes suficientes monedas para ese gasto; revisa el saldo actual.', 'danger');
      return;
    }
    playSound('coins');
    toast(`Gastado: ${amount} ${unit.toUpperCase()}`, 'gold');
  };

  const adjustItemUses = (index, deltaUses) =>
    update((c) => ({
      ...c,
      inventory: (c.inventory || []).map((item, i) => {
        if (i !== index) return item;
        const max = item.maxUses || 1;
        const cur = item.uses ?? max;
        return { ...item, uses: Math.max(0, Math.min(max, cur + deltaUses)) };
      }),
    }));

  const toggleConsumable = (index) =>
    update((c) => ({
      ...c,
      inventory: (c.inventory || []).map((item, itemIndex) => itemIndex === index
        ? { ...item, consumable: !item.consumable }
        : item),
    }));

  const handleInventoryUse = (index) => {
    const result = consumeInventoryItem(char.inventory, index);
    if (result.status === 'missing') return;
    if (result.status === 'not-consumable') {
      toast(`Marca ${result.name || 'este objeto'} como consumible desde el inventario para poder usarlo aquí.`, 'danger');
      return;
    }
    if (result.status === 'depleted') {
      toast(`No quedan cargas de ${result.name || 'este objeto'}.`, 'danger');
      return;
    }
    if (!update((c) => ({ ...c, inventory: result.nextInventory }))) return;
    announceMechanic('item-use');
    toast(`Usaste ${result.name}${result.remaining ? ` · quedan ${result.remaining}` : ''}`, 'gold', {
      label: 'Deshacer',
      onClick: () => update((c) => ({
        ...c,
        inventory: undoInventoryItemUse(c.inventory, result.undo),
      })),
    });
  };

  const enableItemUses = (index) =>
    update((c) => ({
      ...c,
      inventory: (c.inventory || []).map((item, i) =>
        i === index ? { ...item, maxUses: 3, uses: 3 } : item,
      ),
    }));

  const attacks = (char.attacks || []).map((attack) => ({
    ...attack,
    dmg: attackDamage(char, null, attack).formula,
    displayBonus: getAttackBonus(char, attack),
  }));
  const { liveTable, combatSession } = campaignState;
  const combatant = liveTable?.combatants?.find(entry => entry.characterId === char.id);
  const inCombat = !!(combatant && combatSession);
  const canOpenAttack = inCombat && liveTable.activeCharacterId === char.id &&
    combatSession.mode !== 'manual' && remainingAttacks(char, combatant) > 0 && visibleTargets(liveTable).enemies.length > 0 &&
    tableSelection.presentCharacters.some(hero => hero.id === char.id);
  const openAttack = index => {
    tableSelection.selectCharacter(char.id);
    navigate('/mesa#acciones', { state: { attack: {
      session: combatSession.id, turn: liveTable.turnId, round: liveTable.round,
      hero: char.id, index, name: attacks[index].name,
    } } });
  };
  const quickUseItems = (char.inventory || [])
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.consumable || Number(item.maxUses) > 0);
  const quickSkillKeys = quickSkillsState.key === quickSkillsKey
    ? quickSkillsState.value
    : QUICK_SKILL_KEYS;
  const characterConditions = activeCharacterConditions(char);
  const activeConditions = characterConditions.filter(condition => condition !== 'Concentración' || !char.concentration);
  const quickStatusCount = activeConditions.length
    + Number(Boolean(char.concentration))
    + Number(Number(char.exhaustion) > 0)
    + Number(Boolean(armorEffects.nonProficient))
    + Number(armorEffects.speedPenalty > 0);
  const toggleQuickSkill = (skillKey) => {
    setQuickSkillsState((current) => {
      const selected = current.key === quickSkillsKey ? current.value : QUICK_SKILL_KEYS;
      const next = selected.includes(skillKey)
        ? selected.length > 1 ? selected.filter((key) => key !== skillKey) : selected
        : selected.length < MAX_QUICK_SKILLS ? [...selected, skillKey] : selected;
      return { key: quickSkillsKey, value: next };
    });
  };
  const toggleReadingMode = () => {
    const next = !readingMode;
    setReadingMode(next);
    if (next) {
      setQuickTurnOpen(true);
      setTrayOpen(window.matchMedia('(min-width: 960px)').matches);
    }
  };
  const showMagic = hasGrimoire(char);
  // La pestaña se recuerda entre fichas: sin magia, volvemos a Combate.
  const activeTab = tab === 'magia' && !showMagic ? 'combate' : tab;
  const sheetSectionVisibility = (section) =>
    activeTab === section ? 'flex' : 'hidden';
  const spellSlots = characterSpellSlots(char);
  const pactSlots = characterPactSlots(char);
  const slotLevels = [
    ...Object.keys(spellSlots),
    ...(char.pactLevel && pactSlots.length ? ['pact'] : []),
  ];
  const magicAbility = castingAbility(char);
  const castingMod = castingModifier(char);
  const pactLevel = char.pactLevel;
  const pactSlotKey = 'pact';

  const tierLabel = (lvl) =>
    lvl === pactSlotKey ? `Pacto (Nv. ${pactLevel})` : `Nivel ${lvl}`;

  const renderSkillRows = (skills) =>
    skills.map((sk) => {
      const value = char.skills?.[sk.key] || 0;
      const total = skillTotal(char, sk);
      return (
        <div key={sk.key} className="py-1.5 flex items-center justify-between gap-sm">
          <div className="flex items-center gap-sm min-w-0">
            <button
              onClick={() => cycleSkill(sk.key)}
              aria-label={`Cambiar competencia de ${sk.name}`}
              className="p-1 rounded hover:bg-surface-hover shrink-0"
            >
              <span className={`${profClass(value)} block`} />
            </button>
            <span
              className={`text-body-sm truncate ${
                value > 0 ? 'text-text-primary font-medium' : 'text-text-secondary'
              }`}
            >
              {sk.name}
            </span>
            <span className="text-label-sm text-text-secondary shrink-0 uppercase">
              {sk.attr}
            </span>
          </div>
          <button
            onClick={() => rollCheck(sk.name, total, 'ability', null, sk.attr, sk.key)}
            className={`roll-pill inline-flex items-center gap-xs px-sm py-0.5 rounded-full bg-surface-2 border text-label-sm font-semibold tabular-data shrink-0 ${
              value > 0
                ? 'border-accent-gold/40 text-accent-gold'
                : 'border-outline/40 text-text-primary'
            }`}
          >
            <span>{signed(total)}</span>
            <Icon name="casino" size={12} className="opacity-75" />
          </button>
        </div>
      );
    });


  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      {/* Header */}
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-md py-sm sm:px-lg sm:py-md flex flex-wrap items-center justify-between gap-sm sm:gap-md">
          <div className="flex items-center gap-sm min-w-0 text-left">
            <button type="button" onClick={goBack} aria-label="Volver" title="Volver" className="flex shrink-0 items-center gap-sm">
              <Icon name="arrow_back" className="text-accent-gold" />
            <div className={`portrait-state-host ${portraitStates.map((state) => `has-state-${state.id}`).join(' ')} relative w-14 h-14 md:w-16 md:h-16 rounded-xl overflow-hidden border-ornate shrink-0 bg-surface-2 flex items-center justify-center text-accent-gold`}>
              <Icon name={char.icon || 'shield_person'} size={24} className="absolute" />
              {char.portrait && (
                <img
                  src={char.portrait}
                  alt={`Retrato de ${char.name}`}
                  className="portrait-image relative w-full h-full object-cover"
                  style={portraitFocusStyle(char.portraitFocus)}
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              )}
              <PortraitStateOverlay states={portraitStates} />
              <ClassFrame hero={char} />
            </div>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-sm flex-wrap">
                <h1 className="fantasy-title epic-heading font-display text-title-lg text-text-primary truncate sm:text-headline-lg">
                  {char.name}
                </h1>
                <button type="button" onClick={() => navigate('#progreso')}
                  aria-label={`Nivel ${char.level}. Ver progreso`}
                  className="inline-flex min-h-11 items-center gap-1 rounded-full px-sm text-label-sm tabular-data text-accent-gold hover:bg-surface-2">
                  Nivel {char.level} <Icon name="expand_more" size={16} />
                </button>
                {characterConditions.length > 0 && (
                  <span className="px-sm py-xs rounded-full bg-semantic-warning/20 border border-semantic-warning text-semantic-warning text-label-sm font-semibold">
                    Estados ({characterConditions.length})
                  </span>
                )}
              </div>
              <p className="text-body-sm text-text-secondary truncate">
                {char.classLine}
                {char.alignment ? ` · ${char.alignment}` : ''}
              </p>
            </div>
          </div>

          <div
            role="status"
            aria-live="polite"
            title={saveStatus.detail}
            className={`inline-flex min-h-9 max-w-full items-center gap-xs rounded-full border px-sm py-1 text-label-sm font-semibold ${saveStatus.tone}`}
          >
            <Icon name={saveStatus.icon} size={15} className="shrink-0" />
            <span className="truncate">{saveStatus.label}</span>
          </div>

          <div className="flex items-center gap-sm flex-wrap">
            {canLevelUp && (
              <button type="button" onClick={levelUp} className="promotion-ready">
                <Icon name="upgrade" size={20} /> Subir a nivel {nextLvl}
              </button>
            )}
            <button
              type="button"
              onClick={() => setQuickTurnOpen((open) => !open)}
              aria-expanded={quickTurnOpen}
              className="inline-flex min-h-11 items-center gap-xs rounded bg-accent-gold px-md text-label-lg font-semibold text-on-accent-gold hover:brightness-110"
            >
              <Icon name="bolt" size={16} />
              Turno rápido
            </button>
            <details className="sheet-tools relative" onBlur={e => {
              if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false;
            }} onKeyDown={e => {
              if (e.key === 'Escape') {
                e.currentTarget.open = false;
                e.currentTarget.querySelector('summary').focus();
              }
            }} onClick={e => {
              if (e.target.closest('button')) e.currentTarget.open = false;
            }}>
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-xs rounded border-subtle bg-surface-2 px-sm text-label-sm">
                <Icon name="tune" /> Opciones <Icon name="expand_more" size={16}/>
              </summary>
              <div className="absolute right-0 top-full z-40 mt-xs flex max-h-[55dvh] w-56 max-w-[80vw] flex-col gap-xs overflow-y-auto rounded-lg border-subtle bg-surface-1 p-sm shadow-xl">
                {!readingMode && <BeginnerModeToggle showLabel />}
                <button
                  type="button"
                  onClick={toggleReadingMode}
                  aria-pressed={readingMode}
                  className={`inline-flex min-h-11 items-center gap-xs rounded px-md text-label-sm font-semibold ${
                    readingMode ? 'bg-semantic-magic/20 text-semantic-magic' : 'bg-surface-2 text-text-secondary'
                  }`}
                >
                  <Icon name={readingMode ? 'visibility_off' : 'menu_book'} size={16} />
                  {readingMode ? 'Salir de lectura' : 'Modo lectura'}
                </button>
                {!readingMode && <>
                  <button
                    onClick={() => navigate(activeCampaign?.role === 'member' ? '/mesa' : '/combate')}
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="swords" size={16} className="text-accent-gold" /> Combate
                  </button>
                  {hasGrimoire(char) && (
                    <button
                      onClick={() => navigate(`/grimorio/${char.id}`)}
                      className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                    >
                      <Icon name="auto_stories" size={16} className="text-semantic-magic" /> Grimorio
                    </button>
                  )}
                  <button
                    onClick={() => openRulesFor('')}
                    aria-label="Compendio de reglas 5e"
                    title="Compendio rápido D&D 5e"
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="menu_book" size={18} /> Reglas
                  </button>
                  <button
                    onClick={copySummary}
                    aria-label="Copiar resumen"
                    title="Copiar statblock al portapapeles"
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="content_copy" size={18} /> Copiar resumen
                  </button>
                  <button
                    onClick={() => window.print()}
                    aria-label="Imprimir hoja"
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="print" size={18} /> Imprimir hoja
                  </button>
                  {activeCampaign?.role !== 'member' && <button
                    onClick={() => setDeleteOpen(true)}
                    aria-label="Eliminar personaje"
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-semantic-danger"
                  >
                    <Icon name="delete" size={18} /> Eliminar personaje
                  </button>}
                  <button
                    onClick={() => performRest('short')}
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="hourglass_bottom" size={16} className="text-accent-gold" /> Descanso Corto
                  </button>
                  <button
                    onClick={() => performRest('long')}
                    className="inline-flex min-h-11 items-center gap-sm rounded px-sm text-left text-label-sm hover:bg-surface-hover text-text-primary"
                  >
                    <Icon name="bedtime" size={16} /> Descanso Largo
                  </button>
                </>}
              </div>
            </details>
            <div className="hidden sm:flex items-center gap-sm px-md py-xs rounded bg-surface-2 border-subtle">
              <span className="text-label-sm text-text-secondary uppercase">Competencia</span>
              <span className="text-label-lg text-accent-gold font-bold tabular-data">+{prof}</span>
            </div>
          </div>
        </div>

        <nav aria-label="Secciones de hoja" className="border-t border-outline/30 bg-surface-1/95">
          <div className={`mx-auto grid max-w-5xl ${showMagic ? 'grid-cols-4' : 'grid-cols-3'} gap-xs px-sm py-xs lg:px-lg`}>
            {[
              ['atributos', 'Atributos', 'person'],
              ['combate', 'Combate', 'swords'],
              ['magia', 'Magia', 'auto_stories'],
              ['equipo', 'Equipo', 'inventory_2'],
            ].filter(([key]) => key !== 'magia' || showMagic).map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                aria-pressed={activeTab === key}
                className={`inline-flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-md px-1 py-xs text-label-sm font-semibold leading-none transition-colors sm:flex-row sm:gap-xs sm:py-sm ${
                  activeTab === key
                    ? 'bg-surface-2 text-accent-gold border border-accent-gold/40'
                    : 'text-text-secondary hover:text-text-primary'
                }`}
                >
                  <Icon name={icon} size={17} className="shrink-0" />
                  <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
        </nav>
      </header>

      <main className="sheet-page-content max-w-5xl mx-auto px-lg py-lg pb-36 page-enter">
        <section className="sheet-print-header" aria-label="Identificación del personaje">
          <h1>{char.name || 'Personaje'}</h1>
          <p>{char.classLine || char.shortClass || 'Clase sin indicar'} · Nivel {char.level || 1}</p>
          <dl>
            <div><dt>Especie / raza</dt><dd>{char.race || '—'}</dd></div>
            <div><dt>Trasfondo</dt><dd>{char.background || char.backgroundName || '—'}</dd></div>
            <div><dt>Jugador/a</dt><dd>________________</dd></div>
            <div><dt>Alineamiento</dt><dd>{char.alignment || '—'}</dd></div>
            <div><dt>Experiencia</dt><dd>{Number(currentExp || 0).toLocaleString('es-ES')} PX</dd></div>
          </dl>
        </section>
        <SubclassRecovery char={char} update={update} />
        {!readingMode && <PlayGuide topic="sheet"/>}
        {explainedRoll && (
          <aside
            role="status"
            aria-live="polite"
            className={`mb-md rounded-lg border p-md ${
              explainedRoll.tone === 'heal'
                ? 'border-semantic-hp/40 bg-semantic-hp/10'
                : explainedRoll.tone === 'danger'
                  ? 'border-semantic-danger/40 bg-semantic-danger/10'
                  : 'border-accent-gold/40 bg-surface-1'
            }`}
          >
            <div className="flex items-start justify-between gap-sm">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <h2 className="text-label-lg font-semibold text-text-primary">{explainedRoll.label}</h2>
                <p className="mt-xs text-body-md font-semibold text-accent-gold tabular-data">
                  {explainedRoll.equation}
                </p>
                <p className="mt-xs text-label-sm text-text-secondary">{explainedRoll.outcome}</p>
              </div>
              <button
                type="button"
                onClick={() => setExplainedRoll(null)}
                aria-label="Cerrar resultado de tirada"
                className="min-h-11 min-w-11 rounded bg-surface-2 text-text-secondary"
              >
                ×
              </button>
            </div>
          </aside>
        )}
        {sheetAdjustment && sheetModifierOptions.length > 0 && (
          <aside role="status" aria-live="polite"
            className="mb-md rounded-lg border border-accent-gold/40 bg-surface-1 p-md">
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <div>
                <h2 className="text-label-lg font-semibold text-text-primary">
                  Modificador para {sheetAdjustment.label}
                </h2>
                <p className="mt-xs text-label-sm text-text-secondary">
                  Total actual: {sheetAdjustment.total}. Aplica un rasgo al resultado de esta tirada.
                </p>
              </div>
              <button type="button" onClick={() => setSheetAdjustment(null)}
                className="min-h-11 rounded px-sm text-label-sm text-text-secondary hover:text-text-primary">
                Descartar
              </button>
            </div>
            <div className="mt-sm flex flex-wrap items-center gap-xs">
              {sheetModifierOptions.map(option => (
                <button key={option.actionKey + option.heroId} type="button" disabled={modifierBusy}
                  onClick={() => applySheetRollModifier(option)}
                  className="min-h-11 rounded border border-accent-gold/40 bg-surface-2 px-sm text-label-sm text-accent-gold disabled:opacity-50">
                  {option.action.title}{option.balance ? ' · ' + option.balance.current + '/' + option.balance.max : ''}
                </button>
              ))}
            </div>
          </aside>
        )}
        {quickTurnOpen && (
          <section
            aria-labelledby="quick-turn-title"
            className="mb-lg rounded-lg border border-accent-gold/45 bg-surface-1 p-md sm:p-lg"
          >
            <div className="flex flex-wrap items-start justify-between gap-sm">
              <div>
                <h2 id="quick-turn-title" className="epic-heading text-title-lg text-accent-gold">
                  Turno rápido · {char.name}
                </h2>
                <p className="mt-xs text-body-sm text-text-secondary">
                  Consulta tu estado y tira lo que necesitas sin buscarlo por la hoja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickTurnOpen(false)}
                aria-label="Cerrar turno rápido"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 text-text-secondary"
              >
                <Icon name="close" size={18} />
              </button>
            </div>
            <div className="mt-md grid grid-cols-2 gap-xs sm:grid-cols-4">
              {[
                ['Puntos de golpe', `${displayedCurrentHp}/${effectiveMax}`],
                ['Clase de armadura', char.ac],
                ['Iniciativa', signed(desMod)],
                ['Velocidad', `${effectiveSpeedMeters(char)} m`],
              ].map(([label, value]) => (
                <div key={label} className="rounded bg-surface-2 p-sm">
                  <p className="text-label-sm text-text-muted">{label}</p>
                  {label === 'Clase de armadura' ? (
                    <ArmorShield value={char.ac} className="mt-xs h-10 w-[1.95rem]" />
                  ) : (
                    <p className="mt-xs text-body-md font-semibold text-text-primary tabular-data">{value}</p>
                  )}
                </div>
              ))}
            </div>
            {quickStatusCount > 0 ? (
              <details className="group mt-sm rounded-lg border-subtle bg-surface-2 px-sm">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
                  <span className="text-label-sm font-semibold text-text-primary">Estados activos</span>
                  <span className="flex items-center gap-xs text-label-sm text-text-secondary">
                    {quickStatusCount}
                    <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <ConditionChange
                  changeKey={`${activeConditions.join('|')}|${char.concentration || ''}|${char.exhaustion || 0}|${armorEffects.nonProficient}|${armorEffects.speedPenalty}`}
                  className="flex flex-wrap items-center gap-xs pb-sm"
                  role="group"
                  aria-label="Estados activos"
                >
                  {activeConditions.map((condition) => (
                    <button
                      key={condition}
                      type="button"
                      onClick={() => openRulesFor(condition)}
                      className="min-h-11 rounded-full border border-semantic-warning/40 bg-semantic-warning/10 px-sm text-label-sm font-semibold text-semantic-warning"
                    >
                      {condition}
                    </button>
                  ))}
                  {char.concentration && (
                    <span className="rounded-full border border-semantic-magic/40 bg-semantic-magic/10 px-sm py-xs text-label-sm font-semibold text-semantic-magic">
                      Concentración: {char.concentration}
                    </span>
                  )}
                  {Number(char.exhaustion) > 0 && (
                    <span className="rounded-full border border-semantic-danger/40 bg-semantic-danger/10 px-sm py-xs text-label-sm font-semibold text-semantic-danger">
                      Agotamiento {char.exhaustion}/6
                    </span>
                  )}
                  {armorEffects.nonProficient && (
                    <span className="rounded-full border border-semantic-warning/40 bg-semantic-warning/10 px-sm py-xs text-label-sm font-semibold text-semantic-warning">
                      Armadura sin competencia: desventaja en FUE/DES{showMagic && ' y no puedes lanzar conjuros'}
                    </span>
                  )}
                  {armorEffects.speedPenalty > 0 && (
                    <span className="rounded-full border border-semantic-warning/40 bg-semantic-warning/10 px-sm py-xs text-label-sm font-semibold text-semantic-warning">
                      Velocidad reducida por requisito de Fuerza
                    </span>
                  )}
                </ConditionChange>
              </details>
            ) : (
              <p className="mt-sm text-label-sm text-semantic-hp">Sin estados que vigilar</p>
            )}
            <div className="mt-md grid grid-cols-1 gap-md lg:grid-cols-2">
              <div>
                <h3 className="text-label-lg font-semibold text-text-primary">Tiradas habituales</h3>
                <div className="mt-xs grid grid-cols-2 gap-xs">
                  {quickSkillKeys.map((key) => {
                    const skill = SKILLS.find((item) => item.key === key);
                    if (!skill) return null;
                    const total = skillTotal(char, skill);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => rollCheck(skill.name, total, 'ability', null, skill.attr, skill.key)}
                        className="inline-flex min-h-11 items-center justify-between gap-xs rounded bg-surface-2 px-sm text-label-sm text-text-primary hover:border hover:border-accent-gold/50"
                      >
                        <span>{skill.name}</span>
                        <span className="text-accent-gold tabular-data">{signed(total)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <h3 className="text-label-lg font-semibold text-text-primary">Ataques</h3>
                <div className="mt-xs flex flex-col gap-xs">
                  {attacks.map((attack, index) => (
                    <div key={`${attack.name}-${index}`} className="quick-attack flex items-center justify-between gap-xs rounded bg-surface-2 p-xs">
                      <CardArt attack={attack} />
                      <span className="min-w-0 flex-1 break-words text-body-sm text-text-primary">{attack.name}</span>
                      <div className="flex flex-wrap gap-xs">
                        {canOpenAttack && <button type="button" onClick={() => openAttack(index)}
                          className="min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-canvas">
                          Atacar en Mesa
                        </button>}
                        <button
                          type="button"
                          onClick={() => rollCheck(attack.name, attack.displayBonus, 'attack', attack.dmg, null, null, attack)}
                          className="min-h-11 rounded bg-surface-1 px-sm text-label-sm font-semibold text-accent-gold"
                        >
                          {inCombat ? 'Tirada libre' : 'Atacar'} {signed(attack.displayBonus)}
                        </button>
                        <button
                          type="button"
                          onClick={() => rollDamage(attack.name, attack.dmg)}
                          className="min-h-11 rounded bg-surface-1 px-sm text-label-sm text-text-primary"
                        >
                          Daño
                        </button>
                      </div>
                    </div>
                  ))}
                  {!attacks.length && (
                    <p className="text-body-sm text-text-secondary">Añade un ataque en la sección Combate para tenerlo aquí.</p>
                  )}
                </div>
              </div>
            </div>
            <details className="group mt-md rounded-lg border-subtle bg-surface-2 px-sm">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-sm font-semibold text-text-secondary">
                <span>Personalizar tiradas rápidas · {quickSkillKeys.length}/{MAX_QUICK_SKILLS}</span>
                <Icon name="expand_more" size={16} className="text-text-secondary transition-transform group-open:rotate-180" />
              </summary>
              <fieldset className="grid grid-cols-2 gap-xs pb-sm sm:grid-cols-3">
                <legend className="sr-only">Elige entre una y seis habilidades rápidas</legend>
                {SKILLS.map((skill) => {
                  const selected = quickSkillKeys.includes(skill.key);
                  return (
                    <label
                      key={skill.key}
                      className="flex min-h-11 items-center gap-xs rounded bg-surface-1 px-sm text-label-sm text-text-primary"
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        disabled={!selected && quickSkillKeys.length >= MAX_QUICK_SKILLS}
                        onChange={() => toggleQuickSkill(skill.key)}
                      />
                      <span>{skill.name}</span>
                    </label>
                  );
                })}
              </fieldset>
            </details>
            <details className="group mt-md rounded-lg border-subtle bg-surface-2 px-sm">
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm text-label-lg font-semibold text-text-primary">
                <span className="flex items-center gap-xs">
                  <Icon name="inventory_2" size={17} className="text-accent-gold" />
                  Objetos rápidos · {quickUseItems.length}
                </span>
                <Icon name="expand_more" size={16} className="text-text-secondary transition-transform group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-xs pb-sm">
                {quickUseItems.map(({ item, index }) => {
                  const hasCharges = Number(item.maxUses) > 0;
                  const availableUses = hasCharges ? Number(item.uses ?? item.maxUses) : Number(item.quantity ?? 1);
                  return (
                    <div key={`${item.name}-${index}`} className="flex items-center gap-sm rounded bg-surface-1 px-sm py-xs">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-body-sm font-semibold text-text-primary">{item.name}</p>
                        <p className="text-label-sm text-text-secondary">
                          <AnimatedValue value={availableUses}>{availableUses}</AnimatedValue>
                          {hasCharges ? `/${item.maxUses} cargas` : ' disponibles'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInventoryUse(index)}
                        disabled={availableUses <= 0}
                        className="min-h-11 shrink-0 rounded bg-accent-gold px-md text-label-sm font-semibold text-on-accent-gold disabled:opacity-40"
                      >
                        Usar
                      </button>
                    </div>
                  );
                })}
                {quickUseItems.length === 0 && (
                  <div className="rounded bg-surface-1 p-sm">
                    <p className="text-label-sm text-text-secondary">
                      Marca pociones y otros objetos consumibles desde Equipo para tenerlos aquí.
                    </p>
                    <button
                      type="button"
                      onClick={() => { setQuickTurnOpen(false); setTab('equipo'); }}
                      className="mt-xs min-h-11 rounded bg-surface-2 px-sm text-label-sm text-accent-gold"
                    >
                      Abrir inventario
                    </button>
                  </div>
                )}
                <p className="text-label-sm text-text-muted">
                  Registra el consumo de una carga o unidad; aplica el efecto según la descripción del objeto.
                </p>
              </div>
            </details>
            <div className="mt-md flex flex-wrap gap-xs">
              {showMagic && (
                <button
                  type="button"
                  onClick={() => {
                    setQuickTurnOpen(false);
                    setTab('magia');
                  }}
                  className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 px-md text-label-sm text-semantic-magic"
                >
                  <Icon name="auto_stories" size={16} />
                  Ver conjuros
                </button>
              )}
              <button
                type="button"
                onClick={() => performRest('short')}
                className="inline-flex min-h-11 items-center gap-xs rounded bg-surface-2 px-md text-label-sm text-text-primary"
              >
                <Icon name="hourglass_bottom" size={16} />
                Descanso corto
              </button>
            </div>
          </section>
        )}
        {beginnerMode && !readingMode && (
          <section className="mb-md rounded-lg border border-semantic-magic/35 bg-surface-1 p-sm sm:p-md">
            <div className="mb-sm flex flex-wrap items-center justify-between gap-sm">
              <div>
                <h2 className="text-label-lg font-semibold text-accent-gold">Guía de tirada</h2>
                <p className="text-label-sm text-text-secondary">Describe tu intento y te sugeriremos la habilidad adecuada.</p>
              </div>
              <BeginnerTip
                compact
                title="Cómo elegir una tirada"
                action={{ label: 'Practicar una tirada', onClick: () => navigate('/aprender') }}
              >
                Los números junto al dado ya incluyen tus bonificadores. Primero explica qué intenta hacer tu personaje; el DM decide si hace falta una tirada.
              </BeginnerTip>
              <button
                type="button"
                onClick={() => navigate('/aprender')}
                className="inline-flex min-h-11 items-center gap-xs text-label-sm font-semibold text-accent-gold underline-offset-2 hover:underline"
              >
                Practicar una tirada
                <Icon name="arrow_forward" size={15} />
              </button>
            </div>
            <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
              ¿Qué intenta hacer tu personaje?
              <textarea
                rows={2}
                value={actionDescription}
                onChange={(event) => setActionDescription(event.target.value)}
                placeholder="Ej. Busco pistas en el escritorio."
                className="min-h-20 resize-y rounded bg-surface-2 px-sm py-xs text-body-sm text-text-primary"
              />
            </label>
            <p className="mt-xs text-label-sm text-text-muted">
              Son ideas para orientarte; el DM decide si hace falta una tirada.
            </p>
            {suggestActionChecks(actionDescription).length > 0 && (
              <div className="mt-sm flex flex-col gap-xs" aria-live="polite">
                {suggestActionChecks(actionDescription).map(({ key, reason }) => {
                  const skill = SKILLS.find((item) => item.key === key);
                  if (!skill) return null;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setGuidedRoll((current) => ({ ...current, kind: 'skill', skill: key }));
                        setGuidedRollResult(null);
                      }}
                      className="flex min-h-11 items-center justify-between gap-sm rounded bg-surface-2 px-sm text-left"
                    >
                      <span>
                        <span className="block text-body-sm font-semibold text-text-primary">{skill.name}</span>
                        <span className="text-label-sm text-text-secondary">{reason}</span>
                      </span>
                      <span className="shrink-0 text-label-sm text-accent-gold">Elegir</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {beginnerMode && !readingMode && (
          <details className="mb-md rounded-lg border border-outline/35 bg-surface-1 p-sm sm:p-md">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-sm text-label-lg font-semibold text-accent-gold">
              <span>El DM te pidió una tirada</span>
              <Icon name="expand_more" size={18} />
            </summary>
            <div className="mt-sm grid grid-cols-2 gap-xs" aria-label="Tiradas frecuentes">
              {QUICK_SKILL_KEYS.map((key) => {
                const skill = SKILLS.find((item) => item.key === key);
                if (!skill) return null;
                const total = skillTotal(char, skill);
                return (
                  <button
                    key={skill.key}
                    type="button"
                    onClick={() => rollCheck(skill.name, total, 'ability', null, skill.attr, skill.key)}
                    aria-label={`Tirar ${skill.name}`}
                    className="min-h-11 inline-flex items-center justify-between gap-xs rounded bg-surface-2 border-subtle px-sm text-label-sm font-semibold text-text-primary hover:border-accent-gold/40"
                  >
                    <span>{skill.name}</span>
                    <span className="inline-flex items-center gap-xs text-accent-gold tabular-data">
                      {signed(total)}
                      <Icon name="casino" size={12} />
                    </span>
                  </button>
                );
              })}
            </div>
            <form onSubmit={rollGuidedCheck} className="mt-sm grid grid-cols-1 gap-sm sm:grid-cols-2">
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Qué tiras
                <GuidedDropdown
                  value={guidedRoll.kind}
                  ariaLabel="Qué tirada realizar"
                  options={[
                    { value: 'skill', label: 'Habilidad' },
                    { value: 'save', label: 'Salvación' },
                  ]}
                  onChange={(value) => {
                    setGuidedRoll((current) => ({ ...current, kind: value }));
                    setGuidedRollResult(null);
                  }}
                />
              </label>
              {guidedRoll.kind === 'skill' ? (
                <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                  Habilidad
                  <GuidedDropdown
                    value={guidedRoll.skill}
                    ariaLabel="Habilidad para la tirada"
                    options={SKILLS.map((skill) => ({ value: skill.key, label: skill.name }))}
                    descriptions={SKILL_HINTS}
                    onChange={(value) => {
                      setGuidedRoll((current) => ({ ...current, skill: value }));
                      setGuidedRollResult(null);
                    }}
                  />
                  <span>{SKILL_HINTS[guidedRoll.skill] || 'El DM puede ayudarte a elegirla según lo que intentas.'}</span>
                </label>
              ) : (
                <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                  Atributo de la salvación
                  <GuidedDropdown
                    value={guidedRoll.ability}
                    ariaLabel="Atributo de la salvación"
                    options={ATTRS.map((ability) => ({ value: ability.key, label: ability.name }))}
                    onChange={(value) => {
                      setGuidedRoll((current) => ({ ...current, ability: value }));
                      setGuidedRollResult(null);
                    }}
                  />
                </label>
              )}
              <div className="flex items-end gap-xs">
                <label className="flex min-w-0 flex-1 flex-col gap-xs text-label-sm text-text-secondary">
                  Dificultad indicada por el DM (CD)
                  <input
                    type="number"
                    min="1"
                    value={guidedRoll.dc}
                    onChange={(event) => {
                      setGuidedRoll((current) => ({ ...current, dc: event.target.value }));
                      setGuidedRollResult(null);
                    }}
                    className="min-h-11 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                  />
                </label>
                <RuleHint term="CD" label="¿Qué es CD?" className="shrink-0" />
              </div>
              <label className="flex flex-col gap-xs text-label-sm text-text-secondary">
                Ventaja o desventaja
                <GuidedDropdown
                  value={guidedRoll.mode}
                  ariaLabel="Ventaja o desventaja"
                  options={[
                    { value: 'normal', label: 'Tirada normal' },
                    { value: 'adv', label: 'Ventaja · dado más alto' },
                    { value: 'dis', label: 'Desventaja · dado más bajo' },
                  ]}
                  onChange={(value) => {
                    setGuidedRoll((current) => ({ ...current, mode: value }));
                    setGuidedRollResult(null);
                  }}
                />
              </label>
              {guidedRoll.mode !== 'normal' && guidedBalanceAction && (
                <label className="flex min-h-11 items-center gap-xs text-label-sm text-text-secondary sm:col-span-2">
                  <input type="checkbox" checked={guidedBalance} onChange={event => setGuidedBalance(event.target.checked)} />
                  Restaurar el equilibrio · anula ventaja o desventaja ({guidedBalanceAction.balance.current}/{guidedBalanceAction.balance.max})
                </label>
              )}
              <button type="submit" className="min-h-11 rounded bg-accent-gold px-md font-semibold text-on-accent-gold sm:col-span-2">
                Tirar y comparar con la CD
              </button>
            </form>
            {guidedRollResult && (
              <div className={`mt-sm rounded border p-sm ${guidedRollResult.success ? 'border-semantic-hp/40 bg-semantic-hp/10' : 'border-semantic-warning/40 bg-semantic-warning/10'}`} role="status" aria-live="polite">
                <p className="text-label-sm text-text-secondary">{guidedRollResult.label}</p>
                <p className="mt-xs text-body-md font-semibold text-text-primary">
                  {guidedRollResult.dice}{signed(guidedRollResult.bonus)} = {guidedRollResult.total} vs CD {guidedRollResult.dc}
                </p>
                <p className="mt-xs text-label-sm text-text-secondary">
                  {guidedRollResult.success ? 'Éxito: igualaste o superaste la CD.' : 'Fallo: no alcanzaste la CD; el DM te dirá qué ocurre.'}
                </p>
              </div>
            )}
          </details>
        )}
        <div className="sheet-print-panels grid grid-cols-1 gap-lg items-start">
          {/* ============ LEFT: ATRIBUTOS / SALVACIONES / HABILIDADES ============ */}
          <aside
            data-print-section="atributos"
            className={`${sheetSectionVisibility('atributos')} flex-col gap-md`}
          >
            <CharacterSex key={'sex-'+char.id} value={char.sex} reading={readingMode}
              onChange={sex=>update(current=>({...current,sex}))}/>
            <CharacterBackstory
              key={char.id}
              value={char.backstory}
              reading={readingMode}
              onChange={backstory => update(current => ({ ...current, backstory }))}
            />
            <section className="bg-surface-1 border-subtle rounded-lg p-md">
              <div className="flex items-center justify-between mb-sm">
                <h2 className="epic-heading text-title-md text-accent-gold">Atributos</h2>
                <span className="text-label-sm text-text-secondary">Clic para tirar</span>
              </div>
              <div className="grid grid-cols-3 gap-sm">
                {ATTRS.map((a) => {
                  const bonus = mod(char.stats[a.key]) + feyCheckBonus(char, a.key);
                  const beneficial = bonus > 0;
                  return (
                    <div
                      key={a.key}
                      className="bg-surface-2 border-subtle rounded p-sm flex flex-col items-center text-center gap-xs"
                    >
                      <span className="epic-heading text-label-sm text-text-secondary">{a.label}</span>
                      <button
                        onClick={() => rollCheck(a.name, bonus, 'ability', null, a.key)}
                        className={`roll-pill inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface-1 font-bold text-stat-lg tabular-data border ${
                          beneficial
                            ? 'border-accent-gold/40 text-accent-gold'
                            : 'border-outline/60 text-text-primary'
                        }`}
                      >
                        <span>{signed(bonus)}</span>
                        <Icon name="casino" size={13} className="opacity-80" />
                      </button>
                      <input
                        type="number"
                        aria-label={`Puntuación de ${a.name}`}
                        value={char.stats[a.key]}
                        min="1"
                        max="30"
                        onChange={(e) => setStat(a.key, parseInt(e.target.value, 10) || 10)}
                        className="inline-editable w-12 text-center text-label-sm text-text-secondary tabular-data py-0 px-1"
                      />
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md">
              <div className="flex items-center justify-between mb-sm">
                <h2 className="epic-heading text-title-md text-accent-gold">Tiradas de Salvación</h2>
                <span className="text-label-sm text-text-secondary">Clic para tirar</span>
              </div>
              <div className="grid grid-cols-2 gap-xs">
                {ATTRS.map((a) => {
                  const proficient = !!char.savesProf?.[a.key];
                  const total = saveTotal(char, a.key);
                  return (
                    <div
                      key={a.key}
                      className="flex items-center justify-between gap-xs px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm"
                    >
                      <button
                        onClick={() => toggleSaveProf(a.key)}
                        aria-label={`Competencia en salvación de ${a.name}`}
                        aria-pressed={proficient}
                        className="flex items-center gap-xs min-w-0 text-left hover:text-accent-gold"
                      >
                        <span
                          className={`${proficient ? 'prof-proficient' : 'prof-none'} shrink-0`}
                          aria-hidden="true"
                        />
                        <span className={`${proficient ? 'text-text-primary font-medium' : 'text-text-secondary'}`}>
                          {a.name}
                        </span>
                      </button>
                      <button
                        onClick={() => rollCheck(`Salvación ${a.label}`, total, 'save', null, a.key)}
                        className={`roll-pill inline-flex items-center gap-xs px-xs py-0.5 rounded-full tabular-data shrink-0 ${
                          proficient ? 'text-accent-gold font-bold' : 'text-text-primary font-semibold'
                        }`}
                      >
                        {signed(total)}
                        <Icon name="casino" size={12} className="opacity-70" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md">
              <div className="flex items-center justify-between mb-sm">
                <h2 className="epic-heading text-title-md text-accent-gold">Habilidades (18)</h2>
                {!beginnerMode && (
                  <div
                    className="flex items-center gap-sm"
                    title="Vacío: Sin comp. | Relleno: Competente | Doble anillo: Pericia"
                  >
                    <span className="prof-none inline-block" />
                    <span className="prof-proficient inline-block" />
                    <span className="prof-expertise inline-block" />
                  </div>
                )}
              </div>
              {beginnerMode ? (
                <details className="rounded bg-surface-2/50 px-sm">
                  <summary className="min-h-11 cursor-pointer py-sm text-label-sm font-semibold text-accent-gold">
                    Ver las 18 habilidades
                  </summary>
                  <div className="flex max-h-[430px] flex-col divide-y divide-outline/20 overflow-y-auto pr-xs">
                    {renderSkillRows(SKILLS)}
                  </div>
                </details>
              ) : (
                <div className="flex max-h-[430px] flex-col divide-y divide-outline/20 overflow-y-auto pr-xs">
                  {renderSkillRows(SKILLS)}
                </div>
              )}
            </section>
          </aside>

          {/* ============ CENTER: VITALS / HP / ATTACKS / SPELLS ============ */}
          <div className="sheet-print-column flex min-w-0 flex-col gap-md">
            <section
              data-print-section="combate"
              className={`${sheetSectionVisibility('combate')} flex-col gap-md`}
            >
              <div className="sheet-print-hide"><TurnSummary char={char} attacks={attacks} /></div>
              <FeatActions char={char} />
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-sm">
                <div className="bg-surface-1 border-ornate rounded-lg p-md flex flex-col items-center justify-center">
                  <ArmorShield value={char.ac} className="h-16 w-[3.1rem]" />
                  <span className="text-label-sm text-text-secondary mt-xs">Armadura</span>
                  <RuleHint term="CA" label="¿Qué es CA?" className="mt-1" />
                </div>

                <button
                  onClick={() => rollCheck('Iniciativa', desMod, 'ability', null, 'des', 'initiative')}
                  className="roll-pill bg-surface-1 border-subtle rounded-lg p-md flex flex-col items-center justify-center gap-xs"
                >
                  <span className="epic-heading text-label-sm text-text-secondary">Iniciativa</span>
                  <div className="inline-flex items-center gap-xs text-accent-gold font-bold text-stat-xl tabular-data">
                    <span>{signed(desMod)}</span>
                    <Icon name="casino" size={18} />
                  </div>
                  <span className="sheet-print-hide text-label-sm text-text-secondary">Tirar d20</span>
                </button>

                <div
                  title="Percepción Pasiva: tu atención automática sin tirar dados (10 + Percepción)"
                  className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col items-center justify-center gap-xs"
                >
                  <span className="epic-heading text-label-sm text-text-secondary">Velocidad</span>
                  <span className="font-stat text-stat-xl text-text-primary tabular-data">
                    {effectiveSpeedMeters(char).toLocaleString('es-ES')} m
                  </span>
                  <span className="text-label-sm text-text-secondary">
                    {(char.exhaustion || 0) >= 2 ? 'reducida (agot.)' : 'metros / turno'}
                  </span>
                </div>

                <div
                  title="Percepción Pasiva: tu atención automática sin tirar dados (10 + Percepción)"
                  className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col items-center justify-center gap-xs"
                >
                  <span className="epic-heading text-label-sm text-text-secondary">Perc. Pasiva</span>
                  <span className="font-stat text-stat-xl text-text-primary tabular-data">
                    {passivePerception(char)}
                  </span>
                  <span className="text-label-sm text-text-secondary">SAB + Comp.</span>
                </div>

                <button
                  onClick={toggleInspiration}
                  aria-pressed={char.inspiration}
                  className="col-span-2 sm:col-span-1 bg-surface-1 border-subtle rounded-lg p-md flex flex-col items-center justify-center gap-xs hover:bg-surface-hover transition-colors"
                >
                  <span className="epic-heading text-label-sm text-text-secondary">Inspiración</span>
                  <Icon
                    name="auto_awesome"
                    size={28}
                    fill={char.inspiration}
                    className={char.inspiration ? 'text-semantic-magic' : 'text-text-muted'}
                  />
                  <span
                    className={`text-label-sm font-semibold ${
                      char.inspiration ? 'text-semantic-magic' : 'text-text-muted'
                    }`}
                  >
                    {char.inspiration ? 'Activa' : 'Usada'}
                  </span>
                </button>
              </div>

              <div className="sheet-print-hide"><StatBreakdownPanel char={char} /></div>

              {/* HP card */}
              <article
                className={`bg-surface-1 border-ornate rounded-lg p-lg flex flex-col gap-md ${
                  flash === 'damage' ? 'flash-damage' : flash === 'heal' ? 'flash-heal' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-md">
                  <div className="flex flex-wrap items-center gap-xs">
                    <h2 className="epic-heading text-headline-lg text-accent-gold">Puntos de Golpe</h2>
                    {beginnerMode && <BeginnerTip compact title="Daño, curación y descanso">
                      Escribe la cantidad y pulsa «Daño» o «Curar». Los PG temporales absorben el daño primero.
                      Usa ½ si tienes resistencia o ×2 si eres vulnerable. En un descanso corto, pulsa «Gastar dado» para recuperar PG.
                    </BeginnerTip>}
                    <span
                      className={`px-sm py-xs rounded-full text-label-sm font-semibold tabular-data ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-md">
                    <div className="flex items-baseline gap-xs">
                      <input
                        type="number"
                        aria-label="PG actuales"
                        key={`${char.id}-${displayedCurrentHp}`}
                        defaultValue={displayedCurrentHp}
                        disabled={Boolean(char.dead || char.deathSaves?.dead)}
                        min="0"
                        max={effectiveMax}
                        onKeyDown={e => {
                          if (e.key === 'Escape') e.currentTarget.value = String(displayedCurrentHp);
                          if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
                        }}
                        onBlur={e => {
                          const value = e.currentTarget.valueAsNumber;
                          e.currentTarget.value = String(displayedCurrentHp);
                          if (!Number.isSafeInteger(value) || value < 0 || value === displayedCurrentHp) return;
                          update(c => setCurrentHp(c, value));
                        }}
                        className="inline-editable w-16 text-right font-stat text-stat-xl text-text-primary tabular-data p-xs"
                      />
                      <span className="text-stat-lg text-text-secondary tabular-data">/</span>
                      <span className="font-stat text-stat-lg text-text-secondary tabular-data">
                        {effectiveMax}
                      </span>
                    </div>
                    <div className="flex flex-col items-center px-sm py-xs rounded bg-surface-2 border-subtle">
                      <span className="text-label-sm text-text-secondary uppercase">Temp</span>
                      <input
                        type="number"
                        aria-label="PG temporales"
                        value={char.hp.temp || 0}
                        min="0"
                        onChange={(e) =>
                          setHpField('temp', Math.max(0, parseInt(e.target.value, 10) || 0))
                        }
                        className="inline-editable w-10 text-center text-body-md text-semantic-hp font-bold tabular-data p-0"
                      />
                    </div>
                  </div>
                </div>

                <div
                  className="w-full h-3.5 bg-surface-2 rounded-full overflow-hidden border-subtle"
                  role="progressbar"
                  aria-valuemin="0"
                  aria-valuemax={effectiveMax}
                  aria-valuenow={displayedCurrentHp}
                >
                  <LifeFill key={char.id} pct={hpPct(char)} tone={hpBarClass(char)} value={displayedCurrentHp} />
                </div>

                {char.hp.current === 0 && (
                  <p id="salvacion" tabIndex={-1} className="text-label-sm text-semantic-danger bg-semantic-danger/10 border border-semantic-danger/40 rounded px-sm py-xs">
                    <strong>0 PG:</strong>{' '}
                    {char.dead || char.deathSaves?.dead
                      ? 'Personaje muerto.'
                      : char.deathSaves?.stable
                        ? 'Estable e inconsciente. Ya puedes dejar de tirar salvaciones.'
                        : `Al inicio de tu turno, tira una vez. Éxitos ${char.deathSaves?.ok || 0}/3 · Fallos ${char.deathSaves?.fail || 0}/3.`}
                    {needsDeathSave(char) && (
                      <button
                        type="button"
                        onClick={rollDeathSave}
                        className="sheet-print-hide ml-sm rounded bg-surface-2 px-sm py-xs text-label-sm text-text-primary hover:bg-surface-hover"
                      >
                        Tirar salvación contra muerte
                      </button>
                    )}
                  </p>
                )}

                <div className="sheet-print-only sheet-print-death-saves">
                  <strong>Salvaciones contra muerte</strong>
                  <span>Éxitos</span>
                  {[0, 1, 2].map(index => (
                    <span key={`success-${index}`} className={`sheet-print-save-box ${index < Number(char.deathSaves?.ok || 0) ? 'is-marked' : ''}`} />
                  ))}
                  <span>Fallos</span>
                  {[0, 1, 2].map(index => (
                    <span key={`fail-${index}`} className={`sheet-print-save-box ${index < Number(char.deathSaves?.fail || 0) ? 'is-marked' : ''}`} />
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-sm pt-xs">
                  <div className="sheet-print-hide flex flex-wrap items-center gap-sm">
                    <input
                      type="number"
                      aria-label="Cantidad de daño o curación"
                      value={delta}
                      min="1"
                      max="999"
                      onChange={(e) => setDelta(e.target.value)}
                      className="w-20 px-sm py-xs rounded bg-surface-2 border-subtle text-text-primary text-body-md text-center tabular-data focus:border-accent-gold focus:outline-none"
                    />
                    <button
                      onClick={() => modifyHp('damage')}
                      className="inline-flex items-center gap-xs px-md py-xs rounded bg-semantic-danger text-on-semantic-danger font-semibold text-label-lg hover:brightness-110 transition-all"
                    >
                      <Icon name="swords" size={16} />
                      <span>Daño</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => modifyHp('damage', 0.5)}
                      title="Mitad de daño (Resistencia)"
                      className="px-sm py-xs rounded bg-surface-2 border border-semantic-danger/40 text-semantic-danger font-semibold text-label-sm hover:bg-semantic-danger/15"
                    >
                      ½
                    </button>
                    <button
                      type="button"
                      onClick={() => modifyHp('damage', 2)}
                      title="Doble daño (Vulnerabilidad)"
                      className="px-sm py-xs rounded bg-surface-2 border border-semantic-danger/40 text-semantic-danger font-semibold text-label-sm hover:bg-semantic-danger/15"
                    >
                      ×2
                    </button>
                    <button
                      onClick={() => modifyHp('heal')}
                      className="inline-flex items-center gap-xs px-md py-xs rounded bg-semantic-hp text-on-semantic-hp font-semibold text-label-lg hover:brightness-110 transition-all"
                    >
                      <Icon name="favorite" size={16} />
                      <span>Curar</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-md text-body-sm text-text-secondary">
                    <span className="tabular-data">
                      Dados de Golpe: <strong className="text-text-primary">{char.hitDice}</strong>
                      {Number(char.hitDiceSpent) > 0 && (
                        <> (<AnimatedValue value={Number(char.hitDiceSpent)}>{char.hitDiceSpent}</AnimatedValue> {Number(char.hitDiceSpent) === 1 ? 'gastado' : 'gastados'})</>
                      )}
                    </span>
                    {dieOptions.length > 1 ? (
                      <select
                        value={chosenDieSides}
                        onChange={(e) => chooseDie(Number(e.target.value))}
                        className="sheet-print-hide inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm hover:bg-surface-hover"
                      >
                        {dieOptions.filter((s) => remainingDiceByType[s] > 0).map((s) => (
                          <option key={s} value={s}>
                            d{s} · {remainingDiceByType[s]} disponibles
                          </option>
                        ))}
                      </select>
                    ) : null}
                    {dieOptions.length <= 1 && (
                      <button
                        onClick={spendHitDie}
                        disabled={!remainingDiceByType[hitDieSides]}
                        className="sheet-print-hide inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm hover:bg-surface-hover"
                      >
                        <Icon name="casino" size={13} />
                        Gastar dado (d{hitDieSides})
                      </button>
                    )}
                    {dieOptions.length > 1 && (
                      <button
                        onClick={spendHitDie}
                        disabled={!remainingDiceByType[chosenDieSides]}
                        className="sheet-print-hide inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm hover:bg-surface-hover disabled:opacity-50"
                      >
                        <Icon name="casino" size={13} />
                        Gastar dado (d{chosenDieSides})
                      </button>
                    )}
                  </div>
                </div>
              </article>

              <SubclassActions key={char.id} hero={char} />
              {/* Attacks */}
              <article className="min-w-0 bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <h2 className="epic-heading text-headline-lg text-accent-gold">
                    Ataques y Trucos
                  </h2>
                  <div className="flex items-center gap-sm">
                    {beginnerMode && <BeginnerTip compact title="Cómo atacar">
                      Pulsa «Impacto» para tirar el d20. Compara el total con la armadura del objetivo junto al DM.
                      La ficha también ofrece tirar el daño. Solo se aplica si aciertas. Usa «Daño» si ya resolviste el impacto.
                    </BeginnerTip>}
                    <button
                      onClick={() => openAttackModal()}
                      className="sheet-print-hide inline-flex items-center gap-xs px-md py-xs rounded bg-surface-2 text-accent-gold border border-accent-gold/40 hover:bg-surface-hover text-label-lg transition-colors"
                    >
                      <Icon name="add" size={16} />
                      <span>Añadir Ataque</span>
                    </button>
                  </div>
                </div>

                {attacks.length > 0 ? (
                    <div className="attack-deck">
                      {attacks.map((atk, index) => (
                        <article
                          key={`${atk.name}-${index}`}
                          className="attack-card rounded-lg border border-outline/30 bg-surface-2/50 p-sm"
                        >
                          <div className="flex items-start justify-between gap-xs">
                            <CardArt attack={atk} />
                            <div className="min-w-0 flex-1">
                              <h3 className="break-words text-body-sm font-semibold text-text-primary">
                                {atk.name}
                              </h3>
                              <p className="mt-1 text-label-sm text-text-secondary">{atk.type}</p>
                            </div>
                            <div className="flex shrink-0 gap-xs">
                              <button
                                type="button"
                                onClick={() => openAttackModal(index)}
                                aria-label={`Editar ${atk.name}`}
                                className="sheet-print-hide inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-1 text-text-secondary hover:text-accent-gold"
                              >
                                <Icon name="edit" size={16} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteAttack(index)}
                                aria-label={`Eliminar ${atk.name}`}
                                className="sheet-print-hide inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-1 text-text-secondary hover:text-semantic-danger"
                              >
                                <Icon name="close" size={16} />
                              </button>
                            </div>
                          </div>
                          <div className="mt-sm grid grid-cols-2 gap-xs">
                            {canOpenAttack && <button type="button" onClick={() => openAttack(index)}
                              className="col-span-2 min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-canvas">
                              Atacar en Mesa
                            </button>}
                            <button
                              type="button"
                              onClick={() => rollCheck(atk.name, atk.displayBonus, 'attack', atk.dmg, null, null, atk)}
                              className="inline-flex min-h-11 items-center justify-center gap-xs rounded border border-accent-gold/45 bg-surface-1 px-xs text-label-sm font-semibold text-accent-gold"
                            >
                              {inCombat ? 'Tirada libre' : 'Impacto'} {signed(atk.displayBonus)}
                              <Icon name="casino" size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => rollDamage(atk.name, atk.dmg)}
                              className="inline-flex min-h-11 items-center justify-center gap-xs rounded border border-outline/35 bg-surface-1 px-xs text-label-sm font-semibold text-text-primary"
                            >
                              Daño {atk.dmg}
                              <Icon name="casino" size={14} />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                ) : (
                  <div className="border-2 border-dashed border-outline/60 rounded-lg p-xl text-center flex flex-col items-center gap-sm">
                    <Icon name="swords" size={32} className="text-text-secondary" />
                    <p className="text-body-md text-text-secondary">
                      Sin ataques equipados — Añade tu primera arma o truco
                    </p>
                    <button
                      onClick={() => openAttackModal()}
                      className="mt-xs inline-flex items-center gap-xs px-md py-xs rounded bg-accent-gold text-on-accent-gold font-semibold text-label-lg"
                    >
                      Añadir Ataque
                    </button>
                  </div>
                )}
              </article>
            </section>

            {/* Spell slots */}
            {showMagic && (
              <section
                data-print-section="magia"
                className={`${sheetSectionVisibility('magia')} bg-surface-1 border-subtle rounded-lg p-lg flex-col gap-md`}
              >
                <div className="flex flex-wrap items-center justify-between gap-sm">
                  <h2 className="epic-heading text-headline-lg text-accent-gold">Espacios de Conjuro</h2>
                  <div className="flex items-center gap-md text-body-sm">
                    <span className="px-sm py-xs rounded bg-surface-2 border border-semantic-magic/50 text-text-secondary tabular-data">
                      CD Salvación: <strong className="text-text-primary">{8 + prof + castingMod}</strong>
                    </span>
                    <button
                      onClick={() => rollCheck('Ataque de Conjuro', prof + castingMod, 'attack', null, magicAbility)}
                      className="roll-pill inline-flex items-center gap-xs px-sm py-xs rounded-full bg-surface-2 border border-semantic-magic/50 text-text-primary font-semibold tabular-data"
                    >
                      <span>Ataque {signed(prof + castingMod)}</span>
                      <Icon name="casino" size={14} className="text-semantic-magic" />
                    </button>
                  </div>
                </div>
  
                <div className="flex flex-wrap items-center justify-between gap-sm text-body-sm">
                  {hasGrimoire(char) && (
                    <button
                      onClick={() => navigate(`/grimorio/${char.id}`)}
                      className="sheet-print-hide inline-flex items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-semantic-magic/50 text-semantic-magic text-label-sm font-semibold hover:bg-surface-hover"
                    >
                      <Icon name="auto_stories" size={14} />
                      Preparar conjuros en el Grimorio
                    </button>
                  )}
                  {char.concentration && (
                    <span className="inline-flex items-center gap-xs px-sm py-xs rounded bg-semantic-magic/10 border border-semantic-magic/40 text-text-primary text-label-sm">
                      Concentración: <strong>{char.concentration}</strong>
                    </span>
                  )}
                </div>
  
                {slotLevels.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
                    {slotLevels.map((lvl) => {
                      const arr = lvl === pactSlotKey ? pactSlots : spellSlots[lvl];
                      const available = arr.filter(Boolean).length;
                      const isPactTier = lvl === pactSlotKey;
                        return (
                          <div
                            key={lvl}
                            className={`bg-surface-2 rounded p-md flex flex-col gap-sm border ${
                              isPactTier ? 'border-semantic-magic/40' : 'border-subtle'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="epic-heading text-label-lg text-text-primary">
                                {tierLabel(lvl)}
                              </span>
                              <span className="text-label-sm text-text-secondary tabular-data">
                                <AnimatedValue value={available}>{available}</AnimatedValue> / {arr.length}
                              </span>
                            </div>
                          <div className="flex items-center gap-sm">
                            {arr.map((filled, idx) => (
                              <button
                                key={idx}
                                onClick={() => toggleSlot(lvl, idx)}
                                aria-label={`Ranura ${isPactTier ? `de Pacto nivel ${pactLevel}` : `nivel ${lvl}`} #${idx + 1}${filled ? '' : ' (gastada)'}`}
                                className={`w-6 h-6 border flex items-center justify-center transition-all hover:scale-110 hover:border-accent-gold ${
                                  isPactTier ? 'rounded-full' : 'rounded'
                                } ${
                                  filled
                                    ? 'border-semantic-magic bg-semantic-magic'
                                    : 'border-outline/60 bg-surface-1'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-body-sm text-text-secondary">
                    Este personaje no lanza conjuros.
                  </p>
                )}
                {printPreparedSpells.length > 0 && (
                  <div className="sheet-print-only sheet-print-spells">
                    <h3>Conjuros preparados</h3>
                    {[...new Set(printPreparedSpells.map(spell => Number(spell.level) || 0))].map(level => (
                      <div key={level} className="sheet-print-spell-level">
                        <strong>{level === 0 ? 'Trucos' : `Nivel ${level}`}</strong>
                        <p>{printPreparedSpells
                          .filter(spell => (Number(spell.level) || 0) === level)
                          .map(spell => spell.name)
                          .join(' · ')}</p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>

          {/* ============ RIGHT: ECONOMÍA / INVENTARIO / RASGOS / NOTAS ============ */}
          <aside
            data-print-section="equipo"
            className={`${sheetSectionVisibility('equipo')} flex-col gap-md`}
          >
            <h2 className="sheet-print-section-title">Equipo, recursos y rasgos</h2>
            <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <h2 id="progreso" tabIndex={-1} className="scroll-mt-[16rem] epic-heading text-title-md text-accent-gold">Progreso</h2>
              {milestones ? <p className="text-accent-gold">Progresión por hitos · {char.milestones || 0} disponibles</p> : <>
              <div className="flex items-center justify-between gap-sm text-body-sm">
                <label htmlFor="xp-input" className="text-text-secondary">
                  Experiencia (PX)
                </label>
                <input
                  id="xp-input"
                  type="number"
                  min="0"
                  value={currentExp}
                  onChange={(e) =>
                    update((c) => ({ ...c, exp: Math.max(0, parseInt(e.target.value, 10) || 0) }))
                  }
                  className="inline-editable w-28 text-right text-text-primary tabular-data p-xs"
                />
              </div>
              <div className="sheet-print-hide"><ExperienceBar key={char.id + ':' + char.level} hero={char} /></div>
              <div className="sheet-print-hide flex items-center gap-1 flex-wrap">
                {[100, 250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => addExp(amt)}
                    className="min-h-11 flex-1 min-w-[3.25rem] px-xs py-1 rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/60 tabular-data transition-colors"
                  >
                    +{amt}
                  </button>
                ))}
              </div>
              </>}
              <div className="flex items-center justify-between gap-sm text-body-sm">
                <span className="text-text-secondary">
                  Nivel <strong className="text-text-primary tabular-data">{char.level}</strong>
                </span>
                <button
                  onClick={levelUp}
                  disabled={isMaxLevel}
                  className={`sheet-print-hide min-h-11 inline-flex items-center gap-xs px-sm py-xs rounded text-label-sm font-semibold transition-colors ${
                    isMaxLevel
                      ? 'bg-surface-2 border border-outline/30 text-text-muted opacity-50 cursor-not-allowed'
                      : canLevelUp
                        ? 'bg-semantic-hp/15 border border-semantic-hp text-semantic-hp hover:bg-semantic-hp/25'
                        : 'bg-surface-2 border border-outline/40 text-text-secondary hover:bg-surface-hover'
                  }`}
                >
                  <Icon name="trending_up" size={14} />
                  {isMaxLevel ? 'Nivel máximo' : 'Subir nivel'}
                </button>
              </div>
              <div className="sheet-print-hide flex items-start gap-xs">
                <div className="min-w-0 flex-1"><ProgressionTree key={char.id} hero={char} /></div>
                <MechanicHelp ids={['level-up']} />
              </div>
              <div className="pt-xs border-t border-outline/30 flex items-center justify-between gap-sm text-body-sm">
                <span className="text-text-secondary">Agotamiento ({char.exhaustion || 0}/6)</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6].map((lvl) => {
                    const active = (char.exhaustion || 0) >= lvl;
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() =>
                          update((c) => {
                            const nextExhaustion = (c.exhaustion || 0) === lvl ? lvl - 1 : lvl;
                            const nextCharacter = { ...c, exhaustion: nextExhaustion };
                            const nextMax = effectiveMaxHp(nextCharacter);
                            if (nextExhaustion >= 6) {
                              return {
                                ...endConcentration(nextCharacter),
                                hp: { ...c.hp, current: 0 },
                                dead: true,
                                deathSaves: { ok: 0, fail: 3, stable: false, dead: true },
                              };
                            }
                            return {
                              ...nextCharacter,
                              hp: { ...c.hp, current: Math.min(c.hp.current, nextMax) },
                            };
                          })
                        }
                        aria-label={`Nivel de agotamiento ${lvl}`}
                        className={`w-4 h-4 rounded-sm border transition-colors ${
                          active
                            ? lvl >= 5
                              ? 'bg-semantic-danger border-semantic-danger'
                              : lvl >= 3
                                ? 'bg-semantic-warning border-semantic-warning'
                                : 'bg-accent-gold border-accent-gold'
                            : 'bg-surface-2 border-outline/40 hover:border-accent-gold/60'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>
              <div className="sheet-print-only text-label-sm">Estados actuales: {characterConditions.length ? characterConditions.join(' · ') : 'ninguno'}</div>
              <details className="sheet-print-hide group border-t border-outline/30 pt-xs">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-sm">
                  <span className="text-label-sm text-text-secondary">Estados activos</span>
                  <span className="flex items-center gap-xs text-label-sm text-text-secondary">
                    {characterConditions.length}
                    <Icon name="expand_more" size={18} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <div className="flex flex-wrap gap-xs pb-xs">
                  {CHARACTER_CONDITIONS.map((condition) => {
                    const active = characterConditions.includes(condition);
                    return (
                      <button
                        key={condition}
                        type="button"
                        onClick={() => toggleCondition(condition)}
                        aria-pressed={active}
                        className={`px-xs py-0.5 rounded-full border text-label-sm font-semibold transition-colors ${
                          active
                            ? 'bg-semantic-warning/20 border-semantic-warning text-semantic-warning'
                            : 'bg-surface-2 border-outline/40 text-text-secondary hover:border-accent-gold/50'
                        }`}
                      >
                        {condition}
                      </button>
                    );
                  })}
                </div>
              </details>
              <div className="flex flex-col gap-1 text-body-sm">
                <span className="text-label-sm text-text-secondary">Resistencias / Inmunidades</span>
                <input
                  type="text"
                  value={char.defenses || ''}
                  onChange={(e) => update((c) => ({ ...c, defenses: e.target.value }))}
                  placeholder="Ej. Fuego (Res.), Veneno (Inm.)"
                  className="inline-editable w-full text-label-sm text-text-primary px-xs py-1 rounded bg-surface-2 border-subtle"
                />
              </div>
              <div className="pt-xs border-t border-outline/30 text-label-sm text-text-secondary flex flex-wrap gap-x-md gap-y-0.5 tabular-data">
                <span>Salto largo: <strong className="text-text-primary">{jumpDistances(char).longJump.toLocaleString('es-ES')} m</strong></span>
                <span>Alto: <strong className="text-text-primary">{jumpDistances(char).highJump.toLocaleString('es-ES')} m</strong></span>
                <span>Empuje: <strong className="text-text-primary">{jumpDistances(char).pushDragKg.toLocaleString('es-ES')} kg</strong></span>
              </div>
              {(char.levelHistory || []).length > 0 && (
                <div className="pt-xs border-t border-outline/30 text-label-sm text-text-muted flex flex-col gap-0.5 max-h-20 overflow-y-auto">
                  {(char.levelHistory || []).map((h, i) => (
                    <span key={i}>{h}</span>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md">
              <div className="flex flex-wrap items-center justify-between gap-xs mb-sm">
                <div>
                  <div className="flex items-center gap-xs">
                    <h2 className="epic-heading text-title-md text-accent-gold">Bolsa de Monedas</h2>
                    {beginnerMode && <BeginnerTip compact title="Cómo pagar">
                      Para pagar, escribe el precio abajo, elige la moneda y pulsa «Gastar». Recibes cambio si hace falta.
                      Las casillas de arriba editan el saldo. «Consolidar en PO» convierte toda la bolsa a oro y deja el resto en plata y cobre.
                      <p className="mt-xs">1 platino (PPT) = 10 oro (PO). 1 PO = 2 electro (PE) = 10 plata (PP) = 100 cobre (PC).</p>
                    </BeginnerTip>}
                  </div>
                  <p className="text-label-sm text-text-secondary tabular-data">
                    {balancePc === null ? 'Revisa las cantidades' :
                      `Valor total · ${(balancePc / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 })} PO`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={consolidateCoins}
                  disabled={balancePc === null}
                  title="Convertir todas las monedas, incluido el platino, a oro. El resto queda en plata y cobre."
                  className="min-h-11 px-sm text-label-sm text-text-secondary hover:text-accent-gold transition-colors disabled:opacity-45"
                >
                  Consolidar en PO
                </button>
              </div>
              <div className="grid grid-cols-3 gap-xs sm:grid-cols-5">
                {COINS.map((coin) => (
                  <div
                    key={coin.key}
                    className={`bg-surface-2 rounded p-xs flex flex-col items-center gap-xs ${
                      coin.ornate ? 'border-ornate' : 'border-subtle'
                    }`}
                  >
                    <span className={`w-4 h-4 rounded-full border inline-block ${coin.dot}`} />
                    <span
                      className={`text-label-sm ${
                        coin.ornate ? 'text-accent-gold font-bold' : 'text-text-secondary'
                      }`}
                    >
                      {coin.label}
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      aria-label={`Monedas ${coin.label}`}
                      value={char.coins?.[coin.key] ?? 0}
                      onChange={(e) =>
                        setCoin(coin.key, Number(e.target.value))
                      }
                      className={`inline-editable w-full text-center text-body-sm tabular-data p-0 ${
                        coin.ornate ? 'text-accent-gold font-bold' : 'text-text-primary'
                      }`}
                    />
                  </div>
                ))}
              </div>
              <form onSubmit={handleSpendCoins} className="mt-sm flex flex-col gap-xs border-t border-outline/20 pt-sm">
                <div className="flex flex-wrap items-center gap-xs">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={spendForm.amount}
                    onChange={(e) => setSpendForm((f) => ({ ...f, amount: e.target.value }))}
                    aria-label="Cantidad a gastar"
                    className="min-h-11 w-20 px-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data"
                  />
                  <AppSelect
                    ariaLabel="Tipo de moneda"
                    value={spendForm.unit}
                    onChange={(unit) => setSpendForm((f) => ({ ...f, unit }))}
                    options={COIN_OPTIONS}
                    className="w-24"
                  />
                  <button
                    type="submit"
                    disabled={!spendPreview.valid}
                    className="min-h-11 flex-1 min-w-[7rem] px-md rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    Revisar gasto
                  </button>
                </div>
                <p
                  role={spendPreview.valid ? 'status' : 'alert'}
                  className={`rounded px-sm py-xs text-label-sm ${
                    spendPreview.valid
                      ? 'bg-surface-2 text-text-secondary'
                      : 'bg-semantic-danger/10 text-semantic-danger'
                  }`}
                >
                  {spendPreview.valid ? (
                    <>
                      Coste: <strong className="text-text-primary">{spendPreview.costFormatted}</strong>
                      {' · '}Saldo actual: <strong className="text-text-primary">{spendPreview.currentFormatted}</strong>
                      {' · '}Quedará: <strong className="text-accent-gold">{spendPreview.nextFormatted}</strong>
                      {spendPreview.changeSummary ? ` (cambio: +${spendPreview.changeSummary})` : ''}
                    </>
                  ) : (
                    spendPreview.error
                  )}
                </p>
              </form>
              <ConfirmDialog
                open={Boolean(pendingSpend)}
                variant="info"
                title="Confirmar gasto"
                message={pendingSpend
                  ? `Coste: ${pendingSpend.costFormatted}. Saldo actual: ${pendingSpend.currentFormatted}. Saldo resultante: ${pendingSpend.nextFormatted}.${pendingSpend.changeSummary ? ` Recibirás cambio: ${pendingSpend.changeSummary}.` : ''} Si cancelas no se descuenta ninguna moneda.`
                  : ''}
                confirmLabel="Confirmar gasto"
                onConfirm={confirmSpendCoins}
                onCancel={() => setPendingSpend(null)}
              />
            </section>

            <InventoryPanel
              char={char}
              weight={weight}
              capacity={capacity}
              attunedCount={attunedCount}
              toggleEquip={toggleEquip}
              toggleAttune={toggleAttune}
              toggleConsumable={toggleConsumable}
              setItemWeight={setItemWeight}
              setItemQuantity={setItemQuantity}
              updateItemMeta={updateItemMeta}
              removeItem={removeItem}
              itemForm={itemForm}
              setItemForm={setItemForm}
              addItem={addItem}
              toggleCoinWeight={() =>
                update((c) => ({ ...c, trackCoinWeight: !c.trackCoinWeight }))
              }
              adjustItemUses={adjustItemUses}
              enableItemUses={enableItemUses}
              onUseItem={handleInventoryUse}
            />

            <div className="sheet-print-hide">
              <DeedsHistory deeds={campaignState.deedsByCharacter?.[char.id] || []} />
              <PersonalJournalPanel
                entries={campaignState.personalJournals?.[char.id] || []}
                references={buildJournalKnownReferences(campaignState)}
              />
            </div>

            <ClassResources char={char} update={update} />

            <details open className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="epic-heading text-title-md text-accent-gold cursor-pointer list-none flex items-center justify-between">
                <span>Rasgos y Atributos</span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="mt-sm flex flex-col gap-sm text-body-sm text-text-secondary">
                {(char.traits || []).map((trait, index) => (
                  <div key={`${trait.name}-${index}`} className="p-sm rounded bg-surface-2 border-subtle">
                    <div className="flex items-center justify-between gap-sm">
                      <p className="text-text-primary font-semibold">{trait.name}</p>
                      {trait.maxUses ? (
                        <div className="flex items-center gap-1 text-label-sm tabular-data">
                          <button
                            type="button"
                            onClick={() => adjustTraitUses(index, -1)}
                            className="w-5 h-5 rounded bg-surface-1 border-subtle text-text-primary"
                          >
                            −
                          </button>
                          <span className="px-1 font-bold text-accent-gold">
                            {trait.uses ?? trait.maxUses}/{trait.maxUses}
                          </span>
                          <button
                            type="button"
                            onClick={() => adjustTraitUses(index, 1)}
                            className="w-5 h-5 rounded bg-surface-1 border-subtle text-text-primary"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              update((c) => ({
                                ...c,
                                traits: (c.traits || []).map((t, i) =>
                                  i === index
                                    ? { ...t, resetOn: t.resetOn === 'short' ? 'long' : 'short' }
                                    : t,
                                ),
                              }))
                            }
                            title="Alternar recuperación (Descanso Corto / Largo)"
                            className="px-1.5 py-0.5 rounded bg-surface-1 border-subtle text-text-muted hover:text-accent-gold"
                          >
                            {trait.resetOn === 'short' ? 'DC' : 'DL'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => enableTraitUses(index)}
                          className="text-label-sm text-text-muted hover:text-accent-gold"
                        >
                          + Usos
                        </button>
                      )}
                    </div>
                    <p className="mt-xs">{trait.desc}</p>
                  </div>
                ))}
              </div>
            </details>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="epic-heading text-title-md text-accent-gold cursor-pointer list-none flex items-center justify-between">
                <span>Notas de Campaña</span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="mt-sm">
                <textarea
                  aria-label="Notas de campaña"
                  rows="4"
                  value={char.notes || ''}
                  onChange={(e) => update((c) => ({ ...c, notes: e.target.value }))}
                  className="inline-editable w-full text-body-sm text-text-secondary p-sm rounded bg-surface-2 border-subtle focus:border-accent-gold"
                />
              </div>
            </details>

            <section className="sheet-print-hide bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <div>
                <h2 className="epic-heading text-title-md text-accent-gold">Objetivos del personaje</h2>
                <p className="mt-xs text-label-sm text-text-secondary">
                  Metas personales, separadas de las misiones del grupo.
                </p>
              </div>
              <form onSubmit={addCharacterGoal} className="flex gap-xs">
                <input
                  type="text"
                  value={goalDraft}
                  onChange={(event) => setGoalDraft(event.target.value)}
                  aria-label="Nuevo objetivo personal"
                  placeholder="Ej. Averiguar quién traicionó a mi familia"
                  className="min-h-11 min-w-0 flex-1 rounded bg-surface-2 px-sm text-body-sm text-text-primary"
                />
                <button
                  type="submit"
                  disabled={!goalDraft.trim()}
                  className="min-h-11 rounded bg-accent-gold px-sm text-label-sm font-semibold text-on-accent-gold disabled:opacity-50"
                >
                  Añadir
                </button>
              </form>
              <ul className="flex flex-col gap-xs">
                {(Array.isArray(char.goals) ? char.goals : []).map((goal) => (
                  <li key={goal.id} className="flex items-start gap-xs rounded bg-surface-2 p-xs">
                    <input
                      type="checkbox"
                      checked={Boolean(goal.completed)}
                      onChange={() => update((character) => ({
                        ...character,
                        goals: (Array.isArray(character.goals) ? character.goals : []).map((item) =>
                          item.id === goal.id ? { ...item, completed: !item.completed } : item,
                        ),
                      }))}
                      aria-label={`${goal.completed ? 'Reabrir' : 'Completar'} objetivo: ${goal.text}`}
                      className="mt-1 accent-accent-gold"
                    />
                    <span className={`min-w-0 flex-1 text-body-sm ${goal.completed ? 'text-text-muted line-through' : 'text-text-primary'}`}>
                      {goal.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => update((character) => ({
                        ...character,
                        goals: (Array.isArray(character.goals) ? character.goals : [])
                          .filter((item) => item.id !== goal.id),
                      }))}
                      aria-label={`Eliminar objetivo: ${goal.text}`}
                      className="inline-flex min-h-8 min-w-8 items-center justify-center text-text-muted hover:text-semantic-danger"
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </li>
                ))}
                {!(Array.isArray(char.goals) && char.goals.length) && (
                  <li className="text-label-sm text-text-muted">Todavía no tienes objetivos personales.</li>
                )}
              </ul>
            </section>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="epic-heading text-title-md text-accent-gold cursor-pointer list-none flex items-center justify-between">
                <span>Notas personales · solo este dispositivo</span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <textarea
                aria-label="Bloc personal privado"
                rows={5}
                value={personalNotes}
                onChange={(event) => setPersonalNotesState({
                  key: personalNotesKey,
                  value: event.target.value,
                })}
                placeholder="Apunta teorías, recordatorios o ideas privadas."
                className="mt-sm w-full resize-y rounded bg-surface-2 p-sm text-body-sm text-text-primary"
              />
            </details>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="epic-heading text-title-md text-accent-gold cursor-pointer list-none flex items-center justify-between">
                <span>Idiomas, Sentidos y Herramientas</span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="mt-sm">
                <textarea
                  aria-label="Idiomas, sentidos y herramientas"
                  rows="2"
                  value={char.languages || ''}
                  onChange={(e) => update((c) => ({ ...c, languages: e.target.value }))}
                  placeholder="Ej. Común, Élfico · Visión en la oscuridad 18 m · Herramientas de ladrón"
                  className="inline-editable w-full text-body-sm text-text-secondary p-sm rounded bg-surface-2 border-subtle focus:border-accent-gold"
                />
              </div>
            </details>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="epic-heading text-title-md text-accent-gold cursor-pointer list-none flex items-center justify-between">
                <span>Familiar / Montura</span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="mt-sm flex flex-col gap-xs text-body-sm">
                <input
                  type="text"
                  placeholder="Nombre (ej. Búho familiar)"
                  value={char.companion?.name || ''}
                  onChange={(e) =>
                    update((c) => ({
                      ...c,
                      companion: { ac: 11, hp: 1, maxHp: 1, ...(c.companion || {}), name: e.target.value },
                    }))
                  }
                  className="px-sm py-xs rounded bg-surface-2 border-subtle text-text-primary"
                />
                <div className="grid grid-cols-3 gap-xs">
                  <label className="flex flex-col gap-0.5">
                    <span className="inline-flex items-center gap-1 text-label-sm text-text-secondary">
                      <Icon name="shield" size={14} className="text-accent-gold" />
                      CA
                    </span>
                    <input
                      type="number"
                      value={char.companion?.ac ?? 11}
                      onChange={(e) =>
                        update((c) => ({
                          ...c,
                          companion: { name: 'Familiar', hp: 1, maxHp: 1, ...(c.companion || {}), ac: Number(e.target.value) || 10 },
                        }))
                      }
                      className="px-xs py-xs rounded bg-surface-2 border-subtle text-text-primary tabular-data"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-label-sm text-text-secondary">PG</span>
                    <input
                      type="number"
                      value={char.companion?.hp ?? 1}
                      onChange={(e) =>
                        update((c) => ({
                          ...c,
                          companion: { name: 'Familiar', ac: 11, maxHp: 1, ...(c.companion || {}), hp: Math.max(0, Number(e.target.value) || 0) },
                        }))
                      }
                      className="px-xs py-xs rounded bg-surface-2 border-subtle text-text-primary tabular-data"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-label-sm text-text-secondary">PG Máx</span>
                    <input
                      type="number"
                      min="1"
                      value={char.companion?.maxHp ?? 1}
                      onChange={(e) =>
                        update((c) => ({
                          ...c,
                          companion: { name: 'Familiar', ac: 11, hp: 1, ...(c.companion || {}), maxHp: Math.max(1, Number(e.target.value) || 1) },
                        }))
                      }
                      className="px-xs py-xs rounded bg-surface-2 border-subtle text-text-primary tabular-data"
                    />
                  </label>
                </div>
              </div>
            </details>
          </aside>
        </div>
      </main>


      <DiceTray
        trayOpen={trayOpen}
        setTrayOpen={setTrayOpen}
        rollMode={rollMode}
        setRollMode={setRollMode}
        rollDie={rollDie}
        formulaInput={formulaInput}
        setFormulaInput={setFormulaInput}
        rollCustomFormula={rollCustomFormula}
        log={log}
        clearLog={() => setLog([])}
        readingMode={readingMode}
      />

      {/* Attack modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-sm bg-canvas/80 backdrop-blur-md sm:p-lg"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[calc(100dvh-2rem)] w-full max-w-[32rem] overflow-y-auto bg-surface-1 border-ornate rounded-lg p-sm sm:p-lg shadow-2xl flex flex-col gap-md"
          >
            <div className="flex items-center justify-between border-b border-outline/40 pb-sm">
              <h3 id="modal-title" className="epic-heading text-title-md text-accent-gold sm:text-headline-lg">
                {editingIndex === null ? 'Nuevo Ataque' : 'Editar Ataque'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:text-accent-gold"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <form onSubmit={saveAttack} className="flex flex-col gap-md">
              <div className="flex flex-col gap-xs">
                <label htmlFor="atk-name" className="text-label-lg text-text-secondary">
                  Nombre del Arma o Truco
                </label>
                <input
                  id="atk-name"
                  type="text"
                  required
                  placeholder="Ej. Daga Plateada"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="px-md py-sm rounded bg-surface-2 border-subtle text-text-primary focus:border-accent-gold focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 sm:gap-md">
                <div className="flex flex-col gap-xs">
                  <label htmlFor="atk-bonus" className="text-label-lg text-text-secondary">
                    Bonificador Impacto
                  </label>
                  <input
                    id="atk-bonus"
                    type="number"
                    required
                    value={form.bonus}
                    disabled={form.bonusSource === 'spell'}
                    onChange={(e) => setForm({ ...form, bonus: e.target.value })}
                    className="px-md py-sm rounded bg-surface-2 border-subtle text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-xs">
                  <label htmlFor="atk-dmg" className="text-label-lg text-text-secondary">
                    Dados de Daño
                  </label>
                  <input
                    id="atk-dmg"
                    type="text"
                    required
                    value={form.dmg}
                    onChange={(e) => setForm({ ...form, dmg: e.target.value })}
                    className="px-md py-sm rounded bg-surface-2 border-subtle text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                  />
                </div>
              </div>
              <label className="flex min-h-11 items-center gap-sm text-label-sm text-text-secondary">
                <input
                  type="checkbox"
                  checked={form.bonusSource === 'spell'}
                  onChange={(e) => setForm({
                    ...form,
                    bonusSource: e.target.checked ? 'spell' : 'fixed',
                  })}
                />
                Calcular automáticamente con el atributo mágico (+{getAttackBonus(char, { ...form, bonusSource: 'spell' })})
              </label>
              <div className="flex flex-col gap-xs">
                <label htmlFor="atk-type" className="text-label-lg text-text-secondary">
                  Tipo de Daño
                </label>
                <input
                  id="atk-type"
                  type="text"
                  required
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                  className="px-md py-sm rounded bg-surface-2 border-subtle text-text-primary focus:border-accent-gold focus:outline-none"
                />
              </div>
              <div className="flex flex-col-reverse gap-sm pt-sm border-t border-outline/40 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-11 rounded bg-surface-2 px-md text-label-lg text-text-secondary hover:text-text-primary"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="min-h-11 rounded bg-accent-gold px-lg text-label-lg font-semibold text-on-accent-gold hover:brightness-110"
                >
                  {editingIndex === null ? 'Guardar Ataque' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {promotion?.before.id === char.id && char.level === Number(promotion.before.level) + 1 && (
        <LevelCelebration promotion={promotion} hero={char} onClose={() => setPromotion(null)} />
      )}
      {preview && <LevelUpModal
        preview={preview}
        onClose={() => setLevelUpForm(null)}
        onConfirm={confirmLevelUp}
        char={char}
        form={levelUpForm}
        setForm={setLevelUpForm}
        onRollHitDie={rollLevelUpHitDie}
      />}

      <ConfirmDialog
        open={equipPrompt?.id === char.id && equipPrompt?.inventory === char.inventory}
        title={`¿Equipar ${char.inventory?.[equipPrompt?.index]?.name}?`}
        message={`Se desequipará ${equipPrompt?.replaced.join(', ')}. Seguirá en el inventario.`}
        variant="info"
        confirmLabel="Cambiar equipo"
        onConfirm={() => { toggleEquip(equipPrompt.index, true); setEquipPrompt(null); }}
        onCancel={() => setEquipPrompt(null)}
      />
      <ConfirmDialog
        open={deleteOpen}
        title={`¿Eliminar a ${char.name}?`}
        message="La ficha y todo su progreso se borrarán de este dispositivo. Esta acción no se puede deshacer."
        confirmLabel="Eliminar Ficha"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteOpen(false)}
      />

      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        query={rulesQuery}
        onQueryChange={setRulesQuery}
      />
    </div>
  );
}
