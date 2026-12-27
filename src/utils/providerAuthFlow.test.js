import { describe, expect, it } from 'vitest';
import {
  getProviderCallbackUrl,
  enabledProviders,
  providerFlowKey,
  startProviderAuth,
  verifyProviderSession,
  shouldBlockExternalAccountSwitch,
} from './providerAuthFlow';

describe.each(['google', 'discord'])('flujo de acceso con %s', (provider) => {
  const user = { id: 'guest', is_anonymous: false, identities: [{ provider }] };
  const session = async () => ({ data: { session: { user } } });

  it('renueva la sesión invitada y exige conservar su identidad', async () => {
    const auth = { refreshSession: session };
    expect((await verifyProviderSession(auth, { mode: 'link', userId: 'guest' }, provider)).ok).toBe(true);
    expect((await verifyProviderSession(auth, { mode: 'link', userId: 'other' }, provider)).ok).toBe(false);
  });

  it('comprueba el proveedor al entrar y rechaza una sesión de correo', async () => {
    expect((await verifyProviderSession({ getSession: session }, { mode: 'login' }, provider)).ok).toBe(true);
    const getSession = async () => ({ data: { session: { user: { ...user, identities: [{ provider: 'email' }] } } } });
    expect((await verifyProviderSession({ getSession }, { mode: 'login' }, provider)).ok).toBe(false);
  });

  it('genera una ruta de retorno absoluta para el proveedor OAuth', () => {
    expect(getProviderCallbackUrl('http://localhost:5173', provider)).toBe('http://localhost:5173/cuenta/' + provider);
    expect(getProviderCallbackUrl('https://deathandplays.example/', provider)).toBe('https://deathandplays.example/cuenta/' + provider);
  });

  it('bloquea el cambio de identidad invitada si hay campañas remotas o cambios pendientes', () => {
    expect(shouldBlockExternalAccountSwitch({
      isAnonymous: true,
      hasRemoteCampaign: true,
      hasPendingRemoteChanges: false,
    })).toBe(true);
    expect(shouldBlockExternalAccountSwitch({
      isAnonymous: true,
      hasRemoteCampaign: false,
      hasPendingRemoteChanges: true,
    })).toBe(true);
  });

  it('permite el acceso cuando no se perdería una sesión invitada compartida', () => {
    expect(shouldBlockExternalAccountSwitch({
      isAnonymous: true,
      hasRemoteCampaign: false,
      hasPendingRemoteChanges: false,
    })).toBe(false);
    expect(shouldBlockExternalAccountSwitch({
      isAnonymous: false,
      hasRemoteCampaign: true,
      hasPendingRemoteChanges: true,
    })).toBe(false);
  });
});

it('muestra solo los proveedores activos y admitidos', () => {
  expect(enabledProviders({ external: { google: true, discord: false } })).toEqual(['google']);
  expect(enabledProviders({ external: { discord: true, email: true } })).toEqual(['discord']);
  expect(enabledProviders({ external: { discord: true, google: true } })).toEqual(['google', 'discord']);
  expect(enabledProviders(null)).toEqual([]);
});

it('separa los retornos y conserva las sesiones de Google pendientes', async () => {
  expect(providerFlowKey('google')).toBe('death-plays-google-auth-flow-v1');
  expect(providerFlowKey('discord')).not.toBe(providerFlowKey('google'));
  expect(() => getProviderCallbackUrl('https://app.example', 'otro')).toThrow();
  const user = { id: 'guest', is_anonymous: false, identities: [{ provider: 'google' }] };
  const auth = { getSession: async () => ({ data: { session: { user } } }) };
  expect((await verifyProviderSession(auth, { mode: 'login' }, 'discord')).ok).toBe(false);
});

it.each(['discord', 'google'])('elige el método y retorno correctos para %s', async provider => {
  const origin = 'https://app.example';
  const expected = { provider, options: { redirectTo: origin + '/cuenta/' + provider } };
  const identity = value => value;
  expect(await startProviderAuth({ linkIdentity: identity }, provider, 'link', origin)).toEqual(expected);
  expect(await startProviderAuth({ signInWithOAuth: identity }, provider, 'login', origin)).toEqual(expected);
});
