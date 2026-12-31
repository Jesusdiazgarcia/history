import { describe, expect, it } from 'vitest';
import {
  getGoogleCallbackUrl,
  verifyGoogleSession,
  guestSwitchWarning,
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

  it('avisa antes de cambiar de invitado y admite continuar solo con ese aviso confirmado', () => {
    const guest = { id: 'invitado', is_anonymous: true };
    const campaigns = [{ id: 'local' }, { id: 'mesa', isRemote: true, role: 'owner' }];
    const warning = guestSwitchWarning(guest, campaigns, () => false);
    expect(warning).toMatchObject({ count: 1, pending: false, owner: true });
    expect(guestSwitchWarning(guest, campaigns, () => false, warning.key)).toBeNull();
    const pending = guestSwitchWarning(guest, campaigns, () => true, warning.key);
    expect(pending.pending).toBe(true);
    expect(guestSwitchWarning(guest, campaigns, () => true, pending.key)).toBeNull();
    expect(guestSwitchWarning({ ...guest, id: 'otro' }, campaigns, () => false, warning.key)).toBeTruthy();
  });

  it('permite el acceso cuando no se perdería una sesión invitada compartida', () => {
    expect(guestSwitchWarning({ is_anonymous: true }, [{ id: 'local' }], () => false)).toBeNull();
    expect(guestSwitchWarning(user, [{ isRemote: true }], () => true)).toBeNull();
  });
});
