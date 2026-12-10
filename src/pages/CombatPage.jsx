import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '../components/Icon';
import RulesModal from '../components/RulesModal';
import { useGame } from '../context/GameContext';
import { SRD_MONSTERS } from '../data/dndData';
import {
  mod,
  hpPct,
  hpBarClass,
  signed,
  getCharExp,
  evaluateEncounter,
  parseAndRollFormula,
  rollDamageFormula,
  saveTotal,
} from '../utils/character';

const STORAGE_KEY = 'dd5e-combat-v1';
const rand = (sides) => Math.floor(Math.random() * sides) + 1;
const CONDITIONS = [
  'Cegado', 'Encantado', 'Ensordecido', 'Asustado', 'Agarrado',
  'Incapacitado', 'Invisible', 'Paralizado', 'Petrificado', 'Envenenado',
  'Derribado', 'Restringido', 'Aturdido', 'Inconsciente', 'Concentración',
];
const CONDITION_ICONS = {
  Envenenado: 'science',
  Derribado: 'south',
  Aturdido: 'bolt',
  Concentración: 'psychology',
  Inconsciente: 'bedtime',
};
const DISTANCES = ['1,5 m (CaC)', '9 m', '18+ m', 'Volando'];

const loadEncounter = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw || !Array.isArray(raw.entries)) return null;
    const entries = raw.entries
      .filter((entry) => {
        if (!entry || typeof entry.id !== 'string') return false;
        if (entry.kind === 'hero') return typeof entry.charId === 'string';
        return entry.kind === 'npc' && typeof entry.name === 'string';
      })
      .map((entry) =>
        entry.kind === 'npc'
          ? {
              ...entry,
              init: Number(entry.init) || 0,
              initBonus: Number(entry.initBonus) || 0,
              hp: Math.max(0, Number(entry.hp) || 0),
              maxHp: Math.max(1, Number(entry.maxHp) || 1),
              ac: Number(entry.ac) || 10,
              xp: Math.max(0, Number(entry.xp) || 0),
              conditions: Array.isArray(entry.conditions) ? entry.conditions : [],
              reactionUsed: Boolean(entry.reactionUsed),
              atkName: typeof entry.atkName === 'string' ? entry.atkName : undefined,
              atkBonus: Number(entry.atkBonus) || 0,
              atkDmg: typeof entry.atkDmg === 'string' ? entry.atkDmg : undefined,
            }
          : {
              ...entry,
              init: Number(entry.init) || 0,
              conditions: Array.isArray(entry.conditions) ? entry.conditions : [],
              reactionUsed: Boolean(entry.reactionUsed),
            },
      );
    return {
      entries,
      activeId: typeof raw.activeId === 'string' ? raw.activeId : null,
      round: Number(raw.round) > 0 ? Number(raw.round) : 1,
      log: Array.isArray(raw.log) ? raw.log : [],
    };
  } catch {
    return null;
  }
};

const hpToneClass = (pct) => {
  if (pct >= 50) return 'bg-semantic-hp';
  if (pct >= 25) return 'bg-semantic-warning';
  return 'bg-semantic-danger';
};

export default function CombatPage() {
  const navigate = useNavigate();
  const { characters, updateCharacter, restParty, toast, activeCampaign } = useGame();
  const [encounter, setEncounter] = useState(
    () => loadEncounter() || { entries: [], activeId: null, round: 1, log: [] },
  );
  const [npcForm, setNpcForm] = useState({
    name: '',
    bonus: 0,
    hp: 10,
    ac: 12,
    xp: 50,
    atkName: 'Ataque',
    atkBonus: 4,
    atkDmg: '1d6+2',
  });
  const [bestiaryQuery, setBestiaryQuery] = useState('');
  const [turnSeconds, setTurnSeconds] = useState(60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [playerView, setPlayerView] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [lootForm, setLootForm] = useState({ po: 0, pp: 0, pc: 0 });
  const [encounterEnv, setEncounterEnv] = useState('Mazmorra');
  const [aoeForm, setAoeForm] = useState({ attr: 'des', dc: 14, dmg: 20 });
  const [explorationMins, setExplorationMins] = useState(0);
  useEffect(() => {
    if (!('BroadcastChannel' in window)) return undefined;
    const channel = new BroadcastChannel(`dm-player-${activeCampaign?.id || 'baldur'}`);
    channel.onmessage = (event) => {
      if (event.data?.type === 'player-view') setPlayerView(Boolean(event.data.value));
    };
    return () => channel.close();
  }, [activeCampaign?.id]);
  const [selectedTargets, setSelectedTargets] = useState([]);
  const [massAmount, setMassAmount] = useState(5);
  const [massCondition, setMassCondition] = useState('Derribado');
  const [encounterLibrary, setEncounterLibrary] = useState(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('dd5e-encounter-library-v1') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setTurnSeconds((s) => {
        if (s <= 1) {
          setTimerRunning(false);
          toast('¡Tiempo de turno agotado!', 'danger');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, toast]);

  // Une los héroes del grupo con los combatientes guardados.
  useEffect(() => {
    setEncounter((prev) => {
      const kept = prev.entries.filter(
        (entry) => entry.kind !== 'hero' || characters.some((c) => c.id === entry.charId),
      );
      const known = new Set(kept.filter((e) => e.kind === 'hero').map((e) => e.charId));
      const added = characters
        .filter((c) => !known.has(c.id))
        .map((c) => ({ id: `hero-${c.id}`, kind: 'hero', charId: c.id, init: 0 }));
      if (kept.length === prev.entries.length && added.length === 0) return prev;
      return { ...prev, entries: [...kept, ...added] };
    });
  }, [characters]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(encounter));
    } catch {
      /* storage unavailable */
    }
  }, [encounter]);

  useEffect(() => {
    try {
      localStorage.setItem('dd5e-encounter-library-v1', JSON.stringify(encounterLibrary));
    } catch {
      /* storage unavailable */
    }
  }, [encounterLibrary]);

  const heroById = useMemo(
    () => Object.fromEntries(characters.map((c) => [c.id, c])),
    [characters],
  );

  const nameOf = (entry) =>
    entry.kind === 'hero' ? heroById[entry.charId]?.name || 'Héroe' : entry.name;

  const dexOf = (entry) =>
    entry.kind === 'hero'
      ? mod(heroById[entry.charId]?.stats?.des ?? 10)
      : Number(entry.initBonus) || 0;

  // Mismo criterio para ordenar la lista y para elegir el primer turno (desempate por DES).
  const compareEntries = (a, b) =>
    b.init - a.init ||
    dexOf(b) - dexOf(a) ||
    nameOf(a).localeCompare(nameOf(b), 'es', { sensitivity: 'base' });

  const sorted = useMemo(
    () => [...encounter.entries].sort(compareEntries),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [encounter.entries, heroById],
  );

  const activeIndex = sorted.findIndex((entry) => entry.id === encounter.activeId);
  const activeEntry = activeIndex >= 0 ? sorted[activeIndex] : null;

  const rollInitiative = () => {
    setEncounter((prev) => {
      const entries = prev.entries.map((entry) => {
        const d20 = entry.initAdv ? Math.max(rand(20), rand(20)) : rand(20);
        if (entry.kind === 'hero') {
          const hero = heroById[entry.charId];
          return { ...entry, init: d20 + (hero ? mod(hero.stats.des) : 0) };
        }
        return { ...entry, init: d20 + (Number(entry.initBonus) || 0) };
      });
      const order = [...entries].sort(compareEntries);
      return { ...prev, entries, activeId: order[0]?.id || null, round: 1 };
    });
    toast('Iniciativa tirada. Empieza el primer turno', 'gold');
  };

  const stepTurn = (direction) => {
    if (!sorted.length) return;
    if (activeIndex === -1) {
      const firstId = sorted[0].id;
      setEncounter((prev) => ({
        ...prev,
        activeId: firstId,
        entries: prev.entries.map((e) => (e.id === firstId ? { ...e, reactionUsed: false } : e)),
      }));
      return;
    }
    const next = (activeIndex + direction + sorted.length) % sorted.length;
    const wrapped = direction > 0 && next === 0;
    const nextId = sorted[next].id;
    setEncounter((prev) => ({
      ...prev,
      activeId: nextId,
      round: prev.round + (wrapped ? 1 : 0),
      entries: prev.entries.map((e) => (e.id === nextId ? { ...e, reactionUsed: false } : e)),
      log: [`R${prev.round + (wrapped ? 1 : 0)} · Turno: ${nameOf(sorted[next])}`, ...(prev.log || [])].slice(0, 35),
    }));
    if (timerRunning) setTurnSeconds(60);
  };

  const setActive = (id) => setEncounter((prev) => ({ ...prev, activeId: id }));

  const setInit = (id, value) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, init: Number(value) || 0 } : entry,
      ),
    }));

  const toggleCondition = (id, condition) => {
    const target = encounter.entries.find((e) => e.id === id);
    if (!target) return;
    const current = target.conditions || [];
    const has = current.includes(condition);
    const nextConds = has ? current.filter((c) => c !== condition) : [...current, condition];
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((entry) =>
        entry.id === id ? { ...entry, conditions: nextConds } : entry,
      ),
    }));
    if (target.kind === 'hero') {
      updateCharacter(target.charId, (c) => ({ ...c, conditions: nextConds }));
    }
  };

  const setCover = (id, cover) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, cover } : e)),
    }));

  const toggleInitAdv = (id) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, initAdv: !e.initAdv } : e)),
    }));

  const toggleReaction = (id) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => (e.id === id ? { ...e, reactionUsed: !e.reactionUsed } : e)),
    }));

  const cycleDistance = (id) =>
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) => {
        if (e.id !== id) return e;
        const idx = DISTANCES.indexOf(e.distance || DISTANCES[0]);
        return { ...e, distance: DISTANCES[(idx + 1) % DISTANCES.length] };
      }),
    }));

  const runAoeSave = (e) => {
    e.preventDefault();
    if (!characters.length) return;
    const dc = Math.max(1, Number(aoeForm.dc) || 10);
    const dmg = Math.max(0, Number(aoeForm.dmg) || 0);
    let failed = 0;
    characters.forEach((hero) => {
      const roll = rand(20) + saveTotal(hero, aoeForm.attr);
      const ok = roll >= dc;
      if (!ok) failed += 1;
      const taken = ok ? Math.floor(dmg / 2) : dmg;
      if (taken > 0) {
        updateCharacter(hero.id, (c) => ({
          ...c,
          hp: { ...c.hp, current: Math.max(0, c.hp.current - taken) },
        }));
      }
    });
    addCombatLog(`Área (${aoeForm.attr.toUpperCase()} CD ${dc}, ${dmg} daño): ${failed}/${characters.length} fallaron`);
    toast(`Área resuelta: ${failed}/${characters.length} fallaron salvación`, failed > 0 ? 'danger' : 'heal');
  };

  const rollCombatAttack = (attackerName, atkName, atkBonus, atkDmg) => {
    const d20 = rand(20);
    const total = d20 + (Number(atkBonus) || 0);
    const isCrit = d20 === 20;
    const dmgRes = rollDamageFormula(atkDmg, isCrit) || parseAndRollFormula(atkDmg);
    const dmgText = dmgRes ? ` · Daño ${dmgRes.total}` : '';
    const tag = isCrit ? ' ¡CRÍTICO!' : d20 === 1 ? ' ¡PIFIA!' : '';
    toast(`${attackerName} (${atkName}): ${total}${tag}${dmgText}`, isCrit ? 'heal' : d20 === 1 ? 'danger' : 'gold');
    addCombatLog(`${attackerName} atacó con ${atkName}: ${total}${tag}${dmgText}`);
  };

  const distributeLoot = (e) => {
    e.preventDefault();
    if (!characters.length) return;
    const po = Math.floor((Math.max(0, Number(lootForm.po) || 0)) / characters.length);
    const pp = Math.floor((Math.max(0, Number(lootForm.pp) || 0)) / characters.length);
    const pc = Math.floor((Math.max(0, Number(lootForm.pc) || 0)) / characters.length);
    if (!po && !pp && !pc) return;
    characters.forEach((hero) => {
      updateCharacter(hero.id, (c) => ({
        ...c,
        coins: {
          pc: (c.coins?.pc || 0) + pc,
          pp: (c.coins?.pp || 0) + pp,
          pe: c.coins?.pe || 0,
          po: (c.coins?.po || 0) + po,
          ppt: c.coins?.ppt || 0,
        },
      }));
    });
    setLootForm({ po: 0, pp: 0, pc: 0 });
    toast(`Botín repartido: +${po} PO, +${pp} PP, +${pc} PC por héroe`, 'heal');
  };

  const generateEncounter = () => {
    const pools = {
      Bosque: ['Goblin', 'Lobo', 'Oso Lechuza', 'Araña Gigante'],
      Mazmorra: ['Goblin', 'Orco', 'Ogro', 'Araña Gigante'],
      Catacumbas: ['Esqueleto', 'Zombi', 'Cultista'],
    };
    const poolNames = pools[encounterEnv] || pools.Mazmorra;
    const candidates = SRD_MONSTERS.filter((m) => poolNames.includes(m.name));
    const count = 2 + Math.floor(Math.random() * 2);
    const spawned = Array.from({ length: count }, (_, idx) => {
      const base = candidates[Math.floor(Math.random() * candidates.length)] || SRD_MONSTERS[0];
      return {
        id: crypto.randomUUID(),
        kind: 'npc',
        name: `${base.name} (${idx + 1})`,
        initBonus: base.bonus,
        init: rand(20) + base.bonus,
        hp: base.hp,
        maxHp: base.hp,
        ac: base.ac,
        xp: base.xp,
        atkName: base.atkName,
        atkBonus: base.atkBonus,
        atkDmg: base.atkDmg,
      };
    });
    setEncounter((prev) => ({ ...prev, entries: [...prev.entries, ...spawned] }));
    toast(`Encuentro generado (${encounterEnv}): ${count} enemigos`, 'gold');
  };

  const groupNpcInitiatives = () => {
    setEncounter((prev) => {
      const seen = {};
      const entries = prev.entries.map((e) => {
        if (e.kind !== 'npc') return e;
        const base = e.name.replace(/\s+\(\d+\)$/, '');
        if (seen[base] === undefined) {
          seen[base] = e.init;
          return e;
        }
        return { ...e, init: seen[base] };
      });
      return { ...prev, entries };
    });
    toast('Iniciativas de enemigos iguales agrupadas', 'gold');
  };

  const rollRandomLoot = () => {
    const avgLvl = characters.length
      ? Math.max(1, Math.round(characters.reduce((s, c) => s + c.level, 0) / characters.length))
      : 1;
    const po = avgLvl * (rand(20) + 10);
    const pp = rand(30);
    const pc = rand(50);
    setLootForm({ po, pp, pc });
    toast(`Tesoro generado: ${po} PO, ${pp} PP, ${pc} PC`, 'gold');
  };

  const duplicateNpc = (entry) => {
    if (entry.kind !== 'npc') return;
    const base = entry.name.replace(/\s+\(\d+\)$/, '');
    const count = encounter.entries.filter(
      (e) => e.kind === 'npc' && e.name.startsWith(base),
    ).length;
    const copy = {
      ...entry,
      id: crypto.randomUUID(),
      name: `${base} (${count + 1})`,
      hp: entry.maxHp,
      conditions: [],
    };
    setEncounter((prev) => ({ ...prev, entries: [...prev.entries, copy] }));
    toast(`${copy.name} duplicado`, 'gold');
  };

  const toggleDeathSave = (hero, field, index) => {
    const current = hero.deathSaves?.[field] || 0;
    const nextVal = current === index + 1 ? index : index + 1;
    updateCharacter(hero.id, (c) => ({
      ...c,
      deathSaves: { ok: 0, fail: 0, ...(c.deathSaves || {}), [field]: nextVal },
    }));
  };

  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepTurn(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepTurn(-1);
      } else if (e.key === ' ') {
        e.preventDefault();
        stepTurn(1);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setRulesOpen(true);
      } else if (e.key.toLowerCase() === 'v') {
        e.preventDefault();
        setPlayerView((value) => !value);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const rollOneInitiative = (id) =>
    setEncounter((prev) => {
      const entry = prev.entries.find((e) => e.id === id);
      if (!entry) return prev;
      const bonus =
        entry.kind === 'hero'
          ? heroById[entry.charId]
            ? mod(heroById[entry.charId].stats.des)
            : 0
          : Number(entry.initBonus) || 0;
      const d20 = entry.initAdv ? Math.max(rand(20), rand(20)) : rand(20);
      const total = d20 + bonus;
      toast(
        `${nameOf(entry)}: d20${entry.initAdv ? ' (Ventaja)' : ''} ${d20}${signed(bonus)} = ${total}`,
        'gold',
      );
      return {
        ...prev,
        entries: prev.entries.map((e) =>
          e.id === id ? { ...e, init: total } : e,
        ),
      };
    });

  const addCombatLog = (text) =>
    setEncounter((prev) => ({
      ...prev,
      log: [`R${prev.round} · ${text}`, ...(prev.log || [])].slice(0, 35),
    }));

  const changeHp = (entry, amount) => {
    if (entry.kind === 'hero') {
      const hero = heroById[entry.charId];
      if (!hero) return;
      if (amount < 0) {
        const dmg = Math.abs(amount);
        const temp = hero.hp.temp || 0;
        const absorbed = Math.min(temp, dmg);
        const rem = dmg - absorbed;
        const nextCurrent = Math.max(0, hero.hp.current - rem);
        const nextTemp = temp - absorbed;
        const hasConc = Boolean(hero.concentration) || (entry.conditions || []).includes('Concentración');
        updateCharacter(hero.id, (c) => ({
          ...c,
          hp: { ...c.hp, current: nextCurrent, temp: nextTemp },
          concentration: nextCurrent === 0 ? '' : c.concentration,
        }));
        addCombatLog(`${hero.name} recibió ${dmg} de daño (${nextCurrent}/${hero.hp.max} PG)`);
        if (hasConc && nextCurrent === 0) {
          toast(`${hero.name} perdió la concentración (0 PG)`, 'danger');
        } else if (hasConc && rem > 0) {
          const dc = Math.max(10, Math.floor(rem / 2));
          const bonus = saveTotal(hero, 'con');
          toast(`${hero.name}: Concentración CD ${dc}`, 'danger', {
            label: `Tirar CON (${signed(bonus)})`,
            onClick: () => {
              const hasWarCaster = (hero.traits || []).some((t) =>
                t.name.includes('Conjurador de Guerra'),
              );
              const d20 = hasWarCaster ? Math.max(rand(20), rand(20)) : rand(20);
              const r = d20 + bonus;
              const ok = r >= dc;
              if (!ok) updateCharacter(hero.id, (c) => ({ ...c, concentration: '' }));
              toast(
                ok
                  ? `${hero.name}: ${r} vs CD ${dc} (Mantiene${hasWarCaster ? ' · Conjurador' : ''})`
                  : `${hero.name}: ${r} vs CD ${dc} (Pierde)`,
                ok ? 'heal' : 'danger',
              );
            },
          });
        }
        return;
      }
      const next = Math.max(0, Math.min(hero.hp.max, hero.hp.current + amount));
      updateCharacter(hero.id, (c) => ({ ...c, hp: { ...c.hp, current: next } }));
      addCombatLog(`${hero.name} recuperó ${amount} PG (${next}/${hero.hp.max} PG)`);
      return;
    }
    const nextNpcHp = Math.max(0, Math.min(entry.maxHp, entry.hp + amount));
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((item) =>
        item.id === entry.id
          ? {
              ...item,
              hp: nextNpcHp,
              conditions: nextNpcHp === 0 ? (item.conditions || []).filter((c) => c !== 'Concentración') : item.conditions,
            }
          : item,
      ),
    }));
    addCombatLog(
      amount < 0
        ? `${entry.name} recibió ${Math.abs(amount)} de daño${nextNpcHp === 0 ? ' (Caído)' : ''}`
        : `${entry.name} recuperó ${amount} PG`,
    );
    if (amount < 0 && nextNpcHp > 0 && (entry.conditions || []).includes('Concentración')) {
      const dc = Math.max(10, Math.floor(Math.abs(amount) / 2));
      toast(`${entry.name}: Concentración CD ${dc}`, 'danger');
    }
  };

  const addNpc = (event) => {
    event.preventDefault();
    const name = npcForm.name.trim();
    if (!name) {
      toast('Escribe un nombre para el monstruo o PNJ', 'danger');
      return;
    }
    const hp = Math.max(1, Number(npcForm.hp) || 1);
    const bonus = Number(npcForm.bonus) || 0;
    const entry = {
      id: crypto.randomUUID(),
      kind: 'npc',
      name,
      initBonus: bonus,
      init: rand(20) + bonus,
      hp,
      maxHp: hp,
      ac: Math.max(0, Number(npcForm.ac) || 10),
      xp: Math.max(0, Number(npcForm.xp) || 0),
      atkName: npcForm.atkName?.trim() || 'Ataque',
      atkBonus: Number(npcForm.atkBonus) || 0,
      atkDmg: npcForm.atkDmg?.trim() || '1d6',
    };
    setEncounter((prev) => ({
      ...prev,
      entries: [...prev.entries, entry],
    }));
    setNpcForm({
      name: '',
      bonus: 0,
      hp: 10,
      ac: 12,
      xp: 50,
      atkName: 'Ataque',
      atkBonus: 4,
      atkDmg: '1d6+2',
    });
    toast(`${name} se unió al combate`, 'gold');
  };

  const removeEntry = (entry) => {
    if (entry.kind !== 'npc') return;
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.filter((item) => item.id !== entry.id),
      activeId: prev.activeId === entry.id ? null : prev.activeId,
    }));
  };

  const resetEncounter = () => {
    setEncounter((prev) => ({
      entries: prev.entries.map((entry) =>
        entry.kind === 'npc'
          ? { ...entry, hp: entry.maxHp, conditions: [], reactionUsed: false }
          : { ...entry, init: 0, reactionUsed: false },
      ),
      activeId: null,
      round: 1,
      log: [],
    }));
    toast('Combate reiniciado: iniciativa, PG y estados restaurados', 'gold');
  };

  const toggleTarget = (id) =>
    setSelectedTargets((ids) =>
      ids.includes(id) ? ids.filter((targetId) => targetId !== id) : [...ids, id],
    );

  const applyMassHp = (amount) => {
    if (selectedTargets.length === 0) {
      toast('Selecciona al menos un objetivo', 'danger');
      return;
    }
    selectedTargets.forEach((id) => {
      const entry = encounter.entries.find((item) => item.id === id);
      if (entry) changeHp(entry, amount);
    });
    addCombatLog(`Acción masiva: ${amount > 0 ? 'curó' : 'dañó'} ${Math.abs(amount)} PG a ${selectedTargets.length} objetivo(s)`);
  };

  const applyMassCondition = () => {
    if (selectedTargets.length === 0) {
      toast('Selecciona al menos un objetivo', 'danger');
      return;
    }
    selectedTargets.forEach((id) => toggleCondition(id, massCondition));
    addCombatLog(`Estado masivo: ${massCondition} aplicado a ${selectedTargets.length} objetivo(s)`);
  };

  const saveEncounterTemplate = () => {
    const name = window.prompt('Nombre del encuentro:', `Encuentro ${encounterLibrary.length + 1}`);
    if (!name?.trim()) return;
    const template = {
      id: crypto.randomUUID(),
      name: name.trim(),
      savedAt: new Date().toISOString(),
      entries: encounter.entries
        .filter((entry) => entry.kind === 'npc')
        .map((entry) => ({
          name: entry.name,
          hp: entry.maxHp,
          maxHp: entry.maxHp,
          ac: entry.ac,
          xp: entry.xp,
          initBonus: entry.initBonus,
          atkName: entry.atkName,
          atkBonus: entry.atkBonus,
          atkDmg: entry.atkDmg,
        })),
    };
    setEncounterLibrary((items) => [template, ...items].slice(0, 30));
    toast(`Encuentro guardado: ${template.name}`, 'heal');
  };

  const loadEncounterTemplate = (template) => {
    const entries = template.entries.map((entry) => ({
      ...entry,
      id: crypto.randomUUID(),
      kind: 'npc',
      hp: entry.hp,
      init: rand(20) + (Number(entry.initBonus) || 0),
      conditions: [],
      reactionUsed: false,
    }));
    setEncounter((prev) => ({
      ...prev,
      entries: [...prev.entries, ...entries],
      log: [`R${prev.round} · Encuentro cargado: ${template.name}`, ...(prev.log || [])].slice(0, 35),
    }));
    toast(`Encuentro cargado: ${template.name}`, 'gold');
  };

  const adjustButtons = [-5, -1, 1, 5];

  const npcsInEncounter = encounter.entries.filter((e) => e.kind === 'npc');
  const encounterEval = useMemo(
    () => evaluateEncounter(characters, npcsInEncounter),
    [characters, npcsInEncounter],
  );

  const defeatedXp = encounter.entries
    .filter((e) => e.kind === 'npc' && e.hp === 0 && (e.xp || 0) > 0)
    .reduce((sum, e) => sum + (e.xp || 0), 0);

  const awardDefeatedXp = () => {
    if (!defeatedXp || !characters.length) return;
    const share = Math.floor(defeatedXp / characters.length);
    if (share <= 0) return;
    characters.forEach((hero) => {
      updateCharacter(hero.id, (c) => ({ ...c, exp: getCharExp(c) + share }));
    });
    setEncounter((prev) => ({
      ...prev,
      entries: prev.entries.map((e) =>
        e.kind === 'npc' && e.hp === 0 ? { ...e, xp: 0 } : e,
      ),
    }));
    toast(`+${share.toLocaleString('es-ES')} PX para cada héroe (${defeatedXp.toLocaleString('es-ES')} PX total)`, 'heal');
  };

  return (
    <div className="min-h-screen bg-canvas text-text-primary antialiased">
      <header className="sticky top-0 z-30 glass-panel border-b border-outline/40">
        <div className="max-w-[1440px] mx-auto px-lg py-md flex flex-wrap items-center justify-between gap-md">
          <button onClick={() => navigate('/')} className="flex items-center gap-md text-left min-w-0">
            <div className="w-10 h-10 rounded-lg bg-surface-2 border-ornate flex items-center justify-center text-accent-gold shrink-0">
              <Icon name="swords" size={22} />
            </div>
            <div className="min-w-0">
              <h1 className="epic-heading font-display text-headline-lg text-text-primary truncate">
                Mesa de Combate
              </h1>
              <p className="text-body-sm text-text-secondary truncate">
                Ronda {encounter.round} · {sorted.length} combatientes
              </p>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-sm">
            <button
              type="button"
              onClick={() => setFocusMode((v) => !v)}
              className={`inline-flex items-center gap-xs px-md py-sm rounded border text-label-lg transition-colors ${
                focusMode
                  ? 'bg-accent-gold/20 border-accent-gold text-accent-gold'
                  : 'bg-surface-2 border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon name="fullscreen" size={16} />
              <span className="hidden sm:inline">{focusMode ? 'Salir Enfoque' : 'Enfoque'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPlayerView((v) => !v)}
              className={`inline-flex items-center gap-xs px-md py-sm rounded border text-label-lg transition-colors ${
                playerView
                  ? 'bg-semantic-magic/20 border-semantic-magic text-semantic-magic'
                  : 'bg-surface-2 border-subtle text-text-secondary hover:text-text-primary'
              }`}
            >
              <Icon name={playerView ? 'visibility_off' : 'visibility'} size={16} />
              <span className="hidden sm:inline">{playerView ? 'Vista Jugadores' : 'Vista DM'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              aria-label="Compendio de reglas 5e"
              className="w-9 h-9 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
            >
              <Icon name="menu_book" size={18} />
            </button>
            <button
              onClick={resetEncounter}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border-subtle text-text-secondary hover:text-text-primary text-label-lg"
            >
              <Icon name="restart_alt" size={16} />
              <span className="hidden sm:inline">Reiniciar</span>
            </button>
            <button
              onClick={rollInitiative}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-surface-2 border border-accent-gold/50 text-accent-gold hover:bg-surface-hover text-label-lg font-semibold"
            >
              <Icon name="casino" size={16} />
              <span>Tirar iniciativa</span>
            </button>
            <button
              onClick={() => stepTurn(1)}
              disabled={!sorted.length}
              className="inline-flex items-center gap-xs px-md py-sm rounded bg-accent-gold text-on-accent-gold font-semibold text-label-lg hover:brightness-110 disabled:opacity-40"
            >
              <Icon name="skip_next" size={16} />
              <span>Siguiente turno</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-lg py-lg pb-24 page-enter">
        {playerView && (
          <div className="mb-md flex items-center justify-between gap-sm rounded-lg border border-semantic-magic/40 bg-semantic-magic/10 px-md py-sm">
            <div className="flex items-center gap-sm">
              <Icon name="visibility_off" size={16} className="text-semantic-magic" />
              <span className="text-label-sm text-text-primary font-semibold">
                Vista para jugadores: se ocultan acciones privadas del DM y notas ocultas.
              </span>
            </div>
            <button type="button" onClick={() => setPlayerView(false)} className="px-sm py-0.5 rounded bg-surface-1 border-subtle text-label-sm text-semantic-magic">
              Volver al DM
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-lg items-start">
          <section
            aria-label="Orden de iniciativa"
            className={`${focusMode ? 'lg:col-span-12' : 'lg:col-span-8'} flex flex-col gap-md`}
          >
            {sorted.length === 0 ? (
              <div className="bg-surface-1 border-2 border-dashed border-outline/60 rounded-lg p-xl text-center flex flex-col items-center gap-sm">
                <Icon name="groups" size={36} className="text-text-secondary" />
                <p className="text-body-md text-text-secondary">
                  No hay combatientes. Crea un héroe o añade un monstruo.
                </p>
              </div>
            ) : (
              sorted.map((entry, index) => {
                const hero = entry.kind === 'hero' ? heroById[entry.charId] : null;
                if (entry.kind === 'hero' && !hero) return null;
                const active = entry.id === encounter.activeId;
                const current = hero ? hero.hp.current : entry.hp;
                const max = hero ? hero.hp.max : entry.maxHp;
                const pct = max ? Math.max(0, Math.min(100, Math.round((current / max) * 100))) : 0;

                return (
                  <article
                    key={entry.id}
                    className={`bg-surface-1 rounded-lg p-md border transition-colors ${
                      active ? 'border-accent-gold turn-pulse' : 'border-subtle'
                    }`}
                  >
                    <div className="flex items-center gap-md">
                      <button
                        type="button"
                        onClick={() => toggleTarget(entry.id)}
                        aria-pressed={selectedTargets.includes(entry.id)}
                        aria-label={`${selectedTargets.includes(entry.id) ? 'Quitar' : 'Seleccionar'} a ${nameOf(entry)} para acciones masivas`}
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border transition-colors ${
                          selectedTargets.includes(entry.id)
                            ? 'bg-accent-gold border-accent-gold text-on-accent-gold'
                            : 'bg-surface-2 border-outline/50 text-text-muted hover:border-accent-gold/60'
                        }`}
                        title="Seleccionar objetivo"
                      >
                        <Icon name={selectedTargets.includes(entry.id) ? 'check' : 'group'} size={14} />
                      </button>
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center font-stat text-stat-lg tabular-data shrink-0 ${
                          active
                            ? 'bg-accent-gold text-on-accent-gold'
                            : 'bg-surface-2 border-subtle text-text-secondary'
                        }`}
                      >
                        {index + 1}
                      </span>

                      <button
                        onClick={() => setActive(entry.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span className="flex items-center gap-sm flex-wrap">
                          <span className="epic-heading text-title-md text-text-primary truncate">
                            {nameOf(entry)}
                          </span>
                          {active && (
                            <span className="px-sm py-0.5 rounded-full bg-accent-gold text-on-accent-gold text-label-sm font-bold">
                              Turno actual
                            </span>
                          )}
                          {current === 0 && (
                            <span className="px-sm py-0.5 rounded-full bg-semantic-danger text-on-semantic-danger text-label-sm font-bold">
                              Caído
                            </span>
                          )}
                          {hero?.concentration && (
                            <span className="px-sm py-0.5 rounded-full bg-semantic-magic/20 border border-semantic-magic/50 text-semantic-magic text-label-sm font-semibold">
                              Conc: {hero.concentration}
                            </span>
                          )}
                        </span>
                        <span className="text-label-sm text-text-secondary truncate block">
                          {entry.kind === 'hero' ? hero.classLine : 'Monstruo / PNJ'} · CA{' '}
                          {(entry.kind === 'hero' ? hero.ac : entry.ac) + (entry.cover || 0)}
                          {(entry.cover || 0) > 0 && (
                            <span className="text-accent-gold font-semibold"> (+{entry.cover} cob.)</span>
                          )}
                        </span>
                      </button>

                      <div className="flex flex-col items-center gap-xs shrink-0">
                        <span className="text-label-sm text-text-secondary uppercase">Inic</span>
                        <input
                          type="number"
                          value={entry.init}
                          onChange={(e) => setInit(entry.id, e.target.value)}
                          aria-label={`Iniciativa de ${nameOf(entry)}`}
                          className="inline-editable w-14 text-center text-stat-lg text-accent-gold tabular-data p-0"
                        />
                        <button
                          onClick={() => rollOneInitiative(entry.id)}
                          aria-label={`Tirar iniciativa de ${nameOf(entry)}`}
                          className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
                        >
                          <Icon name="casino" size={14} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-sm flex flex-wrap items-center gap-sm">
                      <div className="flex-1 min-w-[160px]">
                        <div className="flex items-center justify-between text-label-sm mb-xs">
                          <span className="text-text-secondary">PG</span>
                          {entry.kind === 'npc' && playerView ? (
                            <span className="text-text-primary font-semibold">
                              {pct === 0 ? 'Caído' : pct < 25 ? 'Crítico' : pct < 50 ? 'Malherido' : pct < 100 ? 'Herido' : 'Ileso'}
                            </span>
                          ) : (
                            <span className="tabular-data text-text-primary font-semibold">
                              {current} / {max}
                              {hero && (hero.hp.temp || 0) > 0 && (
                                <span className="ml-1 text-semantic-hp">+{hero.hp.temp} temp</span>
                              )}
                            </span>
                          )}
                        </div>
                        <div
                          className="w-full h-2 bg-surface-2 rounded-full overflow-hidden"
                          role="progressbar"
                          aria-valuemin="0"
                          aria-valuemax={max}
                          aria-valuenow={entry.kind === 'npc' && playerView ? undefined : current}
                        >
                          <div
                            className={`h-full rounded-full hp-bar-fill ${
                              hero ? hpBarClass(hero) : hpToneClass(pct)
                            }`}
                            style={{
                              width: `${
                                entry.kind === 'npc' && playerView
                                  ? pct === 0
                                    ? 0
                                    : 100
                                  : hero
                                    ? hpPct(hero)
                                    : pct
                              }%`,
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-xs">
                        {adjustButtons.map((amount) => (
                          <button
                            key={amount}
                            onClick={() => changeHp(entry, amount)}
                            aria-label={`${amount > 0 ? 'Curar' : 'Dañar'} ${Math.abs(amount)} PG a ${nameOf(entry)}`}
                            className={`px-sm py-xs rounded text-label-sm font-semibold tabular-data ${
                              amount > 0
                                ? 'bg-semantic-hp/15 text-semantic-hp border border-semantic-hp/40'
                                : 'bg-semantic-danger/15 text-semantic-danger border border-semantic-danger/40'
                            }`}
                          >
                            {amount > 0 ? `+${amount}` : amount}
                          </button>
                        ))}
                      </div>

                      {entry.kind === 'hero' ? (
                        <button
                          onClick={() => navigate(`/hoja/${hero.id}`)}
                          className="px-sm py-xs rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                        >
                          Hoja
                        </button>
                      ) : (
                        <div className="flex items-center gap-xs">
                          <button
                            onClick={() => duplicateNpc(entry)}
                            aria-label={`Duplicar ${entry.name}`}
                            title="Duplicar PNJ"
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold flex items-center justify-center"
                          >
                            <Icon name="content_copy" size={14} />
                          </button>
                          <button
                            onClick={() => removeEntry(entry)}
                            aria-label={`Quitar a ${entry.name} del combate`}
                            className="w-7 h-7 rounded bg-surface-2 border-subtle text-text-secondary hover:text-semantic-danger flex items-center justify-center"
                          >
                            <Icon name="close" size={14} />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="mt-sm pt-sm border-t border-outline/20 flex flex-wrap items-center justify-between gap-sm">
                      <div className="flex flex-wrap items-center gap-1">
                        {CONDITIONS.map((cond) => {
                          const has = (entry.conditions || []).includes(cond);
                          return (
                            <button
                              key={cond}
                              type="button"
                              onClick={() => toggleCondition(entry.id, cond)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-label-sm transition-colors ${
                                has
                                  ? 'bg-semantic-warning/20 border border-semantic-warning text-semantic-warning font-semibold'
                                  : 'bg-surface-2/60 border border-outline/30 text-text-muted hover:text-text-primary'
                              }`}
                            >
                              <Icon name={CONDITION_ICONS[cond] || 'warning'} size={11} />
                              {cond}
                            </button>
                          );
                        })}
                        <span className="text-outline/50 mx-0.5">|</span>
                        {[0, 2, 5].map((cov) => (
                          <button
                            key={cov}
                            type="button"
                            onClick={() => setCover(entry.id, cov)}
                            title={cov === 0 ? 'Sin cobertura' : cov === 2 ? 'Cobertura media (+2 CA)' : 'Cobertura tres cuartos (+5 CA)'}
                            className={`px-1.5 py-0.5 rounded text-label-sm tabular-data ${
                              (entry.cover || 0) === cov
                                ? 'bg-accent-gold/20 border border-accent-gold text-accent-gold font-semibold'
                                : 'bg-surface-2/60 border border-outline/30 text-text-muted hover:text-text-primary'
                            }`}
                          >
                            {cov === 0 ? 'Cob:0' : `+${cov}`}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => toggleInitAdv(entry.id)}
                          title="Ventaja en Iniciativa"
                          className={`px-1.5 py-0.5 rounded text-label-sm ${
                            entry.initAdv
                              ? 'bg-semantic-hp/20 border border-semantic-hp text-semantic-hp font-semibold'
                              : 'bg-surface-2/60 border border-outline/30 text-text-muted hover:text-text-primary'
                          }`}
                        >
                          V.Inic
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleReaction(entry.id)}
                          title="Reacción (1/ronda, se recupera al inicio de tu turno)"
                          className={`px-1.5 py-0.5 rounded text-label-sm ${
                            entry.reactionUsed
                              ? 'bg-semantic-danger/15 border border-semantic-danger/50 text-semantic-danger line-through'
                              : 'bg-surface-2/60 border border-outline/30 text-text-secondary hover:text-accent-gold'
                          }`}
                        >
                          Reacc.
                        </button>
                        <button
                          type="button"
                          onClick={() => cycleDistance(entry.id)}
                          title="Distancia aproximada (clic para cambiar)"
                          className="px-1.5 py-0.5 rounded bg-surface-2/60 border border-outline/30 text-label-sm text-accent-gold"
                        >
                          {entry.distance || DISTANCES[0]}
                        </button>
                      </div>

                      {((entry.conditions || []).includes('Paralizado') ||
                        (entry.conditions || []).includes('Inconsciente')) && (
                        <span className="px-2 py-0.5 rounded bg-semantic-danger/20 border border-semantic-danger/50 text-semantic-danger text-label-sm font-semibold">
                          Crítico ≤1,5 m · Falla FUE/DES
                        </span>
                      )}
                      {(entry.conditions || []).includes('Derribado') && (
                        <span className="px-2 py-0.5 rounded bg-semantic-warning/15 border border-semantic-warning/40 text-semantic-warning text-label-sm">
                          Vent. CaC / Desv. Dist.
                        </span>
                      )}

                      {hero && (hero.attacks || []).length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {hero.attacks.slice(0, 2).map((atk, idx) => (
                            <button
                              key={`${atk.name}-${idx}`}
                              type="button"
                              onClick={() => rollCombatAttack(hero.name, atk.name, atk.bonus, atk.dmg)}
                              className="px-2 py-0.5 rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                            >
                              {atk.name} ({signed(atk.bonus)})
                            </button>
                          ))}
                        </div>
                      )}

                      {entry.kind === 'npc' && entry.atkDmg && (
                        <button
                          type="button"
                          onClick={() =>
                            rollCombatAttack(
                              entry.name,
                              entry.atkName || 'Ataque',
                              entry.atkBonus ?? 0,
                              entry.atkDmg,
                            )
                          }
                          className="px-2 py-0.5 rounded bg-surface-2 border border-semantic-danger/40 text-semantic-danger text-label-sm font-semibold hover:bg-semantic-danger/15"
                        >
                          {entry.atkName || 'Ataque'} ({signed(entry.atkBonus ?? 0)} · {entry.atkDmg})
                        </button>
                      )}

                      {hero && hero.companion?.name && (
                        <button
                          type="button"
                          onClick={() => {
                            setEncounter((prev) => ({
                              ...prev,
                              entries: [
                                ...prev.entries,
                                {
                                  id: crypto.randomUUID(),
                                  kind: 'npc',
                                  name: hero.companion.name,
                                  init: rand(20) + mod(hero.stats.des),
                                  initBonus: mod(hero.stats.des),
                                  hp: hero.companion.hp ?? 1,
                                  maxHp: hero.companion.maxHp ?? 1,
                                  ac: hero.companion.ac ?? 11,
                                  xp: 0,
                                },
                              ],
                            }));
                            toast(`${hero.companion.name} se unió al combate`, 'gold');
                          }}
                          className="px-2 py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                        >
                          + {hero.companion.name}
                        </button>
                      )}

                      {hero && hero.hp.current === 0 && (
                        <div className="flex items-center gap-sm text-label-sm">
                          <span className="text-semantic-hp font-semibold">Éxitos</span>
                          <div className="flex items-center gap-1">
                            {[0, 1, 2].map((idx) => (
                              <button
                                key={`ok-${idx}`}
                                type="button"
                                onClick={() => toggleDeathSave(hero, 'ok', idx)}
                                aria-label={`Salvación contra muerte éxito ${idx + 1}`}
                                className={`w-3.5 h-3.5 rounded-full border ${
                                  (hero.deathSaves?.ok || 0) > idx
                                    ? 'bg-semantic-hp border-semantic-hp'
                                    : 'border-outline/60 bg-surface-2'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-semantic-danger font-semibold">Fallos</span>
                          <div className="flex items-center gap-1">
                            {[0, 1, 2].map((idx) => (
                              <button
                                key={`fail-${idx}`}
                                type="button"
                                onClick={() => toggleDeathSave(hero, 'fail', idx)}
                                aria-label={`Salvación contra muerte fallo ${idx + 1}`}
                                className={`w-3.5 h-3.5 rounded-full border ${
                                  (hero.deathSaves?.fail || 0) > idx
                                    ? 'bg-semantic-danger border-semantic-danger'
                                    : 'border-outline/60 bg-surface-2'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </section>

          <aside className={`${focusMode ? 'hidden' : 'flex'} lg:col-span-4 flex-col gap-md`}>
            <section className="bg-surface-1 border-ornate rounded-lg p-md flex flex-col gap-sm">
              <h2 className="epic-heading text-title-md text-accent-gold">Turno actual</h2>
              <div className="flex items-center justify-between gap-sm">
                <span className="font-stat text-stat-lg text-text-primary truncate">
                  {activeEntry ? nameOf(activeEntry) : 'Sin iniciar'}
                </span>
                <span className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-secondary tabular-data">
                  Ronda {encounter.round}
                </span>
              </div>
              <div className="flex items-center gap-sm">
                <button
                  onClick={() => stepTurn(-1)}
                  disabled={!sorted.length}
                  className="flex-1 inline-flex items-center justify-center gap-xs px-sm py-xs rounded bg-surface-2 border-subtle text-text-primary hover:border-accent-gold/50 text-label-lg disabled:opacity-40"
                >
                  <Icon name="skip_previous" size={16} />
                  Anterior
                </button>
                <button
                  onClick={() => stepTurn(1)}
                  disabled={!sorted.length}
                  className="flex-1 inline-flex items-center justify-center gap-xs px-sm py-xs rounded bg-accent-gold text-on-accent-gold font-semibold text-label-lg disabled:opacity-40"
                >
                  Siguiente
                  <Icon name="skip_next" size={16} />
                </button>
              </div>
              {activeEntry && (
                <div className="grid grid-cols-3 gap-xs">
                  <button
                    type="button"
                    onClick={() => changeHp(activeEntry, -1)}
                    className="py-xs rounded bg-semantic-danger/15 border border-semantic-danger/40 text-semantic-danger text-label-sm font-semibold"
                  >
                    -1 PG
                  </button>
                  <button
                    type="button"
                    onClick={() => changeHp(activeEntry, 1)}
                    className="py-xs rounded bg-semantic-hp/15 border border-semantic-hp/40 text-semantic-hp text-label-sm font-semibold"
                  >
                    +1 PG
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleReaction(activeEntry.id)}
                    className="py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                  >
                    {activeEntry.reactionUsed ? 'Reacción usada' : 'Reacción libre'}
                  </button>
                </div>
              )}

              <div className="pt-sm border-t border-outline/30 flex flex-wrap items-end gap-xs">
                <label className="flex-1 min-w-24 flex flex-col gap-xs">
                  <span className="text-label-sm text-text-secondary">Objetivos</span>
                  <span className="text-label-sm text-accent-gold font-semibold">{selectedTargets.length} seleccionados</span>
                </label>
                <input
                  type="number"
                  min="1"
                  value={massAmount}
                  onChange={(e) => setMassAmount(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Cantidad masiva de puntos de golpe"
                  className="w-16 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <button type="button" onClick={() => applyMassHp(-massAmount)} className="px-sm py-xs rounded bg-semantic-danger/15 border border-semantic-danger/40 text-semantic-danger text-label-sm font-semibold">
                  Dañar
                </button>
                <button type="button" onClick={() => applyMassHp(massAmount)} className="px-sm py-xs rounded bg-semantic-hp/15 border border-semantic-hp/40 text-semantic-hp text-label-sm font-semibold">
                  Curar
                </button>
                <select
                  value={massCondition}
                  onChange={(e) => setMassCondition(e.target.value)}
                  aria-label="Estado masivo"
                  className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  {CONDITIONS.map((condition) => <option key={condition}>{condition}</option>)}
                </select>
                <button type="button" onClick={applyMassCondition} className="px-sm py-xs rounded bg-semantic-warning/15 border border-semantic-warning/40 text-semantic-warning text-label-sm font-semibold">
                  Aplicar
                </button>
              </div>

              <p className="text-label-sm text-text-secondary">
                Selecciona filas con el icono de grupo. Espacio: siguiente turno · Flechas: cambiar turno · R: reglas · V: vista jugadores.
              </p>

              <div className="pt-sm border-t border-outline/30 flex items-center justify-between gap-sm">
                <span className="text-label-sm text-text-secondary">
                  Temporizador:{' '}
                  <strong
                    className={`tabular-data ${
                      turnSeconds <= 10 ? 'text-semantic-danger' : 'text-text-primary'
                    }`}
                  >
                    {String(Math.floor(turnSeconds / 60)).padStart(2, '0')}:
                    {String(turnSeconds % 60).padStart(2, '0')}
                  </strong>
                </span>
                <div className="flex items-center gap-xs">
                  <button
                    type="button"
                    onClick={() => {
                      if (turnSeconds === 0) setTurnSeconds(60);
                      setTimerRunning((r) => !r);
                    }}
                    className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-primary hover:border-accent-gold/50"
                  >
                    {timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setTurnSeconds(60);
                    }}
                    className="px-sm py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-accent-gold"
                  >
                    60s
                  </button>
                </div>
              </div>

              {npcsInEncounter.length > 0 && (
                <div className="pt-sm border-t border-outline/30 flex items-center justify-between text-label-sm">
                  <span className="text-text-secondary">Dificultad del encuentro</span>
                  <span
                    className={`px-sm py-0.5 rounded-full font-semibold ${
                      encounterEval.difficulty === 'Mortal'
                        ? 'bg-semantic-danger/20 text-semantic-danger'
                        : encounterEval.difficulty === 'Difícil'
                          ? 'bg-semantic-warning/20 text-semantic-warning'
                          : encounterEval.difficulty === 'Medio'
                            ? 'bg-accent-gold/20 text-accent-gold'
                            : 'bg-semantic-hp/20 text-semantic-hp'
                    }`}
                  >
                    {encounterEval.difficulty} ({encounterEval.rawXp.toLocaleString('es-ES')} PX)
                  </span>
                </div>
              )}

              {defeatedXp > 0 && characters.length > 0 && (
                <button
                  onClick={awardDefeatedXp}
                  className="w-full inline-flex items-center justify-center gap-xs px-sm py-xs rounded bg-semantic-hp/15 border border-semantic-hp text-semantic-hp font-semibold text-label-lg hover:bg-semantic-hp/25"
                >
                  <Icon name="trending_up" size={16} />
                  Repartir {defeatedXp.toLocaleString('es-ES')} PX al grupo
                </button>
              )}
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <div className="flex items-center justify-between gap-sm">
                <h2 className="epic-heading text-title-md text-accent-gold">Bestiario SRD y PNJ</h2>
                <button
                  type="button"
                  onClick={groupNpcInitiatives}
                  className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                >
                  Agrupar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEncounter((prev) => ({
                      ...prev,
                      entries: [
                        ...prev.entries,
                        {
                          id: crypto.randomUUID(),
                          kind: 'npc',
                          name: 'Acción de Guarida',
                          init: 20,
                          initBonus: 0,
                          hp: 1,
                          maxHp: 1,
                          ac: 0,
                          xp: 0,
                        },
                      ],
                    }));
                    toast('Acción de Guarida añadida (Inic. 20)', 'gold');
                  }}
                  className="px-xs py-0.5 rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm hover:bg-surface-hover"
                >
                  + Guarida (20)
                </button>
              </div>
              <div className="flex items-center gap-xs">
                <button
                  type="button"
                  onClick={saveEncounterTemplate}
                  className="px-sm py-xs rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold"
                >
                  Guardar encuentro
                </button>
              </div>
              {encounterLibrary.length > 0 && (
                <div className="flex flex-wrap gap-xs">
                  {encounterLibrary.map((template) => (
                    <div key={template.id} className="flex items-center gap-1 rounded bg-surface-2 border-subtle pl-sm pr-xs py-0.5">
                      <button type="button" onClick={() => loadEncounterTemplate(template)} className="text-label-sm text-text-primary hover:text-accent-gold">
                        {template.name} ({template.entries.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setEncounterLibrary((items) => items.filter((item) => item.id !== template.id))}
                        aria-label={`Eliminar plantilla ${template.name}`}
                        className="text-text-muted hover:text-semantic-danger"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center gap-xs">
                <select
                  value={encounterEnv}
                  onChange={(e) => setEncounterEnv(e.target.value)}
                  aria-label="Entorno de encuentro"
                  className="flex-1 px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  <option value="Mazmorra">Mazmorra</option>
                  <option value="Bosque">Bosque</option>
                  <option value="Catacumbas">Catacumbas</option>
                </select>
                <button
                  type="button"
                  onClick={generateEncounter}
                  className="px-sm py-xs rounded bg-accent-gold text-on-accent-gold text-label-sm font-semibold hover:brightness-110"
                >
                  Generar
                </button>
              </div>
              <input
                type="search"
                value={bestiaryQuery}
                onChange={(e) => setBestiaryQuery(e.target.value)}
                placeholder="Buscar monstruo SRD..."
                aria-label="Buscar en bestiario SRD"
                className="px-sm py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary focus:border-accent-gold focus:outline-none"
              />
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {SRD_MONSTERS.filter((m) =>
                  m.name.toLowerCase().includes(bestiaryQuery.trim().toLowerCase()),
                ).map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setNpcForm(preset)}
                    className="px-2 py-0.5 rounded bg-surface-2 border-subtle text-label-sm text-text-secondary hover:text-accent-gold hover:border-accent-gold/50 transition-colors"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
              <form onSubmit={addNpc} className="flex flex-col gap-sm">
                <input
                  type="text"
                  value={npcForm.name}
                  onChange={(e) => setNpcForm({ ...npcForm, name: e.target.value })}
                  placeholder="Nombre (ej. Goblin)"
                  aria-label="Nombre del monstruo o PNJ"
                  className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-sm">
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Bono inic.</span>
                    <input
                      type="number"
                      value={npcForm.bonus}
                      onChange={(e) => setNpcForm({ ...npcForm, bonus: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">PG máx.</span>
                    <input
                      type="number"
                      min="1"
                      value={npcForm.hp}
                      onChange={(e) => setNpcForm({ ...npcForm, hp: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">CA</span>
                    <input
                      type="number"
                      min="0"
                      value={npcForm.ac}
                      onChange={(e) => setNpcForm({ ...npcForm, ac: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">PX</span>
                    <input
                      type="number"
                      min="0"
                      value={npcForm.xp}
                      onChange={(e) => setNpcForm({ ...npcForm, xp: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-3 gap-sm">
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Ataque</span>
                    <input
                      type="text"
                      value={npcForm.atkName}
                      onChange={(e) => setNpcForm({ ...npcForm, atkName: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Impacto</span>
                    <input
                      type="number"
                      value={npcForm.atkBonus}
                      onChange={(e) => setNpcForm({ ...npcForm, atkBonus: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-xs">
                    <span className="text-label-sm text-text-secondary">Daño</span>
                    <input
                      type="text"
                      value={npcForm.atkDmg}
                      onChange={(e) => setNpcForm({ ...npcForm, atkDmg: e.target.value })}
                      className="px-sm py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data focus:border-accent-gold focus:outline-none"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-xs py-sm rounded bg-surface-2 border border-accent-gold/50 text-accent-gold font-semibold text-label-lg hover:bg-surface-hover"
                >
                  <Icon name="add" size={16} />
                  Añadir al combate
                </button>
              </form>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <h2 className="epic-heading text-title-md text-accent-gold">Reloj y Área</h2>
                <span className="text-label-sm text-text-primary tabular-data font-semibold">
                  {Math.floor(explorationMins / 60)}h {explorationMins % 60}m
                </span>
              </div>
              <div className="grid grid-cols-4 gap-xs">
                {[
                  [1, '+1m'],
                  [10, '+10m'],
                  [60, '+1h'],
                ].map(([m, lbl]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setExplorationMins((v) => v + m)}
                    className="py-xs rounded bg-surface-2 border-subtle text-label-sm text-accent-gold hover:border-accent-gold/50"
                  >
                    {lbl}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setExplorationMins(0)}
                  className="py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-muted hover:text-text-primary"
                >
                  0
                </button>
              </div>
              <form onSubmit={runAoeSave} className="grid grid-cols-4 gap-xs items-end pt-xs border-t border-outline/30">
                <select
                  value={aoeForm.attr}
                  onChange={(e) => setAoeForm((f) => ({ ...f, attr: e.target.value }))}
                  aria-label="Atributo de salvación"
                  className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary"
                >
                  <option value="des">DES</option>
                  <option value="con">CON</option>
                  <option value="sab">SAB</option>
                </select>
                <input
                  type="number"
                  min="1"
                  value={aoeForm.dc}
                  onChange={(e) => setAoeForm((f) => ({ ...f, dc: e.target.value }))}
                  aria-label="CD de salvación"
                  className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <input
                  type="number"
                  min="0"
                  value={aoeForm.dmg}
                  onChange={(e) => setAoeForm((f) => ({ ...f, dmg: e.target.value }))}
                  aria-label="Daño de área"
                  className="px-xs py-xs rounded bg-surface-2 border-subtle text-label-sm text-text-primary tabular-data"
                />
                <button
                  type="submit"
                  className="py-xs px-xs rounded bg-semantic-danger text-on-semantic-danger text-label-sm font-semibold"
                >
                  Área
                </button>
              </form>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md flex flex-col gap-sm">
              <div className="flex items-center justify-between">
                <h2 className="epic-heading text-title-md text-accent-gold">Descanso y Botín</h2>
                <button
                  type="button"
                  onClick={rollRandomLoot}
                  className="text-label-sm text-accent-gold hover:underline"
                >
                  Botín aleatorio
                </button>
              </div>
              <div className="grid grid-cols-2 gap-xs">
                <button
                  type="button"
                  onClick={groupNpcInitiatives}
                  className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                >
                  Agrupar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    restParty('short');
                    toast('Descanso corto grupal completado', 'gold');
                  }}
                  className="py-xs px-sm rounded bg-surface-2 border border-accent-gold/40 text-accent-gold text-label-sm font-semibold hover:bg-surface-hover"
                >
                  Descanso Corto
                </button>
                <button
                  type="button"
                  onClick={groupNpcInitiatives}
                  className="px-xs py-0.5 rounded bg-surface-2 border-subtle text-text-secondary hover:text-accent-gold text-label-sm"
                >
                  Agrupar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    restParty('long');
                    toast('Descanso largo grupal completado', 'heal');
                  }}
                  className="py-xs px-sm rounded bg-semantic-hp/15 border border-semantic-hp/50 text-semantic-hp text-label-sm font-semibold hover:bg-semantic-hp/25"
                >
                  Descanso Largo
                </button>
              </div>
              <form onSubmit={distributeLoot} className="grid grid-cols-4 gap-xs items-end">
                {[
                  ['po', 'PO'],
                  ['pp', 'PP'],
                  ['pc', 'PC'],
                ].map(([k, lbl]) => (
                  <label key={k} className="flex flex-col gap-0.5">
                    <span className="text-label-sm text-text-secondary">{lbl}</span>
                    <input
                      type="number"
                      min="0"
                      value={lootForm[k]}
                      onChange={(e) => setLootForm((f) => ({ ...f, [k]: e.target.value }))}
                      className="px-xs py-xs rounded bg-surface-2 border-subtle text-body-sm text-text-primary tabular-data"
                    />
                  </label>
                ))}
                <button
                  type="submit"
                  className="py-xs px-sm rounded bg-accent-gold text-on-accent-gold font-semibold text-label-sm hover:brightness-110"
                >
                  Repartir
                </button>
              </form>
            </section>

            <section className="bg-surface-1 border-subtle rounded-lg p-md text-body-sm text-text-secondary">
              <h2 className="epic-heading text-title-md text-accent-gold mb-sm">Cómo usarlo</h2>
              <p>
                1. Tira iniciativa. 2. Usa los botones + y − para cambiar PG. 3. Pasa el turno (flechas ← →).
                Los PG de los héroes se guardan también en su hoja.
              </p>
            </section>

            <details className="bg-surface-1 border-subtle rounded-lg p-md group">
              <summary className="flex items-center justify-between cursor-pointer list-none">
                <span className="epic-heading text-title-md text-accent-gold">
                  Registro ({(encounter.log || []).length})
                </span>
                <Icon
                  name="expand_more"
                  size={18}
                  className="text-text-secondary group-open:rotate-180 transition-transform"
                />
              </summary>
              <div className="mt-sm flex flex-col gap-1 max-h-48 overflow-y-auto text-label-sm text-text-secondary">
                {(encounter.log || []).length === 0 ? (
                  <p>Sin eventos registrados.</p>
                ) : (
                  (encounter.log || []).map((entryText, idx) => (
                    <div key={idx} className="py-0.5 border-b border-outline/20 last:border-0">
                      {entryText}
                    </div>
                  ))
                )}
              </div>
            </details>
          </aside>
        </div>
      </main>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}
