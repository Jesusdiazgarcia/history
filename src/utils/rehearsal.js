export function createRehearsalEntries(characters, monsters, random = Math.random) {
  const heroes = Array.isArray(characters) ? characters : [];
  const enemies = Array.isArray(monsters) ? monsters : [];
  return [
    ...heroes.map((character) => ({
      id: `hero-${character.id}`,
      name: character.name || 'Héroe',
      kind: 'hero',
      initiativeBonus: Number.isFinite(Number(character.initiativeBonus))
        ? Number(character.initiativeBonus)
        : Math.floor(((Number.isFinite(Number(character.stats?.des)) ? Number(character.stats.des) : 10) - 10) / 2),
      hp: Math.max(0, Number(character.hp?.current) || 0),
      maxHp: Math.max(1, Number(character.hp?.max) || 1),
    })),
    ...enemies.map((monster, index) => ({
      id: `enemy-${monster.id || index}`,
      name: monster.name || `Enemigo ${index + 1}`,
      kind: 'enemy',
      initiativeBonus: Number(monster.bonus) || 0,
      hp: Math.max(0, Number(monster.hp) || 0),
      maxHp: Math.max(1, Number(monster.hp) || 1),
    })),
  ]
    .map((entry) => ({
      ...entry,
      initiative: Math.floor(random() * 20) + 1 + entry.initiativeBonus,
    }))
    .sort((left, right) =>
      right.initiative - left.initiative || left.name.localeCompare(right.name, 'es'),
    );
}

export function nextRehearsalTurn(round, activeIndex, entryCount) {
  if (entryCount < 1) return { round, activeIndex: -1 };
  const nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % entryCount;
  return {
    round: activeIndex >= 0 && nextIndex === 0 ? round + 1 : round,
    activeIndex: nextIndex,
  };
}
