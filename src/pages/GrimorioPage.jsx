import { normalizeText } from '../utils/inventoryFilter';
import { hasGrimoire } from '../utils/spellcasting';
import { CardArt } from '../components/GameArt';
import { playSound } from '../utils/gameSound';
import PlayGuide from '../components/PlayGuide';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Navigate, useParams } from 'react-router-dom';
import Icon from '../components/Icon';
import AppSelect from '../components/AppSelect';
import ConfirmDialog from '../components/ConfirmDialog';
import { useReturn, useVisitState } from '../utils/navigation';
import BeginnerModeToggle from '../components/BeginnerModeToggle';
import BeginnerTip from '../components/BeginnerTip';
import RuleHint from '../components/RuleHint';
import { useGame } from '../context/GameContext';
import { SPELLS } from '../data/dndData';
import { afterSpellCast, freeFeatSpell, preparedIdsFor } from '../utils/subclassSpells';
import { portraitFocusStyle } from '../utils/portraitFocus';
import {
  spellStats,
  castingAbility,
  signed,
  CASTING_LABEL,
  toMetricDistanceText,
  applyRest,
  characterPactSlots,
  characterSpellSlots,
  endConcentration,
} from '../utils/character';
import {
  getSpellAccess,
  preparationBlockReason,
  spellLimits,
  spellUnlock,
  spellCastBlockReason,
} from '../utils/spellcasting';
import { spellCosts } from '../utils/combatSession';
import { spellSave } from '../utils/turnOptions';
import arcaneParchment from '../assets/art/arcane-parchment.jpg';

const levelLabel = (level) => (level === 0 ? 'Truco' : `Nivel ${level}`);

const PACT_SLOT_KEY = 'pact';
const CUSTOM_SPELLS_KEY = 'dd5e-custom-spells-v1';
const SPELL_BLOCK_MESSAGES = {
  class: 'Este conjuro no está disponible para ninguna de tus clases.',
  level: 'Tu personaje aún no puede preparar conjuros de este nivel.',
  down: 'A 0 PG no puedes lanzar conjuros. Revisa tus puntos de golpe en la ficha.',
  incapacitated: 'Un estado te impide actuar. Revisa los estados de tu ficha con el DM.',
  armor: 'Llevas una armadura que no dominas. Quítatela en Equipo para lanzar conjuros.',
  unprepared: 'Pulsa la estrella junto al conjuro para prepararlo.',
  slots: 'No quedan ranuras suficientes. Un descanso largo las recupera. Las de pacto también vuelven con un descanso corto.',
  ritual: 'Este conjuro no se puede lanzar como ritual.',
};

const spellBlockMessage = (reason) => SPELL_BLOCK_MESSAGES[reason] || '';
const spellStatus = {
  class: 'Otra clase', level: 'Nivel insuficiente', down: 'Sin PG',
  incapacitated: 'No puedes actuar', armor: 'Armadura incompatible',
  unprepared: 'Sin preparar', slots: 'Sin ranuras',
};

const loadCustomSpells = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(CUSTOM_SPELLS_KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.map((spell) => ({
          ...spell,
          range: toMetricDistanceText(spell.range),
          desc: toMetricDistanceText(spell.desc),
          upcast: toMetricDistanceText(spell.upcast),
        }))
      : [];
  } catch {
    return [];
  }
};

function FavoriteSpell({ spell }) {
  const { id } = useParams();
  const { characters, updateCharacter } = useGame();
  const favorite = characters.find(c => c.id === id)?.favoriteSpells?.includes(spell.id);
  return <button className="self-start py-xs text-label-sm text-accent-gold" aria-pressed={!!favorite}
    onClick={() => updateCharacter(id, c => {
      const list = c.favoriteSpells || [];
      return { ...c, favoriteSpells: list.includes(spell.id) ? list.filter(key => key !== spell.id) : [...list, spell.id] };
    })}>{favorite ? '♥ Quitar de favoritos' : '♡ Guardar como favorito'}</button>;
}

function extractSpellTarget(spell) {
  const desc = String(spell?.desc || '');
  if (/lanzador|a ti mismo|sobre ti/i.test(spell?.range || '')) return 'Tú mismo';
  if (/criaturas|objetivos|todos los/i.test(desc)) return 'Múltiples criaturas (ver descripción)';
  if (/una criatura|un objetivo|un humanoide/i.test(desc)) return '1 criatura u objetivo';
  if (/toque/i.test(spell?.range || '')) return '1 objetivo al alcance (toque)';
  return 'Según la descripción';
}

function SpellDetails({
  spell,
  char,
  onCast,
  onRitual,
  showCast = true,
  availableLevels = [],
  beginnerMode = false,
  currentConcentration = null,
  castBlockReason = null,
  ritualBlockReason = null,
  spellDc = null,
}) {
  const [chosenSlotKey, setChosenSlotKey] = useState('');
  const [checkedBeforeCasting, setCheckedBeforeCasting] = useState(false);
  const costOptions = char ? spellCosts(char, spell) : [];
  const slotKeyOf = (cost) => `${cost.level}-${cost.pact ? 'pact' : 'std'}`;
  const selectedCost = costOptions.find((item) => slotKeyOf(item) === chosenSlotKey) || costOptions[0] || null;
  const castLevel = spell.level === 0
    ? 0
    : selectedCost?.level ?? (availableLevels[0] || spell.level);
  const ordinary = char ? characterSpellSlots(char) : {};
  const pact = char ? characterPactSlots(char) : [];
  const remainingForSelected = (() => {
    if (!selectedCost) return null;
    if (selectedCost.level === 0) return { label: 'Truco · ilimitado (no gasta ranuras)', remaining: null };
    if (selectedCost.pact) {
      const arr = pact;
      const avail = arr.filter(Boolean).length;
      return { label: `Pacto Nv. ${selectedCost.level} · quedan ${avail}/${arr.length} (tras lanzar: ${Math.max(0, avail - 1)})`, remaining: avail };
    }
    const arr = ordinary[selectedCost.level] || [];
    const avail = arr.filter(Boolean).length;
    return { label: `Ranura Nv. ${selectedCost.level} · quedan ${avail}/${arr.length} (tras lanzar: ${Math.max(0, avail - 1)})`, remaining: avail };
  })();
  const saveAbility = spellSave(spell);
  const targetSummary = extractSpellTarget(spell);

  return (
    <>
      <div className="grid grid-cols-2 gap-sm text-body-sm">
        {[
          ['Tiempo de Lanzamiento', spell.time],
          ['Alcance', spell.range],
          ['Objetivo', targetSummary],
          ['Componentes', spell.comp],
          ['Duración', spell.dur],
          ['Concentración', spell.conc ? (currentConcentration && currentConcentration !== spell.name ? `Sí (reemplaza ${currentConcentration})` : 'Sí (1 a la vez)') : 'No'],
          ['Salvación', saveAbility ? `${saveAbility.toUpperCase()}${spellDc ? ` · CD ${spellDc}` : ''}` : 'Sin salvación indicada'],
          ['Coste y restantes', remainingForSelected ? remainingForSelected.label : spell.level === 0 ? 'Truco · sin coste' : `Requiere ranura Nv. ${spell.level}+ (0 disponibles)`],
        ].map(([label, value]) => (
          <div key={label} className="p-sm rounded bg-surface-2 border-subtle">
            <span className="text-label-sm text-text-secondary block">{label}</span>
            <span className="text-text-primary font-medium [overflow-wrap:anywhere]">{value}</span>
          </div>
        ))}
      </div>

      <FavoriteSpell spell={spell}/>
      <p className="text-body-md text-text-secondary leading-relaxed">{spell.desc}</p>

      {beginnerMode && showCast && (!castBlockReason || (spell.ritual && !ritualBlockReason)) && (
        <section className="rounded-lg border border-accent-gold/35 bg-accent-gold/5 p-sm">
          <h3 className="text-label-lg font-semibold text-accent-gold">Antes de lanzar</h3>
          <ul className="mt-xs list-disc space-y-1 pl-lg text-label-sm text-text-secondary">
            <li>Comprueba el alcance y quién puede ser objetivo.</li>
            <li>El tiempo de lanzamiento indica si consume acción, acción adicional o más tiempo.</li>
            <li>
              {spell.conc
                ? currentConcentration
                  ? `Este conjuro requiere concentración y reemplazará «${currentConcentration}».`
                  : 'Este conjuro requiere concentración. Solo puedes mantener uno a la vez.'
                : 'Este conjuro no requiere concentración.'}
            </li>
            {spell.comp?.includes('M') && <li>Necesitas los componentes materiales que indique la descripción.</li>}
          </ul>
          <label className="mt-xs flex min-h-11 items-center gap-sm text-label-sm text-text-primary">
            <input
              type="checkbox"
              checked={checkedBeforeCasting}
              onChange={(event) => setCheckedBeforeCasting(event.target.checked)}
            />
            Ya revisé alcance, objetivo y coste.
          </label>
          {spell.conc && (
            <details className="mt-xs rounded bg-surface-2/60 px-sm">
              <summary className="min-h-11 cursor-pointer py-sm text-label-sm font-semibold text-accent-gold">
                ¿Qué significa concentración?
              </summary>
              <p className="pb-sm text-label-sm text-text-secondary">
                Mantén un solo conjuro de concentración a la vez. Si recibes daño, podrías tener que
                superar una salvación de Constitución para mantenerlo.
              </p>
            </details>
          )}
        </section>
      )}

      {showCast && castBlockReason && (
        <p className="rounded bg-semantic-warning/10 px-sm py-xs text-label-sm text-semantic-warning" role="status">
          {spellBlockMessage(castBlockReason)}
        </p>
      )}
      {showCast && spell.ritual && ritualBlockReason && ritualBlockReason !== castBlockReason && (
        <p className="rounded bg-semantic-warning/10 px-sm py-xs text-label-sm text-semantic-warning" role="status">
          Ritual: {spellBlockMessage(ritualBlockReason)}
        </p>
      )}

      <div className="p-md rounded bg-surface-2 border-subtle text-body-sm">
        <span className="epic-heading text-label-sm text-accent-gold block mb-xs">
          A Niveles Superiores
        </span>
        <span className="text-text-secondary">{spell.upcast}</span>
      </div>

      {showCast && !castBlockReason && spell.level > 0 && castLevel > spell.level && (
        <p className="text-label-sm text-accent-gold">
          Se gastará {selectedCost?.pact ? `1 ranura de Pacto (nivel ${castLevel})` : `1 ranura de nivel ${castLevel}`}.
        </p>
      )}
      {showCast && !castBlockReason && spell.level > 0 && costOptions.length > 1 && (
        <div className="flex flex-col gap-xs">
          <span className="text-label-sm text-text-secondary">Espacio a consumir</span>
          <div className="flex items-center gap-xs flex-wrap">
            {costOptions.map((option) => {
              const key = slotKeyOf(option);
              const isSelected = key === slotKeyOf(selectedCost);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => { setChosenSlotKey(key); setCheckedBeforeCasting(false); }}
                  className={`min-h-11 px-sm rounded text-label-sm font-semibold tabular-data ${
                    isSelected
                      ? 'bg-semantic-magic text-on-semantic-magic'
                      : 'bg-surface-2 border-subtle text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {option.pact ? `Pacto Nv. ${option.level}` : `Nv. ${option.level}`}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {showCast && (
        <div className="flex flex-col gap-xs">
          <button
            type="button"
            onClick={() => { if (onCast(castLevel, selectedCost?.pact ?? false)) setCheckedBeforeCasting(false); }}
            disabled={Boolean(castBlockReason) || (beginnerMode && !checkedBeforeCasting)}
            className="min-h-11 w-full py-sm rounded bg-semantic-magic text-on-semantic-magic font-semibold text-label-lg hover:brightness-110 disabled:opacity-45"
          >
            {spell.level === 0
              ? 'Lanzar truco (sin coste)'
              : selectedCost?.pact
                ? `Lanzar con Pacto (Nivel ${castLevel})`
                : `Lanzar Conjuro (Nivel ${castLevel})`}
          </button>
          {spell.ritual && onRitual && (
            <button
              type="button"
              onClick={() => { if (onRitual()) setCheckedBeforeCasting(false); }}
              disabled={Boolean(ritualBlockReason) || (beginnerMode && !checkedBeforeCasting)}
              className="min-h-11 w-full py-xs rounded bg-surface-2 border border-accent-gold/50 text-accent-gold font-semibold text-label-sm hover:bg-surface-hover disabled:opacity-45"
            >
              Lanzar como Ritual (+10 min, sin ranura)
            </button>
          )}
        </div>
      )}
    </>
  );
}

export default function GrimorioPage() {
  const { id } = useParams();
  const goBack = useReturn('/hoja/' + id);
  const { characters, updateCharacter, toast, beginnerMode, campaignState } = useGame();
  const [pendingConcentrationConfirm, setPendingConcentrationConfirm] = useState(null);
  const [filter, setFilter] = useVisitState('spellFilter', 'all');
  const [schoolFilter, setSchoolFilter] = useVisitState('schoolFilter', 'all');
  const [usage, setUsage] = useVisitState('spellUsage', 'any');
  const [scope, setScope] = useVisitState('spellScope', 'mine');
  const [concOnly, setConcOnly] = useVisitState('concOnly', false);
  const [query, setQuery] = useVisitState('spellQuery', '');
  const [selectedId, setSelectedId] = useVisitState('selectedSpell', 2);
  const [detailOpen, setDetailOpen] = useState(false);
  const [customSpells, setCustomSpells] = useState(loadCustomSpells);
  const [homebrewOpen, setHomebrewOpen] = useState(false);
  const [homebrewForm, setHomebrewForm] = useState({
    name: '',
    level: 1,
    school: 'Evocación',
    time: '1 acción',
    range: '18 m',
    comp: 'V, S',
    dur: 'Instantáneo',
    conc: false,
    ritual: false,
    desc: '',
    upcast: 'Sin mejora adicional.',
  });
  const searchRef = useRef(null);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_SPELLS_KEY, JSON.stringify(customSpells));
    } catch {
      /* storage unavailable */
    }
  }, [customSpells]);

  const char = characters.find((c) => c.id === id);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape' && homebrewOpen) setHomebrewOpen(false);
      else if (e.key === 'Escape' && detailOpen) setDetailOpen(false);
      if (homebrewOpen || (detailOpen && window.matchMedia('(max-width: 1023px)').matches)) return;
      if (
        e.key === '/' &&
        !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [detailOpen, homebrewOpen]);

  if (!char) return <Navigate to="/" replace />;
  if (!hasGrimoire(char)) return <Navigate to={`/hoja/${char.id}`} replace />;

  const { dc, attack } = spellStats(char);
  const magicAbility = castingAbility(char);
  const preparedIds = preparedIdsFor(char);
  const allSpells = [...SPELLS, ...customSpells];
  const spellAccess = getSpellAccess(char);
  const limits = spellLimits(char);
  const countPrepared = (cantrip) => allSpells.filter(
    (spell) => (spell.level === 0) === cantrip && preparedIds.includes(spell.id) &&
      !spellAccess.granted.has(spell.id) && !spellAccess.styleSpells.has(spell.id) &&
      !preparationBlockReason(spell, spellAccess),
  ).length;
  const preparedSpellCount = countPrepared(false);
  const cantripCount = countPrepared(true);
  const suggestedPreparedMax = limits.spells;

  const togglePrepared = (spell) => {
    if (spellAccess.granted.has(spell.id)) return;
    if (preparedIds.includes(spell.id)) {
      updateCharacter(char.id, (c) => ({
        ...c,
        preparedSpells: (c.preparedSpells || []).filter((id) => id !== spell.id),
      }));
      return;
    }
    const reason = preparationBlockReason(spell, spellAccess);
    if (reason) {
      toast(spellBlockMessage(reason), 'danger');
      return;
    }
    if (spell.level === 0 && cantripCount >= limits.cantrips && !spellAccess.styleSpells.has(spell.id)) {
      // Los trucos de estilo de combate no cuentan contra este límite.
      const styleClass = [['Guerrero bendito', 'Clérigo'], ['Guerrero druídico', 'Druida']]
        .some(([style, owner]) => char.fightingStyles?.includes(style) && spell.classes?.includes(owner));
      if (!styleClass) {
        toast(`Ya tienes tus ${limits.cantrips} trucos. Quita uno antes de elegir otro.`, 'danger');
        return;
      }
    }
    if (spell.level > 0 && preparedSpellCount >= suggestedPreparedMax) {
      toast(
        `Has alcanzado el límite de ${suggestedPreparedMax} conjuros preparados. Quita uno antes de preparar otro.`,
        'danger',
      );
      return;
    }
    updateCharacter(char.id, (c) => {
      const current = c.preparedSpells || [];
      return current.includes(spell.id)
        ? c
        : { ...c, preparedSpells: [...current, spell.id] };
    });
  };

  const schools = [...new Set(allSpells.map((s) => s.school))].sort((a, b) => a.localeCompare(b, 'es'));

  // 'mine': lo que puede aprender hoy; 'next': lo que desbloqueará al subir; 'all': todo el compendio.
  const inScope = (spell) => {
    if (scope === 'all') return true;
    const reason = preparationBlockReason(spell, spellAccess);
    if (scope === 'next') return reason === 'level';
    return !reason || preparedIds.includes(spell.id);
  };

  const matching = allSpells.filter(
    (s) =>
      inScope(s) &&
      (filter === 'all' ||
        (filter === 'prepared' ? preparedIds.includes(s.id) : String(s.level) === filter)) &&
      (schoolFilter === 'all' || s.school === schoolFilter) &&
      (!concOnly || s.conc) &&
      normalizeText(s.name).includes(normalizeText(query)),
  ).sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'es'));

  const favorites = char.favoriteSpells || [];
  const spellLevels = [...new Set(allSpells.filter(inScope).map((s) => s.level))].sort((a, b) => a - b);

  const addHomebrewSpell = (e) => {
    e.preventDefault();
    const name = homebrewForm.name.trim();
    if (!name) return;
    const spell = {
      ...homebrewForm,
      id: `custom-${Date.now()}`,
      name,
      level: Number(homebrewForm.level) || 0,
      custom: true,
    };
    setCustomSpells((prev) => [...prev, spell]);
    setSelectedId(spell.id);
    setHomebrewOpen(false);
    setHomebrewForm({
      name: '',
      level: 1,
      school: 'Evocación',
      time: '1 acción',
      range: '18 m',
      comp: 'V, S',
      dur: 'Instantáneo',
      conc: false,
      ritual: false,
      desc: '',
      upcast: 'Sin mejora adicional.',
    });
    toast(`Conjuro creado: ${name}`, 'magic');
  };

  const deleteCustomSpell = (spellId) => {
    setCustomSpells((prev) => prev.filter((s) => s.id !== spellId));
    toast('Conjuro personalizado eliminado', 'danger');
  };

  const pendingSpellProposals = Object.values(campaignState?.combatSession?.proposals || {}).filter(
    (proposal) => proposal && !proposal.status && proposal.hero === char.id && proposal.kind === 'spell',
  );

  const executeCastAtomically = (spell, targetLevel, usePact, ritual = false) => {
    const desired = Math.max(spell.level, Number(targetLevel) || spell.level);
    let outcome = null;
    const ok = updateCharacter(char.id, (c) => {
      const next = { ...c };
      const freeFeat = !ritual && spell.level > 0 && freeFeatSpell(c, spell.id);
      if (freeFeat) {
        next.traits = (c.traits || []).map(trait => trait === freeFeat ? {
          ...trait,
          freeSpellUses: { ...trait.freeSpellUses, [spell.id]: Number(trait.freeSpellUses?.[spell.id] || 0) - 1 },
        } : trait);
        outcome = 'beneficio de dote (sin ranura)';
      } else if (!ritual && spell.level > 0) {
        if (usePact && c.pactLevel && desired <= c.pactLevel) {
          const pact = [...characterPactSlots(c)];
          const pactIdx = pact.findIndex(Boolean);
          if (pactIdx === -1) return c;
          pact[pactIdx] = false;
          next.slots = characterSpellSlots(c);
          next.pactSlots = pact;
          outcome = `ranura de Pacto nivel ${c.pactLevel}`;
        } else {
          const ordinary = characterSpellSlots(c);
          const ownSlots = [...(ordinary[desired] || [])];
          const ownIdx = ownSlots.findIndex(Boolean);
          if (ownIdx !== -1) {
            ownSlots[ownIdx] = false;
            next.slots = { ...ordinary, [desired]: ownSlots };
            outcome = `ranura nivel ${desired}`;
          } else if (c.pactLevel && desired <= c.pactLevel) {
            const pact = [...characterPactSlots(c)];
            const pactIdx = pact.findIndex(Boolean);
            if (pactIdx === -1) return c;
            pact[pactIdx] = false;
            next.slots = ordinary;
            next.pactSlots = pact;
            outcome = `ranura de Pacto nivel ${c.pactLevel}`;
          } else {
            return c;
          }
        }
      }
      if (spell.conc) {
        next.concentration = spell.name;
        next.concentrationId = crypto.randomUUID();
      }
      if (!outcome) outcome = ritual ? 'ritual' : 'truco';
      return afterSpellCast(next, spell, ritual || !spell.level ? 0 :
        next.pactSlots !== c.pactSlots ? c.pactLevel : desired);
    });
    if (!ok || !outcome) {
      toast(`Sin ranuras de nivel ${desired} disponibles. No se modificó la ficha.`, 'danger');
      return false;
    }
    playSound('magic');
    if (ritual) toast(`Ritual lanzado: ${spell.name} (+10 min, sin gastar ranura)`, 'gold');
    else if (spell.level === 0) toast(`Truco lanzado: ${spell.name}`, 'magic');
    else toast(`Conjuro lanzado: ${spell.name} (${outcome})`, 'magic');
    return true;
  };

  const castRitual = (spell) => {
    const blockReason = getSpellBlockReason(spell, spell.level, true);
    if (blockReason) {
      toast(spellBlockMessage(blockReason), 'danger');
      return false;
    }
    if (spell.conc && char.concentration && char.concentration !== spell.name) {
      setPendingConcentrationConfirm({ spell, targetLevel: spell.level, usePact: false, ritual: true });
      return false;
    }
    return executeCastAtomically(spell, spell.level, false, true);
  };

  const castSpell = (spell, targetLevel = spell.level, usePact = false) => {
    const desired = Math.max(spell.level, Number(targetLevel) || spell.level);
    const blockReason = getSpellBlockReason(spell, desired);
    if (blockReason) {
      toast(spellBlockMessage(blockReason), 'danger');
      return false;
    }
    if (spell.conc && char.concentration && char.concentration !== spell.name) {
      setPendingConcentrationConfirm({ spell, targetLevel: desired, usePact, ritual: false });
      return false;
    }
    return executeCastAtomically(spell, desired, usePact, false);
  };

  const restoreSlots = () => {
    if (char.dead || char.deathSaves?.dead) return toast('Un descanso no resucita al personaje.', 'gold');
    if (!updateCharacter(char.id, (c) => applyRest(c, 'long'))) return;
    toast('Descanso largo completado en toda la ficha. Se recuperan las ranuras y termina la concentración.', 'heal');
  };

  const openDetail = (spell) => {
    setSelectedId(spell.id);
    setDetailOpen(true);
  };

  const isPact = Boolean(char.pactLevel);
  const ordinarySlots = characterSpellSlots(char);
  const pactSlots = characterPactSlots(char);
  const availableCastingLevels = [...new Set(
    Object.entries(ordinarySlots)
      .filter(([, slots]) => Array.isArray(slots) && slots.some(Boolean))
      .map(([lvl]) => Number(lvl))
      .concat(pactSlots.some(Boolean) && char.pactLevel ? [char.pactLevel] : []),
  )].filter(Number.isFinite).sort((a, b) => a - b);
  const getSpellBlockReason = (spell, targetLevel = spell.level, ritual = false) =>
    spellCastBlockReason({
      spell,
      ...spellAccess,
      preparedSpellIds: preparedIds,
      availableLevels: availableCastingLevels,
      targetLevel,
      ritual,
    });
  const spells = matching.filter(s => {
    if (usage === 'favorites') return favorites.includes(s.id);
    if (usage === 'ritual') return s.ritual;
    if (usage === 'reaction') return /reacci|reaction/i.test(s.time);
    if (usage === 'bonus') return /adicional|bonus/i.test(s.time);
    if (usage === 'available') return !getSpellBlockReason(s) || (s.ritual && !getSpellBlockReason(s, s.level, true));
    return true;
  });
  const selected = spells.find(s => s.id === selectedId) || spells[0];
  const tierLabel = (lvl) =>
    lvl === PACT_SLOT_KEY ? `Pacto (Nv. ${char.pactLevel})` : `Nivel ${lvl}`;
  const slotSummary = [
    ...Object.keys(ordinarySlots).map((lvl) => {
      const arr = ordinarySlots[lvl];
      return {
        lvl,
        label: tierLabel(lvl),
        sub: 'Recupera en Descanso Largo',
        available: arr.filter(Boolean).length,
        total: arr.length,
        pact: false,
      };
    }),
    ...(isPact && pactSlots.length
      ? [{
          lvl: PACT_SLOT_KEY,
          label: `Pacto (Nv. ${char.pactLevel})`,
          sub: 'Recupera en Descanso Corto',
          available: pactSlots.filter(Boolean).length,
          total: pactSlots.length,
          pact: true,
        }]
      : []),
  ];

  return (
    <div className="relative min-h-screen bg-canvas text-text-primary antialiased">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-[0.12]"
        style={{
          backgroundImage: `url(${arcaneParchment})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <button onClick={goBack} title="Volver" className="group flex items-center gap-sm text-left min-w-0">
            <Icon name="arrow_back" className="text-accent-gold" />
            <div className="relative w-14 h-14 md:w-16 md:h-16 rounded-xl overflow-hidden border-ornate shrink-0 bg-surface-2 flex items-center justify-center text-accent-gold">
              <Icon name={char.icon || 'shield_person'} size={22} className="absolute" />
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
            </div>
            <div className="min-w-0">
              <h1 className="fantasy-title epic-heading font-display text-title-lg text-text-primary truncate sm:text-headline-lg">
                Grimorio de {char.name}
              </h1>
              <p className="text-body-sm text-text-secondary truncate">
                {char.classLine} · Aptitud Mágica: {CASTING_LABEL[magicAbility]}
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-md">
            <BeginnerModeToggle />
            {beginnerMode && (
              <BeginnerTip compact title="Usar el grimorio">
                La estrella prepara un conjuro y el corazón lo guarda en favoritos. En «Ver y lanzar», revisa el coste y marca la casilla para confirmar. «Ver opciones» explica qué falta. Los trucos se lanzan sin ranura.
              </BeginnerTip>
            )}
            <div className="px-md py-xs rounded bg-surface-2 border border-semantic-magic/50 flex items-center gap-sm">
              <span className="text-label-sm text-text-secondary uppercase">CD Salvación</span>
              <RuleHint term="CD" label="?" />
              <span className="font-stat text-stat-lg text-text-primary tabular-data">{dc}</span>
            </div>
            <div className="px-md py-xs rounded bg-surface-2 border border-semantic-magic/50 flex items-center gap-sm">
              <span className="text-label-sm text-text-secondary uppercase">Ataque Mágico</span>
              <span className="font-stat text-stat-lg text-accent-gold tabular-data">{signed(attack)}</span>
            </div>
            {char.concentration ? (
              <button
                onClick={() => updateCharacter(char.id, endConcentration)}
                title="Terminar concentración"
                className="px-md py-xs rounded bg-surface-2 border border-semantic-magic/50 flex items-center gap-sm hover:bg-surface-hover"
              >
                <Icon name="flare" size={16} className="text-semantic-magic" />
                <span className="text-label-sm text-text-primary font-semibold">
                  Concentración: {char.concentration}
                </span>
                <Icon name="close" size={14} className="text-text-secondary" />
              </button>
            ) : (
              <span className="px-md py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-secondary">
                Sin concentración
              </span>
            )}
            <RuleHint term="Concentración" label="¿Concentración?" />
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-[1440px] mx-auto px-md sm:px-lg py-lg pb-24 flex flex-col gap-lg page-enter">
        <PlayGuide topic="spells"/>
        {pendingSpellProposals.length > 0 && (
          <aside role="status" className="rounded-lg border border-semantic-magic/45 bg-semantic-magic/10 p-md text-body-sm text-text-primary">
            <strong className="text-semantic-magic">Solicitud de conjuro pendiente del DM:</strong>{' '}
            Tienes {pendingSpellProposals.length} conjuro{pendingSpellProposals.length === 1 ? '' : 's'} enviado{pendingSpellProposals.length === 1 ? '' : 's'} en la mesa compartida. Los espacios no se descuentan hasta que el DM lo apruebe.
          </aside>
        )}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-md">
          {slotSummary.length > 0 && (
            <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-sm">
              <RuleHint term="Ranuras" label="¿Qué es una ranura?" />
              <button
                type="button"
                onClick={restoreSlots}
                className="inline-flex items-center gap-xs px-md py-xs rounded bg-surface-2 border border-semantic-magic/50 text-semantic-magic text-label-sm font-semibold hover:bg-surface-hover"
              >
                <Icon name="hotel" size={16} />
                Descanso largo de la ficha
              </button>
            </div>
          )}
          {slotSummary.map((slot) => (
            <div
              key={slot.lvl}
              className={`bg-surface-1 rounded-lg p-md flex items-center justify-between ${
                slot.pact ? 'border border-semantic-magic/50' : 'border-subtle'
              }`}
            >
              <div>
                <span className="epic-heading text-title-md text-text-primary block">{slot.label}</span>
                <span className="text-label-sm text-text-secondary">{slot.sub}</span>
              </div>
              <span
                className={`font-stat text-stat-lg tabular-data ${
                  slot.pact ? 'text-text-primary' : 'text-accent-gold'
                }`}
              >
                {slot.available} / {slot.total}
              </span>
            </div>
          ))}
          {slotSummary.length === 0 && (
            <div className="md:col-span-3 bg-surface-1 border-subtle rounded-lg p-md text-body-sm text-text-secondary">
              Este personaje no dispone de espacios de conjuro.
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <section className="lg:col-span-7 bg-surface-1 border-subtle rounded-lg p-lg flex flex-col gap-md">
            <div className="flex flex-wrap items-center justify-between gap-sm">
              <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-xs overflow-x-auto pb-1 [scrollbar-width:thin] lg:flex-wrap lg:overflow-visible" role="group" aria-label="Filtrar conjuros por preparación y nivel">
                {[
                  ['all', 'Todos'],
                  ['prepared', `Preparados (${preparedSpellCount}/${suggestedPreparedMax}) · Trucos (${cantripCount}/${limits.cantrips})`],
                  ...spellLevels.map((lvl) => [String(lvl), lvl === 0 ? 'Trucos' : `Nivel ${lvl}`]),
                ].map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setFilter(key)}
                    aria-label={label}
                    className={`min-h-11 shrink-0 whitespace-nowrap px-md rounded-full text-label-sm ${
                      filter === key
                        ? 'bg-accent-gold text-on-accent-gold font-semibold'
                        : 'bg-surface-2 text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <details className="min-w-0 rounded-lg border border-outline/30 bg-surface-2/50 px-sm py-xs">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-xs text-label-sm font-semibold text-text-secondary [&::-webkit-details-marker]:hidden">
                  <Icon name="filter_list" size={17} className="text-accent-gold" />
                  Más filtros
                  {(usage !== 'any' || schoolFilter !== 'all' || concOnly) && (
                    <span className="rounded-full bg-semantic-magic/15 px-xs py-0.5 text-label-sm text-semantic-magic">Activos</span>
                  )}
                  <Icon name="expand_more" size={17} className="ml-auto text-accent-gold" />
                </summary>
                <div className="flex flex-wrap items-center gap-xs pb-xs">
                  <AppSelect
                    ariaLabel="Uso del conjuro"
                    value={usage}
                    onChange={setUsage}
                    className="min-w-[10.5rem]"
                    options={[
                      { value: 'any', label: 'Cualquier uso' },
                      { value: 'available', label: 'Disponibles ahora' },
                      { value: 'reaction', label: 'Reacción' },
                      { value: 'bonus', label: 'Acción adicional' },
                      { value: 'ritual', label: 'Rituales' },
                      { value: 'favorites', label: 'Favoritos' },
                    ]}
                  />
                  <AppSelect
                    ariaLabel="Filtrar por escuela"
                    value={schoolFilter}
                    onChange={setSchoolFilter}
                    className="min-w-[10.5rem]"
                    options={[
                      { value: 'all', label: 'Todas las escuelas' },
                      ...schools.map((sch) => ({ value: sch, label: sch })),
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => setConcOnly((v) => !v)}
                    className={`min-h-11 px-sm py-xs rounded text-label-sm font-semibold border ${
                      concOnly
                        ? 'bg-semantic-magic/20 border-semantic-magic text-semantic-magic'
                        : 'bg-surface-2 border-subtle text-text-secondary hover:text-text-primary'
                    }`}
                  >
                    Concentración
                  </button>
                </div>
              </details>
              <div className="flex items-center gap-xs flex-wrap">
                <button
                  type="button"
                  onClick={() => setHomebrewOpen(true)}
                  className="inline-flex min-h-11 items-center gap-xs px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  <Icon name="add" size={14} />
                  Nuevo
                </button>
              </div>
              <div className="flex flex-wrap gap-xs" role="group" aria-label="Qué conjuros mostrar">
                {[['mine', 'Los de mi nivel'], ['next', 'Próximos niveles'], ['all', 'Todos']].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={scope === value}
                    onClick={() => { setScope(value); setFilter('all'); }}
                    className={`min-h-11 rounded border px-sm text-label-sm font-semibold ${
                      scope === value
                        ? 'bg-accent-gold/15 border-accent-gold text-accent-gold'
                        : 'bg-surface-2 border-subtle text-text-secondary'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar conjuro... (/)"
                aria-label="Buscar conjuro"
                className="px-md py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
              />
            </div>

            {preparedSpellCount > suggestedPreparedMax && (
              <p
                role="status"
                className="rounded border border-semantic-warning/40 bg-semantic-warning/10 px-sm py-xs text-label-sm text-semantic-warning"
              >
                Tienes {preparedSpellCount} conjuros preparados y tu límite sugerido es{' '}
                {suggestedPreparedMax}. Puedes quitar conjuros, pero no preparar otros hasta estar
                dentro del límite.
              </p>
            )}

            <div className="flex flex-col divide-y divide-outline/20">
              {spells.map((spell) => {
                const castBlockReason = getSpellBlockReason(spell);
                const prepareBlock = !preparedIds.includes(spell.id) && preparationBlockReason(spell, spellAccess);
                const ritualBlockReason = spell.ritual
                  ? getSpellBlockReason(spell, spell.level, true)
                  : null;
                const canCast = !castBlockReason;
                const canCastRitual = spell.ritual && !ritualBlockReason;
                const showOptions = beginnerMode || !canCast || (spell.level && !availableCastingLevels.includes(spell.level)) || spell.conc;
                const actionLabel = !canCast ? 'Ver opciones' : showOptions ? 'Ver y lanzar' : 'Lanzar';
                return (
                  <div
                    key={spell.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openDetail(spell)}
                    onKeyDown={(e) => e.target === e.currentTarget && e.key === 'Enter' && openDetail(spell)}
                    className={`spell-card py-sm px-sm cursor-pointer hover:bg-surface-2 rounded transition-colors ${
                      selected.id === spell.id ? 'bg-surface-2 border-l-2 border-accent-gold' : ''
                    }`}
                  >
                    <CardArt spell={spell} />
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-sm">
                        <span className="font-semibold text-text-primary text-body-md break-words">
                          {spell.name}
                        </span>
                        {spellAccess.granted.has(spell.id) && <span className="text-label-sm text-accent-gold">Siempre preparado · Subclase</span>}
                        {spell.conc && (
                          <span className="px-xs py-0.5 rounded bg-semantic-magic text-on-semantic-magic text-label-sm font-bold">
                            C
                          </span>
                        )}
                        {spell.ritual && (
                          <span className="px-xs py-0.5 rounded bg-accent-gold/20 border border-accent-gold/50 text-accent-gold text-label-sm font-bold">
                            R
                          </span>
                        )}
                      </div>
                      <span className="text-label-sm text-text-secondary">
                        {beginnerMode
                          ? `${levelLabel(spell.level)} · ${spell.school} · ${
                              canCast ? spell.level === 0 ? 'Sin coste de ranura' : 'Usa una ranura'
                                : canCastRitual ? 'Disponible como ritual' : spellStatus[castBlockReason]
                            }${spell.conc ? ' · Concentración' : ''}${spell.ritual ? ' · Ritual' : ''}`
                          : `${levelLabel(spell.level)} · ${spell.school} · ${spell.time}`}
                      </span>
                      {scope === 'next' && spellUnlock(spell, char) && (
                        <span className="block text-label-sm text-accent-gold">
                          Se desbloquea: {spellUnlock(spell, char).className} nivel {spellUnlock(spell, char).level}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-xs shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePrepared(spell);
                        }}
                        disabled={Boolean(prepareBlock) || spellAccess.granted.has(spell.id)}
                        title={prepareBlock ? spellBlockMessage(prepareBlock) : undefined}
                        aria-label={
                          spellAccess.granted.has(spell.id) ? spell.name + ' siempre preparado por subclase' : preparedIds.includes(spell.id)
                            ? `Quitar ${spell.name} de preparados`
                            : `Preparar ${spell.name}`
                        }
                        className={`min-h-11 min-w-11 rounded flex items-center justify-center border transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                          preparedIds.includes(spell.id)
                            ? 'bg-accent-gold/15 border-accent-gold text-accent-gold'
                            : 'bg-surface-2 border-subtle text-text-muted hover:text-accent-gold'
                        }`}
                      >
                        <Icon name={preparedIds.includes(spell.id) ? 'star' : 'star_border'} size={16} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (showOptions) openDetail(spell);
                          else castSpell(spell);
                        }}
                        aria-label={
                          !canCast
                            ? `Ver opciones de ${spell.name}: ${spellBlockMessage(castBlockReason)}`
                            : `${actionLabel} ${spell.name}`
                        }
                        className="min-h-11 px-md py-xs rounded bg-surface-1 border border-accent-gold/40 text-accent-gold hover:bg-surface-hover text-label-sm font-semibold shrink-0"
                      >
                        {actionLabel}
                      </button>
                    </div>
                  </div>
                );
              })}
              {spells.length === 0 && (
                <div className="py-md text-body-sm text-text-secondary">
                  <p>{usage === 'favorites' && !favorites.length ? 'Todavía no has guardado favoritos.' : 'Sin conjuros que coincidan.'}</p>
                  <button className="py-sm text-accent-gold" onClick={() => {
                    setQuery(''); setUsage('any'); setFilter('all'); setSchoolFilter('all'); setConcOnly(false); setDetailOpen(false);
                  }}>Limpiar filtros</button>
                </div>
              )}
            </div>
          </section>

          {selected && <aside className="hidden lg:flex lg:col-span-5 bg-surface-1 border-ornate rounded-lg p-lg flex-col gap-md sticky top-32 max-h-[calc(100dvh-9.5rem)] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-sm border-b border-outline/40 pb-md">
              <CardArt spell={selected} />
              <div className="min-w-0 flex-1 break-words">
                <span className="text-label-sm text-accent-gold uppercase tracking-wider">
                  {levelLabel(selected.level)} · {selected.school}
                </span>
                <h2 className="epic-heading text-headline-lg text-text-primary mt-xs">
                  {selected.name}
                </h2>
              </div>
              {selected.custom && (
                <button
                  type="button"
                  onClick={() => deleteCustomSpell(selected.id)}
                  aria-label="Eliminar conjuro personalizado"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded bg-surface-2 border-subtle text-text-secondary hover:text-semantic-danger"
                >
                  <Icon name="delete" size={16} />
                </button>
              )}
            </div>

            <SpellDetails
              key={selected.id}
              spell={selected}
              char={char}
              spellDc={dc}
              availableLevels={availableCastingLevels.filter((lvl) => lvl >= selected.level)}
              castBlockReason={getSpellBlockReason(selected)}
              ritualBlockReason={
                selected.ritual ? getSpellBlockReason(selected, selected.level, true) : null
              }
              onCast={(lvl, usePact) => castSpell(selected, lvl, usePact)}
              onRitual={() => castRitual(selected)}
              beginnerMode={beginnerMode}
              currentConcentration={char.concentration}
            />
          </aside>}

          {detailOpen && selected && selected.id === selectedId && createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="spell-detail-title"
              onClick={() => setDetailOpen(false)}
              className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto overscroll-contain p-sm pb-[max(0.5rem,env(safe-area-inset-bottom))] bg-canvas/80 backdrop-blur-md sm:items-center sm:p-lg lg:hidden"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-1 border-ornate rounded-lg p-sm sm:p-lg w-full max-w-[28rem] max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain flex flex-col gap-md"
              >
                <div className="flex items-start justify-between gap-sm border-b border-outline/40 pb-md">
                  <CardArt spell={selected} />
                  <div className="min-w-0 flex-1 break-words">
                    <span className="text-label-sm text-accent-gold uppercase tracking-wider">
                      {levelLabel(selected.level)} · {selected.school}
                    </span>
                    <h2 id="spell-detail-title" className="epic-heading text-title-md text-text-primary mt-xs sm:text-headline-lg">
                      {selected.name}
                    </h2>
                  </div>
                  <button
                    onClick={() => setDetailOpen(false)}
                    aria-label="Cerrar detalles del conjuro"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:text-accent-gold"
                  >
                    <Icon name="close" size={20} />
                  </button>
                </div>
                <SpellDetails
                  key={selected.id}
                  spell={selected}
                  char={char}
                  spellDc={dc}
                  availableLevels={availableCastingLevels.filter((lvl) => lvl >= selected.level)}
                  castBlockReason={getSpellBlockReason(selected)}
                  ritualBlockReason={
                    selected.ritual ? getSpellBlockReason(selected, selected.level, true) : null
                  }
                  onCast={(lvl, usePact) => {
                    if (castSpell(selected, lvl, usePact)) setDetailOpen(false);
                  }}
                  onRitual={() => {
                    if (castRitual(selected)) setDetailOpen(false);
                  }}
                  beginnerMode={beginnerMode}
                  currentConcentration={char.concentration}
                />
              </div>
            </div>, document.body
          )}

          {homebrewOpen && createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="homebrew-spell-title"
              onClick={() => setHomebrewOpen(false)}
              className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto overscroll-contain p-sm bg-canvas/80 backdrop-blur-md sm:p-lg"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="bg-surface-1 border-ornate rounded-lg p-sm sm:p-lg w-full max-w-[30rem] max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-2xl"
              >
                <div className="flex items-center justify-between border-b border-outline/40 pb-md mb-md">
                  <h2 id="homebrew-spell-title" className="epic-heading text-title-md text-accent-gold sm:text-headline-lg">
                    Nuevo Conjuro Homebrew
                  </h2>
                  <button
                    onClick={() => setHomebrewOpen(false)}
                    aria-label="Cerrar modal"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center rounded text-text-secondary hover:text-accent-gold"
                  >
                    <Icon name="close" size={20} />
                  </button>
                </div>
                <form onSubmit={addHomebrewSpell} className="flex flex-col gap-sm">
                  <input
                    type="text"
                    required
                    placeholder="Nombre del conjuro"
                    value={homebrewForm.name}
                    onChange={(e) => setHomebrewForm((f) => ({ ...f, name: e.target.value }))}
                    className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                  />
                  <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <input
                      type="number"
                      min="0"
                      max="9"
                      value={homebrewForm.level}
                      onChange={(e) => setHomebrewForm((f) => ({ ...f, level: e.target.value }))}
                      aria-label="Nivel del conjuro"
                      className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <input
                      type="text"
                      placeholder="Escuela (ej. Evocación)"
                      value={homebrewForm.school}
                      onChange={(e) => setHomebrewForm((f) => ({ ...f, school: e.target.value }))}
                      className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-sm sm:grid-cols-2">
                    <input
                      type="text"
                      placeholder="Tiempo (ej. 1 acción)"
                      value={homebrewForm.time}
                      onChange={(e) => setHomebrewForm((f) => ({ ...f, time: e.target.value }))}
                      className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                    <input
                      type="text"
                      placeholder="Alcance (ej. 18 m)"
                      value={homebrewForm.range}
                      onChange={(e) => setHomebrewForm((f) => ({ ...f, range: e.target.value }))}
                      className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                    />
                  </div>
                  <textarea
                    rows="3"
                    required
                    placeholder="Descripción del conjuro..."
                    value={homebrewForm.desc}
                    onChange={(e) => setHomebrewForm((f) => ({ ...f, desc: e.target.value }))}
                    className="px-md py-sm rounded bg-surface-2 border-subtle text-body-sm text-text-primary"
                  />
                  <div className="flex flex-col gap-xs sm:flex-row sm:items-center sm:gap-md">
                    <label className="inline-flex items-center gap-xs text-body-sm text-text-secondary">
                      <input
                        type="checkbox"
                        checked={homebrewForm.conc}
                        onChange={(e) => setHomebrewForm((f) => ({ ...f, conc: e.target.checked }))}
                      />
                      Concentración
                    </label>
                    <label className="inline-flex items-center gap-xs text-body-sm text-text-secondary">
                      <input
                        type="checkbox"
                        checked={homebrewForm.ritual}
                        onChange={(e) => setHomebrewForm((f) => ({ ...f, ritual: e.target.checked }))}
                      />
                      Ritual
                    </label>
                  </div>
                  <div className="flex flex-col-reverse gap-sm pt-sm border-t border-outline/40 sm:flex-row sm:justify-end">
                    <button
                      type="button"
                      onClick={() => setHomebrewOpen(false)}
                      className="min-h-11 rounded bg-surface-2 px-md text-label-lg text-text-secondary"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="min-h-11 rounded bg-semantic-magic px-lg text-label-lg font-semibold text-on-semantic-magic"
                    >
                      Guardar Conjuro
                    </button>
                  </div>
                </form>
              </div>
            </div>, document.body
          )}
        </div>
      </main>
      <ConfirmDialog
        open={Boolean(pendingConcentrationConfirm)}
        variant="info"
        title="¿Reemplazar concentración?"
        message={pendingConcentrationConfirm
          ? `Terminará la concentración en «${char.concentration}» para lanzar «${pendingConcentrationConfirm.spell.name}»${pendingConcentrationConfirm.ritual ? ' como ritual (sin gastar ranura)' : pendingConcentrationConfirm.spell.level === 0 ? ' (truco sin coste)' : ` (${pendingConcentrationConfirm.usePact ? 'ranura de Pacto' : `ranura de nivel ${pendingConcentrationConfirm.targetLevel}`})`}. Si cancelas no se gasta ningún espacio.`
          : ''}
        confirmLabel="Lanzar y reemplazar"
        onConfirm={() => {
          const pending = pendingConcentrationConfirm;
          setPendingConcentrationConfirm(null);
          if (pending && executeCastAtomically(pending.spell, pending.targetLevel, pending.usePact, pending.ritual)) {
            setDetailOpen(false);
          }
        }}
        onCancel={() => setPendingConcentrationConfirm(null)}
      />
    </div>
  );
}
