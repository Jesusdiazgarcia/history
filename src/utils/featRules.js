import { FEATS } from '../data/feats.js';

const featByName = new Map();
for (const feat of FEATS) {
  for (const name of [feat.name, feat.legacyName].filter(Boolean)) {
    for (const key of [name.toLowerCase(), `dote: ${name}`.toLowerCase()]) {
      if (!featByName.has(key)) featByName.set(key, feat.id);
    }
  }
}

export const traitFeatId = trait => trait?.featId || featByName.get(String(trait?.name || '').toLowerCase()) || '';

export const hasFeat = (character, featId) => (character?.traits || []).some(trait => traitFeatId(trait) === featId);

export const featTrait = (character, featId) => (character?.traits || [])
  .find(trait => traitFeatId(trait) === featId) || null;

export const featChoicesFor = (character, featId) => featTrait(character, featId)?.featChoices || {};

export const characterFeatIds = character => new Set((character?.traits || []).map(traitFeatId).filter(Boolean));
