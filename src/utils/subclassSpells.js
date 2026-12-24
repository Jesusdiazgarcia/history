import { mod, specializationLevel } from './character.js';
import { characterFeatIds, featChoicesFor, traitFeatId } from './featRules.js';

// Solo identificadores del grimorio integrado. Los preparados manuales se guardan aparte.
const grants = [
  ['Clérigo', 'Dominio de la Vida', { 3: [2, 7, 15], 5: [17] }],
  ['Clérigo', 'Dominio de la Luz', { 5: [10] }],
  ['Clérigo', 'Dominio del Engaño', { 7: [19] }],
  ['Druida', 'Círculo de la Luna', { 3: [7] }],
  ['Paladín', 'Juramento de los Antiguos', { 5: [5] }],
  ['Paladín', 'Juramento de Venganza', { 5: [5, 6], 13: [19] }],
  ['Explorador', 'Errante Feérico', { 5: [5], 13: [19] }],
  ['Hechicero', 'Linaje Dracónido', { 5: [12] }],
  ['Hechicero', 'Hechicería Mecánica', { 3: [15], 9: [20] }],
  ['Brujo', 'El Archifey', { 3: [5] }],
  ['Brujo', 'El Infernal', { 5: [10] }],
  ['Brujo', 'El Celestial', { 3: [7, 15], 5: [17] }],
];

export function grantedSpells(char) {
  const ids = new Set();
  for (const [owner, name, tiers] of grants) {
    const level = specializationLevel(char, owner, name);
    if (!level) continue;
    for (const [min, spells] of Object.entries(tiers)) {
      if (level >= Number(min)) for (const id of spells) ids.add(id);
    }
  }
  const featIds = characterFeatIds(char);
  if (featIds.has('tocado-hadas')) {
    ids.add(200);
    featChoicesFor(char, 'tocado-hadas').spells?.forEach(id => ids.add(Number(id)));
  }
  if (featIds.has('tocado-sombras')) {
    ids.add(41);
    featChoicesFor(char, 'tocado-sombras').spells?.forEach(id => ids.add(Number(id)));
  }
  if (featIds.has('telequinetico')) ids.add(27);
  if (featIds.has('telepatico')) ids.add(201);
  if (featIds.has('lanzador-rituales')) featChoicesFor(char, 'lanzador-rituales').spells?.forEach(id => ids.add(Number(id)));
  return ids;
}

export function preparedIdsFor(char) {
  return [...new Set([...(char?.preparedSpells || []), ...grantedSpells(char)])];
}

export const freeFeatSpell = (char, spellId) => (char?.traits || []).find(trait =>
  traitFeatId(trait) && trait.freeSpellIds?.map(Number).includes(Number(spellId)) &&
  Number(trait.freeSpellUses?.[spellId]) > 0,
);

export function afterSpellCast(char, spell, slot) {
  if (!slot || slot < 1 || spell.school !== 'Abjuración') return char;
  const wizard = specializationLevel(char, 'Mago', 'Escuela de Abjuración');
  if (!wizard) return char;
  const max = 2 * wizard + mod(char.stats.int);
  return { ...char, arcaneWard: char.arcaneWard == null ? max : Math.min(max, char.arcaneWard + 2 * slot) };
}
