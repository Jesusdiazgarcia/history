import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { useGame } from '../context/GameContext';
import { useMobileLayout } from '../utils/navigation';
import AdventureNav from './AdventureNav';

vi.mock('../context/GameContext', () => ({ useGame: vi.fn() }));
vi.mock('../utils/navigation', () => ({ useMobileLayout: vi.fn() }));

function renderNav(mobile, isPermanentAccount = false) {
  useMobileLayout.mockReturnValue(mobile);
  useGame.mockReturnValue({
    campaignState: {}, tableSelection: {}, isCloudSync: true, accountReady: true,
    accountUser: { id: 'test', is_anonymous: !isPermanentAccount }, isPermanentAccount,
  });
  return renderToStaticMarkup(<MemoryRouter><AdventureNav /></MemoryRouter>);
}

it('abre el formulario directamente al tocar la cabecera de invitado en móvil', () => {
  const html = renderNav(true);
  expect(html).toMatch(/<a [^>]*class="adventure-account"[^>]*href="\/cuenta\/entrar"/);
  expect(html).toContain('Iniciar sesión');
  expect(html).toContain('href="/cuenta"');
});

it('mantiene el acceso a Cuenta con sesión iniciada y en escritorio', () => {
  for (const html of [renderNav(true, true), renderNav(false)]) {
    expect(html).toMatch(/<a [^>]*class="adventure-account"[^>]*href="\/cuenta"/);
  }
});
