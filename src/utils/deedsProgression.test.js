import { expect, it } from 'vitest';
import { DEFAULT_CHARACTERS } from '../data/dndData';
import { buildProgressionTree } from './progressionTree';
import { recordHpDeeds, removeOperationDeeds, summarizeDeeds } from './deeds';

const hit = { heroId:'a', operationId:'op', targetId:'orc', before:4, after:0, critical:true, enemy:true };
it('registra los PG perdidos una sola vez por objetivo, incluso al repetir un crítico', () => {
  const map = recordHpDeeds({}, hit);
  expect(recordHpDeeds(map, hit)).toBe(map);
  expect(summarizeDeeds(map.a)).toMatchObject({ damage:4, great:1, decisive:1 });
  expect(recordHpDeeds(map, {...hit, before:0})).toBe(map);
});
it('un rescate corresponde a quien cura y deshacer una acción múltiple conserva otras hazañas', () => {
  const map = recordHpDeeds({}, hit);
  const cure = {...hit, operationId:'cure', enemy:false, targetId:'b', before:0, after:3};
  expect(recordHpDeeds(map, {...cure, targetId:'a'})).toBe(map);
  const healed = recordHpDeeds(recordHpDeeds(map, cure), {...cure, targetId:'c', before:2});
  expect(summarizeDeeds(healed.a)).toMatchObject({healing:4, rescues:1});
  expect(healed.b).toBeUndefined();
  expect(removeOperationDeeds(healed, 'cure')).toEqual(map);
});
it('conserva clase y subclase de la ficha antigua de la asesina', () => {
  const tree = buildProgressionTree(DEFAULT_CHARACTERS.find(h => h.classLine.includes('Asesina')));
  expect(tree.branches[0]).toMatchObject({name:'Pícaro',subclass:'Asesina',level:7});
});
it('cada rama multiclasista propone solo el siguiente nivel alcanzable', () => {
  const tree = buildProgressionTree({classLine:'Guerrero 8 / Mago 3',level:11});
  expect(new Set(tree.next.map(node => node.className))).toEqual(new Set(['Guerrero','Mago']));
  expect(tree.next.every(node => node.level === node.classLevel + 1)).toBe(true);
  const max = buildProgressionTree({classLine:'Guerrero 10 / Mago 10', level:20});
  expect(max.next).toEqual([]);
  expect(max.unlocked).toBe(max.total);
});
