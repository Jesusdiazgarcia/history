import { describe, expect, it } from 'vitest';
import { openNavigationDetails } from './navigationTargets';

describe('Destinos internos dentro de secciones plegables', () => {
  it('abre el destino y todas sus secciones contenedoras antes de desplazar', () => {
    const outer = { tagName: 'DETAILS', open: false, parentElement: null };
    const inner = { tagName: 'DETAILS', open: false, parentElement: outer };
    const target = { tagName: 'BUTTON', parentElement: inner };

    openNavigationDetails(target);

    expect(inner.open).toBe(true);
    expect(outer.open).toBe(true);
  });

  it('abre una sección si el propio destino es un desplegable', () => {
    const parent = { tagName: 'DETAILS', open: false, parentElement: null };
    const target = { tagName: 'DETAILS', open: false, parentElement: parent };

    openNavigationDetails(target);

    expect(target.open).toBe(true);
    expect(parent.open).toBe(true);
    expect(() => openNavigationDetails(null)).not.toThrow();
  });
});
