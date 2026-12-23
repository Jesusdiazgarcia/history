import { balanceEncounter } from './encounterBalance';
import { isEncounterEnemy } from './combatNavigation';

const DIFFICULTY_RANK = {
  Trivial: 0,
  'Fácil': 1,
  Media: 2,
  'Difícil': 3,
  Mortal: 4,
};

export function toNpcTemplate(entry) {
  if (!entry || typeof entry !== 'object' || !isEncounterEnemy(entry)) return null;
  const maxHp = Math.max(1, Number(entry.maxHp ?? entry.hp) || 1);
  return {
    id: entry.templateId || entry.id || crypto.randomUUID(),
    kind: 'npc',
    side: 'enemy',
    name: String(entry.name || 'Enemigo').trim(),
    ac: Number(entry.ac) || 10,
    hp: maxHp,
    maxHp,
    xp: Math.max(0, Number(entry.xp) || 0),
    initBonus: Number(entry.initBonus) || 0,
    atkName: entry.atkName || 'Ataque',
    atkBonus: Number(entry.atkBonus) || 0,
    atkDmg: entry.atkDmg || '1d6',
    ...(entry.profile ? { profile: { ...entry.profile } } : {}),
  };
}

export function toEncounterTemplate(name, entries = [], createdAt = new Date().toISOString()) {
  const enemies = (Array.isArray(entries) ? entries : [])
    .map(toNpcTemplate)
    .filter(Boolean);
  return {
    id: crypto.randomUUID(),
    name: String(name || 'Encuentro guardado').trim() || 'Encuentro guardado',
    createdAt,
    entries: enemies,
  };
}

const cloneAsReinforcement = (base, index) => ({
  ...base,
  id: `${base.id}-copy-${index}`,
  name: `${base.name} ${index + 1}`,
});

export function suggestEncounterScale(heroes = [], enemies = [], targetDifficulty = 'Media') {
  const safeHeroes = Array.isArray(heroes) ? heroes : [];
  const safeEnemies = (Array.isArray(enemies) ? enemies : [])
    .filter((entry) => entry && isEncounterEnemy({ kind: 'npc', ...entry }));

  const current = balanceEncounter(safeHeroes, safeEnemies);
  if (!safeHeroes.length) {
    return { current, targetDifficulty, suggestion: null, reason: 'Sin personajes presentes para estimar el encuentro.' };
  }
  if (!safeEnemies.length) {
    return { current, targetDifficulty, suggestion: null, reason: 'Sin enemigos en el encuentro.' };
  }
  if (current.issue === 'Faltan PX') {
    return {
      current,
      targetDifficulty,
      suggestion: null,
      reason: 'Hay enemigos sin PX positivos. Completa sus PX antes de re-escalar automáticamente.',
    };
  }
  const targetRank = DIFFICULTY_RANK[targetDifficulty];
  if (targetRank === undefined) {
    return { current, targetDifficulty, suggestion: null, reason: 'Dificultad objetivo no válida.' };
  }
  const currentRank = DIFFICULTY_RANK[current.current.difficulty] ?? DIFFICULTY_RANK[current.base.difficulty];
  if (currentRank === targetRank) {
    return {
      current,
      targetDifficulty,
      suggestion: {
        enemies: safeEnemies,
        balance: current,
        delta: 0,
        summary: `El encuentro ya está en dificultad ${targetDifficulty}.`,
      },
      reason: '',
    };
  }

  const sortedByXp = [...safeEnemies].sort((a, b) => (Number(a.xp) || 0) - (Number(b.xp) || 0));
  const weakest = sortedByXp[0];
  let best = null;

  if (currentRank > targetRank) {
    // Reducir retirando primero los enemigos de menor PX, dejando al menos 1.
    for (let removeCount = 1; removeCount < safeEnemies.length; removeCount += 1) {
      const candidate = sortedByXp.slice(removeCount);
      const balance = balanceEncounter(safeHeroes, candidate);
      const rank = DIFFICULTY_RANK[balance.current.difficulty];
      best = { enemies: candidate, balance, delta: -removeCount, rank };
      if (rank <= targetRank) break;
    }
  } else {
    // Aumentar añadiendo copias conservadoras del enemigo de menor PX (máximo +4).
    for (let addCount = 1; addCount <= 4; addCount += 1) {
      const extra = Array.from({ length: addCount }, (_, idx) => cloneAsReinforcement(weakest, idx));
      const candidate = [...safeEnemies, ...extra];
      const balance = balanceEncounter(safeHeroes, candidate);
      const rank = DIFFICULTY_RANK[balance.current.difficulty];
      best = { enemies: candidate, balance, delta: addCount, rank };
      if (rank >= targetRank) break;
    }
  }

  if (!best) {
    return {
      current,
      targetDifficulty,
      suggestion: null,
      reason: 'No se encontró un ajuste automático conservador. Prueba a cambiar la composición manualmente.',
    };
  }

  const action = best.delta < 0
    ? `Quitar ${Math.abs(best.delta)} enemigo${Math.abs(best.delta) === 1 ? '' : 's'} de menor PX`
    : `Añadir ${best.delta} copia${best.delta === 1 ? '' : 's'} de ${weakest.name}`;
  return {
    current,
    targetDifficulty,
    suggestion: {
      enemies: best.enemies,
      balance: best.balance,
      delta: best.delta,
      summary: `${action}: ${current.current.difficulty} → ${best.balance.current.difficulty}`,
    },
    reason: '',
  };
}
