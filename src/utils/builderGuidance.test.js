import { describe, expect, it } from 'vitest';
import {
  auditBuilderState,
  computeOriginBonuses,
  resolveCompatibleBackgroundSelection,
} from './builderGuidance';

describe('builderGuidance', () => {
  it('never doubles origin attribute bonuses even if duplicate keys exist', () => {
    const bonuses = computeOriginBonuses(
      { mode: 'twoOne', keys: ['fue', 'fue', 'con'] },
      { abilityOptions: ['fue', 'con', 'sab'] },
    );
    expect(bonuses).toEqual({ fue: 2, con: 1 });
  });

  it('retains compatible background origin keys when switching backgrounds', () => {
    const next = resolveCompatibleBackgroundSelection(
      { mode: 'twoOne', keys: ['des', 'car'] },
      { abilityOptions: ['fue', 'des', 'con'] },
    );
    expect(next).toEqual({ mode: 'twoOne', keys: ['des', 'fue'] });
  });

  it('flags missing skills, overspent points, duplicate origin bonuses, and overlapping background skills', () => {
    const audit = auditBuilderState({
      name: 'Nuevo Héroe',
      background: { abilityOptions: ['fue', 'con'], skills: ['conArcano'] },
      originSelection: { mode: 'twoOne', keys: ['fue', 'fue'] },
      cls: { name: 'Guerrero' },
      level: 1,
      pickedSkills: ['conArcano'],
      skillLimit: 2,
      remaining: -2,
    });

    expect(audit.canSave).toBe(false);
    expect(audit.issues.length).toBeGreaterThanOrEqual(3);
    expect(audit.overlappingSkills).toEqual(['conArcano']);
    expect(audit.warnings.some((item) => item.text.includes('C. Arcano'))).toBe(true);
    expect(audit.warnings.some((item) => item.text.includes('conArcano'))).toBe(false);
  });
});
