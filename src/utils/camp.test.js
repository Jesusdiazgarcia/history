import { describe, expect, it } from 'vitest';
import { spendCampDie, restSummary } from './camp';

describe('descanso de campamento', () => {
  const camp = { type: 'long', members: ['conscious', 'stable', 'dead'], start: {} };

  it('no permite gastar un dado de golpe en un personaje a 0 PG', () => {
    const hero = { id: 'stable', name: 'Ada', hp: { current: 0, max: 44, temp: 9 },
      stats: { con: 10 }, hitDice: '5d10', hitDiceSpent: 2, deathSaves: { ok: 3, stable: true } };
    expect(spendCampDie(hero, 10, 8)).toBe(hero);
  });

  it('excluye del resumen a fichas a 0 PG o muertas y conserva las del grupo que pueden descansar', () => {
    const heroes = [
      { id: 'conscious', name: 'Ada', hp: { current: 1, max: 44 }, hitDice: '5d10', hitDiceSpent: 5 },
      { id: 'stable', name: 'Bryn', hp: { current: 0, max: 20 }, hitDice: '3d8', hitDiceSpent: 2 },
      { id: 'dead', name: 'Cira', dead: true, hp: { current: 0, max: 20 }, hitDice: '2d8', hitDiceSpent: 0 },
    ];
    const rows = restSummary(camp, heroes);
    expect(rows.map(row => row.id)).toEqual(['conscious']);
    expect(rows[0]).toMatchObject({ hp: 43, dice: 5 });
  });
});
