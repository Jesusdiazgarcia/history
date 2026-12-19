import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { dieColor, dieEvent, materials, readDiceStyle, saveDiceStyle } from './diceStyle';
import { createCombatEventReader } from './gameSound';

describe('Dados de mesa', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('incluye la textura, los números y la geometría compatible para cada material', () => {
    for (const { id } of materials) {
      const folder = new URL('../../public/assets/themes/' + id + '/', import.meta.url);
      const { diceAvailable, material, meshFile } = JSON.parse(readFileSync(new URL('theme.config.json', folder), 'utf8'));
      expect(diceAvailable).toEqual(['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']);
      for (const asset of [meshFile || '../default/default.json', material.bumpTexture, material.specularTexture,
        material.diffuseTexture.light, material.diffuseTexture.dark]) {
        expect(existsSync(new URL(asset, folder))).toBe(true);
      }
    }
  });

  it('conserva el color por caras del juego clásico y el acabado de los nuevos juegos', () => {
    expect(dieColor(materials[0], 20)).not.toEqual(dieColor(materials[0], 6));
    for (const material of materials.slice(1)) {
      expect(dieColor(material, 20)).toBe(dieColor(material, 6));
    }
  });

  it('recupera las preferencias y tolera datos antiguos o almacenamiento bloqueado', () => {
    const data = new Map();
    vi.stubGlobal('localStorage', { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) });
    const saved = { material: materials[2], trails: false };
    saveDiceStyle(saved);
    expect(readDiceStyle()).toEqual(saved);
    vi.stubGlobal('localStorage', { getItem: () => '{"material":"desconocido"}' });
    expect(readDiceStyle()).toEqual({ material: materials[0], trails: true });
    vi.stubGlobal('localStorage', null);
    expect(() => saveDiceStyle(saved)).not.toThrow();
    expect(readDiceStyle().material).toEqual(materials[0]);
  });

  it('solo celebra el dado conservado con ventaja y desventaja', () => {
    const attack = { dice: [20, 20], attack: true, mode: 'adv' };
    expect(dieEvent(attack, [1, 20])).toBe('¡Golpe crítico!');
    expect(dieEvent(attack, [1, 18])).toBeNull();
    expect(dieEvent({ ...attack, mode: 'dis' }, [20, 1])).toBe('¡Pifia!');
    expect(dieEvent({ ...attack, mode: 'dis' }, [20, 5])).toBeNull();
  });

  it('espera la aprobación de un crítico compartido y no lo repite al resincronizar', () => {
    const attack = { dice: [20, 20], attack: true, mode: 'adv', deferCritical: true };
    expect(dieEvent(attack, [1, 20])).toBeNull();
    expect(dieEvent({ ...attack, dice: [20] }, [20])).toBeNull();
    expect(dieEvent({ ...attack, mode: 'dis' }, [20, 1])).toBe('¡Pifia!');
    const read = createCombatEventReader([]);
    const rejected = { id: 'a', text: 'Anulada' };
    const approved = { id: 'b', critical: true };
    expect(read([rejected]).some(event => event.critical)).toBe(false);
    expect(read([approved, rejected]).filter(event => event.critical)).toEqual([approved]);
    expect(read([{ ...approved }, rejected])).toEqual([]);
  });

  it('distingue naturales de ataques y descarta lotes, cancelaciones y otros dados', () => {
    expect(dieEvent({ dice: [20] }, [1])).toBe('1 natural');
    expect(dieEvent({ dice: [20] }, [20])).toBe('20 natural');
    expect(dieEvent({ dice: [20], attack: true }, [1])).toBe('¡Pifia!');
    expect(dieEvent({ dice: [20, 20] }, [20, 1])).toBeNull();
    expect(dieEvent({ dice: [20] }, null)).toBeNull();
    expect(dieEvent({ dice: [6] }, [1])).toBeNull();
    expect(dieEvent({ dice: [20, 6], mode: 'adv' }, [20, 1])).toBeNull();
  });
});
