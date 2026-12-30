import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { CampaignSyncBadge } from './CampaignSharingStatus';

const campaign = { id: 'campaign-1', isRemote: true };

it('muestra el mismo estado guardado para mesa y DM con nombre accesible', () => {
  const markup = renderToStaticMarkup(<CampaignSyncBadge campaign={campaign} isCloudSync
    syncStatus="synced" syncLabel="Guardado · 15:28" syncTitle="Última sincronización: 15:28 · 2 en línea" />);

  expect(markup).toContain('role="status"');
  expect(markup).toContain('data-state="synced"');
  expect(markup).toContain('Guardado · 15:28');
  expect(markup).toContain('<svg');
  expect(markup).toContain('semantic-hp');
  expect(markup).toContain('Última sincronización: 15:28');
});

it('distingue campaña local, desconexión y error con texto e icono explícitos', () => {
  const local = renderToStaticMarkup(<CampaignSyncBadge campaign={{ id: 'local' }} isCloudSync
    syncStatus="synced" syncLabel="Guardado · 15:28" />);
  const offline = renderToStaticMarkup(<CampaignSyncBadge campaign={campaign} isCloudSync syncStatus="offline" />);
  const error = renderToStaticMarkup(<CampaignSyncBadge campaign={campaign} isCloudSync syncStatus="error" />);

  expect(local).toContain('Solo local');
  expect(local).toContain('data-state="local"');
  expect(offline).toContain('Sin conexión');
  expect(offline).toContain('data-state="offline"');
  expect(error).toContain('Error de sincronización');
  expect(error).toContain('data-state="error"');
});
