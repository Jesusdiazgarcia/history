import { characterPactSlots, characterSpellSlots, mod, profBonus } from './character';
import { LINEAGES } from '../data/dndData';
import { portraitClass } from './gameArt';

export function levelHitPoints(char, dieResult, featId) {
  const lineage = LINEAGES.find(({ name }) => name === char.race);
  const hasTough = char.traits?.some((trait) => trait.name?.includes('Duro'));
  const tough = featId === 'duro' ? (char.level + 1) * 2 : hasTough ? 2 : 0;
  return Math.max(1, dieResult + mod(char.stats.con)) + (lineage?.hpPerLevel || 0) + tough;
}

// Algunas fichas anteriores al generador guardan «Pícara (Asesina) 7».
const classWord = /\p{L}+(?=\s*(?:\([^)]*\))?\s+\d+\s*$)/u;

export function advancementLine(line, original) {
  const labels = String(original || '').split('/');
  return String(line || '').split('/').map((segment, index) => {
    const label = labels[index]?.match(classWord)?.[0];
    const name = portraitClass({ classLine: segment });
    return name ? segment.replace(classWord, label || name) : segment;
  }).join('/');
}

export function levelChanges(before, after, attributes) {
  const changes = [];
  const bonus = profBonus(after.level);
  if (bonus > profBonus(before.level)) {
    changes.push(['military_tech', 'Competencia +' + bonus, 'Mejoran las tiradas en las que aplicas tu competencia.']);
  }
  for (const { name, key } of attributes) {
    if (after.stats[key] > before.stats[key]) {
      changes.push(['trending_up', name, before.stats[key] + ' → ' + after.stats[key]]);
    }
  }
  for (const trait of (after.traits || []).slice(before.traits?.length || 0)) {
    changes.push(['auto_awesome', trait.name, trait.desc]);
  }
  const previous = characterSpellSlots(before);
  for (const [tier, slots] of Object.entries(characterSpellSlots(after))) {
    const added = slots.length - (previous[tier]?.length || 0);
    if (added > 0) {
      changes.push(['menu_book', 'Espacios de nivel ' + tier,
        '+' + added + (added === 1 ? ' espacio' : ' espacios') + ' · ' + slots.length + ' en total']);
    }
  }
  const pact = characterPactSlots(after).length;
  if (pact && (pact > characterPactSlots(before).length || after.pactLevel > (before.pactLevel || 0))) {
    changes.push(['dark_mode', 'Magia de pacto', pact + (pact === 1 ? ' espacio' : ' espacios') + ' de nivel ' + after.pactLevel]);
  }
  return changes;
}
