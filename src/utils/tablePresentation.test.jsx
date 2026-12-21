import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import CombatantPortrait from '../pages/combat/CombatantPortrait';
import { classifyItem, itemRarity, equipmentChange } from './inventoryVisual';
import { computeArmorAc } from './character';
import { resolveAmbienceMode, ambientPattern } from './dynamicAmbience';

it('muestra los estados con ilustración o sin ella y los oculta en personajes secretos', () => {
  const portrait = (name, concealed = false) => renderToStaticMarkup(
    <CombatantPortrait name={name} concealed={concealed} entry={{kind:'npc',conditions:['Envenenado']}} />);
  expect(portrait('Ogro 2')).toContain('ogre.jpg');
  expect(portrait('Ogro 2')).toContain('portrait-state-fx--poisoned');
  expect(portrait('Fantasma')).toContain('portrait-state-fx--poisoned');
  expect(portrait('Ogro', true)).not.toMatch(/ogre.jpg|poisoned/);
  const hero = renderToStaticMarkup(<CombatantPortrait hero={{hp:{current:0}}} entry={{kind:'hero',hp:10}} />);
  expect(hero).toContain('portrait-state-fx--unconscious');
});
it('los materiales y la descripción no dan armadura ni rareza', () => {
  const rope = {name:'Cuerda de cuero', equipped:true, description:'Encontrada con el dragón legendario'};
  expect(classifyItem(rope)).toBe('misc');
  expect(computeArmorAc({inventory:[rope]})).toBeNull();
  expect(itemRarity(rope).id).toBe('comun');
  expect(itemRarity({name:'Piel de dragón'}).id).toBe('comun');
  expect(classifyItem({name:'Guantes de cuero'})).toBe('hands');
  expect(classifyItem({name:'Cuerda',slot:'main'})).toBe('main');
});
it('cambiar armadura conserva los accesorios y el escudo y recalcula la CA', () => {
  const inventory = ['Armadura de placas','Capa','Escudo','Anillo','Coraza'].map((name,i)=>({name,equipped:i<4}));
  const change = equipmentChange(inventory,4);
  expect(change.replaced).toEqual(['Armadura de placas']);
  expect(computeArmorAc({inventory:change.next})).toBe(16);
  expect(inventory[0].equipped).toBe(true);
  expect(change.next.slice(1).every(i=>i.equipped)).toBe(true);
});
it('el peligro solo afecta a participantes presentes y la victoria caduca aunque sigas en combate', () => {
  const now = Date.now();
  const options = {now,path:'/combate',characters:[{id:'a',hp:{current:0,max:12}}]};
  const liveTable = { combatants:[{kind:'enemy'},{kind:'hero',characterId:'b'}] };
  expect(resolveAmbienceMode({liveTable}, options)).toBe('combat');
  liveTable.combatants.push({kind:'hero',characterId:'a'});
  expect(resolveAmbienceMode({liveTable}, options)).toBe('danger');
  expect(resolveAmbienceMode({liveTable,playerInfo:{attendance:{a:false}}}, options)).toBe('combat');
  liveTable.combatants[0].healthStatus='Caído';
  const state = {liveTable, encounterResults:[{outcome:'Victoria',createdAt:new Date(now).toISOString()}]};
  expect(resolveAmbienceMode(state,options)).toBe('victory');
  expect(resolveAmbienceMode(state,{...options,now:now+300000})).toBe('exploration');
});
it('cambia melodía y ritmo según la escena y respeta el silencio', () => {
  const combat = ambientPattern('combat',[110,165]);
  const rest = ambientPattern('rest',[110,165]);
  expect(combat.melody).not.toEqual(rest.melody);
  expect(combat.interval).toBeLessThan(rest.interval);
  expect(ambientPattern('victory',[]).melody).toEqual([]);
});
