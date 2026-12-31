import { describe, expect, it } from 'vitest';
import { DM_OVERVIEW_STEPS, DM_STEPS, PLAYER_OVERVIEW_STEPS, PLAYER_STEPS } from './tutorialGuides';

describe('Recorridos completos de aprendizaje', () => {
  it('ofrece cuatro paradas visuales de orientación para cada perfil', () => {
    expect(PLAYER_OVERVIEW_STEPS).toHaveLength(4);
    expect(DM_OVERVIEW_STEPS).toHaveLength(4);
    for (const step of [...PLAYER_OVERVIEW_STEPS, ...DM_OVERVIEW_STEPS]) {
      expect(step.visual).toHaveLength(3);
      expect(step.visual.every(({ icon, label }) => icon && label)).toBe(true);
    }
  });

  it('explica ocho tareas principales para jugadores', () => {
    expect(PLAYER_STEPS).toHaveLength(8);
    expect(PLAYER_STEPS.map(({ title }) => title)).toEqual([
      'Tu cuenta y tus partidas',
      'Entra a una campaña',
      'Crea o elige tu personaje',
      'Lee tu ficha sin memorizar reglas',
      'Sigue la escena en Mesa',
      'Usa tu turno de combate',
      'Conjuros, objetos y recursos',
      'Coordínate con el grupo',
    ]);
  });

  it('explica ocho tareas principales para el DM', () => {
    expect(DM_STEPS).toHaveLength(8);
    expect(DM_STEPS.map(({ title }) => title)).toEqual([
      'Cuenta, modo local y campaña compartida',
      'Invita al grupo y asigna fichas',
      'Prepara la aventura y sus referencias',
      'Narra la escena para el grupo',
      'Prepara la mesa y el tablero',
      'Inicia y avanza el combate',
      'Resuelve acciones de jugadores',
      'Cierra la sesión y revisa el progreso',
    ]);
  });

  it('ofrece explicación, comprobación, consejo y destino en cada paso', () => {
    const destinations = new Set([
      'campaign', 'roster', '/cuenta', '/mesa', '/mesa#acciones', '/aprender',
      '/dm?area=preparar', '/dm?area=director', '/combate', '/mesa?preview=dm', '/dm?area=mesa',
    ]);
    for (const step of [...PLAYER_STEPS, ...DM_STEPS]) {
      expect(step.icon).toBeTruthy();
      expect(step.description.length).toBeGreaterThan(30);
      expect(step.detail.length).toBeGreaterThan(20);
      expect(step.result.length).toBeGreaterThan(20);
      expect(step.tip.length).toBeGreaterThan(20);
      expect(step.area).toBeTruthy();
      expect(step.action).toBeTruthy();
      expect(step.destination).toBeTruthy();
      expect(destinations.has(step.destination)).toBe(true);
      expect(step.visual).toHaveLength(3);
      expect(step.visual.every(({ icon, label }) => icon && label)).toBe(true);
    }
  });
});
