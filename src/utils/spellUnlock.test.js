import { describe, expect, it } from 'vitest';
import { spellUnlock } from './spellcasting';

const fireball = { level: 3, classes: ['Mago'] };

describe('spellUnlock', () => {
  it('indica el nivel de clase que desbloquea el conjuro', () => {
    expect(spellUnlock(fireball, { classLine: 'Mago 1' })).toEqual({ className: 'Mago', level: 5 });
  });
  it('no ofrece conjuros de otra clase', () => {
    expect(spellUnlock(fireball, { classLine: 'Clérigo 5' })).toBeNull();
  });
});
