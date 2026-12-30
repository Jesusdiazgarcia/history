import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import CampaignReader from './CampaignReader';

it('presenta el pasaje como una página de lectura accesible', () => {
  const scene = { id: 'entrada', title: 'La puerta de piedra', passages: ['El viento se apagó al cruzar el umbral.'] };
  const html = renderToStaticMarkup(<CampaignReader
    source={{ scenes: [scene], sections: [], starts: [], reports: [] }}
    book={{ id: 'cripta' }}
    index={0}
    director={{}}
    onSave={() => {}}
  />);

  expect(html).toContain('data-page-turn');
  expect(html).toContain('aria-live="polite"');
  expect(html).toContain('role="progressbar"');
  expect(html).toContain('Avance de esta escena');
  expect(html).toContain('El viento se apagó al cruzar el umbral.');
});
