import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import CampaignCharacterSetupDialog from './CampaignCharacterSetupDialog';

it('explica las dos rutas para elegir personaje después de aceptar una invitación', () => {
  const html = renderToStaticMarkup(<CampaignCharacterSetupDialog
    open
    campaignName="La cripta"
    characters={[{
      key: 'local:hero-1',
      campaignName: 'Campaña local',
      character: { id: 'hero-1', name: 'Iria', classLine: 'Clériga · Nivel 3', level: 3, ac: 16, hp: { current: 22, max: 24 } },
    }]}
    ready
    onCreate={() => {}}
    onUse={() => {}}
    onImportCode={() => {}}
    onImportFile={() => {}}
    onLater={() => {}}
  />);

  expect(html).toContain('role="dialog"');
  expect(html).toContain('Crear un personaje nuevo');
  expect(html).toContain('Usar una ficha que ya tienes');
  expect(html).toContain('Iria · Clériga · Nivel 3');
  expect(html).toContain('Se copia aquí; la ficha original');
});
