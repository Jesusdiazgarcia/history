import { expect, it } from 'vitest';
import { balanceEncounter } from './encounterBalance';
import { evaluateEncounter } from './character';

const hero = { name: 'Lyra', level: 1, hp: { current: 10, max: 10 } };
const party = [hero, hero, hero];
const monster = { name: 'Ogro', xp: 160 };

it('mantiene el presupuesto por nivel del grupo descansado y los PX de recompensa', () => {
  const group = [...party, { ...hero, level: 5 }];
  const result = balanceEncounter(group, [monster]);
  expect(result.base).toEqual(evaluateEncounter(group, [monster]));
  expect(result.current).toEqual(result.base);
  expect(result.current.difficulty).toBe('Trivial');
  expect(balanceEncounter(party, [monster]).current.difficulty).toBe('Medio');
});

it('las heridas y los recursos consumidos elevan la previsión, sin alterar las fichas', () => {
  const worn = { ...hero, hp: { current: 4, max: 10 }, resources: [{ max: 3, current: 0 }] };
  const result = balanceEncounter([worn, worn, worn], [monster]);
  expect(result.current.difficulty).toBe('Mortal');
  expect(result.base.difficulty).toBe('Medio');
  expect(result.current.rawXp).toBe(160);
  expect(worn.hp.current).toBe(4);
  const shielded = { ...hero, hp: { current: 4, max: 10, temp: 8 } };
  expect(balanceEncounter([shielded], []).party[0].capacity).toBe(1);
});

it('pondera magia por nivel sin duplicar pacto antiguo e incluye usos de rasgos', () => {
  const caster = { ...hero, slots: { 1: [true], 3: [false] }, pactLevel: 3 };
  const modern = { ...caster, slots: { 1: [true] }, pactSlots: [false] };
  const result = balanceEncounter([caster, modern, { ...hero, traits: [{ maxUses: 2, uses: 0 }] }], [monster]);
  expect(result.party[0].info).toContain('magia 25%');
  expect(result.party[0].capacity).toBe(result.party[1].capacity);
  expect(result.party[2].capacity).toBeLessThan(1);
});

it('descuenta incapacitados y penaliza desventaja y agotamiento', () => {
  const party = [
    { ...hero, conditions: ['Paralizado'] },
    { ...hero, hp: { current: 0, max: 10, temp: 2 } },
    { ...hero, conditions: ['Envenenado'], exhaustion: 1 },
  ];
  const result = balanceEncounter(party, [monster]);
  expect(result.available).toBe(1);
  expect(result.current.adjustedXp).toBe(240);
  expect(result.party[2].capacity).toBeLessThan(1);
  expect(balanceEncounter(party.slice(0, 2), [monster]).issue).toBe('Nadie puede actuar');
});

it('omite aliados, guaridas, compañeros y derrotados, y distingue datos incompletos', () => {
  const enemies = [{ ...monster, side: 'ally' }, { ...monster, companionOf: 'x' }, { ...monster, lair: true }, { ...monster, hp: 0 }];
  expect(balanceEncounter(party, enemies).issue).toBe('Sin enemigos');
  expect(balanceEncounter([], [monster]).issue).toBe('Sin grupo');
  const result = balanceEncounter(party, [...enemies, monster, { name: 'Desconocido', xp: '' }]);
  expect(result.count).toBe(2);
  expect(result.issue).toBe('Faltan PX');
});
