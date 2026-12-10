import { describe, expect, it } from 'vitest';
import { matchesRuleSearch } from './rulesSearch';

describe('matchesRuleSearch', () => {
  it('ignores accents and case', () => {
    expect(matchesRuleSearch('CONCENTRACIÓN', 'Concentración activa')).toBe(true);
  });

  it('finds rules using beginner-friendly synonyms', () => {
    expect(matchesRuleSearch('d20', 'Cómo funcionan los Dados')).toBe(true);
    expect(matchesRuleSearch('caído', 'Al llegar a 0 PG')).toBe(true);
    expect(matchesRuleSearch('hechizo', 'Concentración')).toBe(true);
    expect(matchesRuleSearch('CD', 'CD (Clase de Dificultad)')).toBe(true);
    expect(matchesRuleSearch('CA', 'CA (Clase de Armadura)')).toBe(true);
    expect(matchesRuleSearch('espacios', 'Ranuras de Conjuro')).toBe(true);
    expect(matchesRuleSearch('reacción', 'Tu Turno en Combate')).toBe(true);
  });

  it('does not match an unrelated rule', () => {
    expect(matchesRuleSearch('d20', 'Cobertura Media')).toBe(false);
  });
});
