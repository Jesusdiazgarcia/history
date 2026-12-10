import { describe, expect, it } from 'vitest';
import { suggestActionChecks } from './actionGuidance';

describe('narrative action guidance', () => {
  it('suggests relevant checks without depending on accents or capitalization', () => {
    expect(suggestActionChecks('Quiero NEGOCIAR con el guardia'))
      .toContainEqual({ key: 'persuasión', reason: 'Convencer, negociar o pedir ayuda con tacto.' });
    expect(suggestActionChecks('Buscar una pista en la cerradura').map(({ key }) => key))
      .toEqual(['investigacion']);
  });

  it('returns no forced suggestion for an unclear action', () => {
    expect(suggestActionChecks('Hablar con el DM')).toEqual([]);
    expect(suggestActionChecks('   ')).toEqual([]);
  });
});
