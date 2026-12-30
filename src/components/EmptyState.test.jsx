import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import EmptyState from './EmptyState';

it('presenta errores como avisos y conserva un mensaje accionable', () => {
  const html = renderToStaticMarkup(<EmptyState tone="error" title="No se pudo guardar"
    description="Comprueba la conexión y vuelve a intentarlo." />);

  expect(html).toContain('role="alert"');
  expect(html).toContain('No se pudo guardar');
  expect(html).toContain('Comprueba la conexión y vuelve a intentarlo.');
  expect(html).toContain('semantic-danger');
});

it('mantiene los estados de carga como estado ocupado y accesible', () => {
  const html = renderToStaticMarkup(<EmptyState loading title="Cargando campaña" description="Un momento." />);

  expect(html).toContain('role="status"');
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('motion-safe:animate-spin');
  expect(html).toContain('<svg');
});
