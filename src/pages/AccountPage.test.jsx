import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { useGame } from '../context/GameContext';
import AccountPage from './AccountPage';

vi.mock('../context/GameContext', () => ({ useGame: vi.fn() }));
vi.mock('../lib/supabase', () => ({ googleEnabled: vi.fn() }));

function loginPage(session) {
  useGame.mockReturnValue({ isCloudSync: true, localCampaignSummaries: [], ...session });
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/cuenta/entrar']}><AccountPage /></MemoryRouter>,
  );
}

it.each(['offline', 'error'])('permite reintentar si la sesión inicial falla (%s)', syncStatus => {
  const html = loginPage({ accountReady: false, syncStatus });
  expect(html).toContain('Reintentar acceso');
  expect(html).not.toContain('Preparando la sesión segura');
});

it('muestra los campos de acceso cuando termina de prepararse la sesión invitada', () => {
  expect(loginPage({ accountReady: false, syncStatus: 'local' })).toContain('Preparando la sesión segura');
  const html = loginPage({ accountReady: true, accountUser: { is_anonymous: true } });
  expect(html).toContain('id="account-email"');
  expect(html).toContain('id="account-password"');
  expect(html).not.toContain('Reintentar acceso');
});
