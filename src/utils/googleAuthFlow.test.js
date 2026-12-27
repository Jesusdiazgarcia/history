import { describe, expect, it } from 'vitest';
import {
  getGoogleCallbackUrl,
  verifyGoogleSession,
  shouldBlockExternalAccountSwitch,
} from './googleAuthFlow';

describe('flujo de acceso con Google', () => {
  const user = { id: 'guest', is_anonymous: false, identities: [{ provider: 'google' }] };
  const session = async () => ({ data: { session: { user } } });

  it('renueva la sesión invitada y exige conservar su identidad', async () => {
    const auth = { refreshSession: session };
    expect((await verifyGoogleSession(auth, { mode: 'link', userId: 'guest' })).ok).toBe(true);
    expect((await verifyGoogleSession(auth, { mode: 'link', userId: 'other' })).ok).toBe(false);
  });

  it('comprueba el proveedor al entrar y rechaza una sesión de correo', async () => {
    expect((await verifyGoogleSession({ getSession: session }, { mode: 'login' })).ok).toBe(true);
    const getSession = async () => ({ data: { session: { user: { ...user, identities: [{ provider: 'email' }] } } } });
    expect((await verifyGoogleSession({ getSession }, { mode: 'login' })).ok).toBe(false);
  });

  it('genera una ruta de retorno absoluta para el proveedor OAuth', () => {
    expect(getGoogleCallbackUrl('http://localhost:5173')).toBe('http://localhost:5173/cuenta/google');
    expect(getGoogleCallbackUrl('https://deathandplays.example/')).toBe('https://deathandplays.example/cuenta/google');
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
