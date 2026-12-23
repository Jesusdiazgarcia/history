import { describe, expect, it } from 'vitest';
import { suggestEncounterScale, toEncounterTemplate, toNpcTemplate } from './encounterScale';

const makeHero = (id, level = 3) => ({
  id,
  name: `Héroe ${id}`,
  level,
  hp: { current: 24, max: 24, temp: 0 },
  stats: { fue: 14, des: 12, con: 14, int: 10, sab: 12, car: 10 },
  resources: [],
  traits: [],
  conditions: [],
});

const makeGoblin = (id, xp = 50) => ({
  id,
  kind: 'npc',
  side: 'enemy',
  name: 'Goblin',
  ac: 15,
  hp: 7,
  maxHp: 7,
  xp,
  atkName: 'Cimitarra',
  atkBonus: 4,
  atkDmg: '1d6+2',
});

describe('encounterScale', () => {
  it('limpia estado temporal al guardar plantillas de PNJ y encuentros', () => {
    const template = toNpcTemplate({
      ...makeGoblin('g1'),
      hp: 2,
      maxHp: 12,
      init: 17,
      conditions: ['Derribado'],
      effects: [{ name: 'Marca' }],
      strikesUsed: 1,
    });
    expect(template).toMatchObject({ hp: 12, maxHp: 12, xp: 50, name: 'Goblin' });
    expect(template.init).toBeUndefined();
    expect(template.conditions).toBeUndefined();
    expect(template.effects).toBeUndefined();

    const enc = toEncounterTemplate('Emboscada', [makeGoblin('g1'), { id: 'h1', kind: 'hero', name: 'Hero' }]);
    expect(enc.name).toBe('Emboscada');
    expect(enc.entries).toHaveLength(1);
  });

  it('bloquea el re-escalado automático cuando faltan PX positivos', () => {
    const result = suggestEncounterScale([makeHero('1')], [makeGoblin('g1', 0)], 'Media');
    expect(result.suggestion).toBeNull();
    expect(result.reason).toMatch(/PX/i);
  });

  it('propone reducir enemigos cuando el encuentro es demasiado difícil para el grupo', () => {
    const heroes = [makeHero('1', 1)];
    const enemies = [makeGoblin('g1', 100), makeGoblin('g2', 100), makeGoblin('g3', 100), makeGoblin('g4', 100)];
    const result = suggestEncounterScale(heroes, enemies, 'Media');
    expect(result.suggestion).not.toBeNull();
    expect(result.suggestion.delta).toBeLessThan(0);
    expect(result.suggestion.enemies.length).toBeLessThan(enemies.length);
    expect(result.suggestion.summary).toMatch(/Quitar/i);
  });

  it('propone añadir enemigos cuando el grupo supera fácilmente el encuentro', () => {
    const heroes = [makeHero('1', 5), makeHero('2', 5), makeHero('3', 5), makeHero('4', 5)];
    const enemies = [makeGoblin('g1', 50)];
    const result = suggestEncounterScale(heroes, enemies, 'Difícil');
    expect(result.suggestion).not.toBeNull();
    expect(result.suggestion.delta).toBeGreaterThan(0);
    expect(result.suggestion.enemies.length).toBeGreaterThan(1);
    expect(result.suggestion.summary).toMatch(/Añadir/i);
  });
});
