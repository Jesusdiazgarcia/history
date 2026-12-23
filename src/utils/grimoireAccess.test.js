import { describe, expect, it } from 'vitest';
import { hasGrimoire } from './spellcasting';

describe('hasGrimoire', () => {
  it('lo muestra a lanzadores, incluido el brujo', () => {
    expect(hasGrimoire({ classLine: 'Mago 1', slots: { 1: [true, true] } })).toBe(true);
    expect(hasGrimoire({ classLine: 'Brujo 1', slots: {}, pactSlots: [true], pactLevel: 1 })).toBe(true);
  });
  it('lo muestra al multiclasear en una clase con magia', () => {
    expect(hasGrimoire({ classLine: 'Bárbaro 3 / Mago 1', slots: { 1: [true, true] } })).toBe(true);
  });
  it('lo oculta a quien no lanza conjuros', () => {
    expect(hasGrimoire({ classLine: 'Guerrero 5', slots: {} })).toBe(false);
    expect(hasGrimoire({ classLine: 'Bárbaro 3' })).toBe(false);
  });
});
