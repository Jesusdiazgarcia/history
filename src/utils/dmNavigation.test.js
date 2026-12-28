import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDmArea, readDmArea, rememberDmArea, resolveDmArea } from './dmNavigation';

describe('Continuidad de la vista del Director', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('recupera una vista válida de la misma campaña y respeta una ruta explícita', () => {
    const values = new Map();
    vi.stubGlobal('window', {
      sessionStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
      },
    });
    rememberDmArea('campaign-a', 'director');
    rememberDmArea('campaign-b', 'mesa');

    expect(readDmArea('campaign-a')).toBe('director');
    expect(resolveDmArea(new URLSearchParams(), 'campaign-a', 'preparar')).toBe('director');
    expect(resolveDmArea(new URLSearchParams(), 'campaign-b')).toBe('mesa');
    expect(resolveDmArea(new URLSearchParams('area=mesa'), 'campaign-a', 'preparar')).toBe('mesa');
    expect(resolveDmArea(new URLSearchParams('area=invalid'), 'campaign-a', 'preparar')).toBe('director');
  });

  it('usa la preferencia de cuenta si esta pestaña aún no tiene un área reciente', () => {
    vi.stubGlobal('window', {
      sessionStorage: { getItem: () => null, setItem: () => {} },
    });

    expect(resolveDmArea(new URLSearchParams(), 'campaign-a', 'director')).toBe('director');
    expect(resolveDmArea(new URLSearchParams('area=preparar'), 'campaign-a', 'director')).toBe('preparar');
  });

  it('rechaza vistas desconocidas y un almacenamiento del navegador no disponible', () => {
    const sessionStorage = {
      getItem: () => 'arbitrary-value',
      setItem: () => { throw new Error('Storage blocked'); },
    };
    vi.stubGlobal('window', { sessionStorage });

    expect(isDmArea('preparar')).toBe(true);
    expect(isDmArea('director')).toBe(true);
    expect(isDmArea('mesa')).toBe(true);
    expect(isDmArea('private')).toBe(false);
    expect(readDmArea('campaign-a')).toBeNull();
    expect(() => rememberDmArea('campaign-a', 'director')).not.toThrow();
    expect(resolveDmArea(new URLSearchParams(), 'campaign-a')).toBe('preparar');
  });
});
