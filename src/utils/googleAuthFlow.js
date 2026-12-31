export const GOOGLE_AUTH_FLOW_KEY = 'death-plays-google-auth-flow-v1';

export async function verifyGoogleSession(auth, flow) {
  const linking = flow.mode === 'link';
  const { data, error } = linking ? await auth.refreshSession() : await auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  if (linking && (!flow.userId || user?.id !== flow.userId)) {
    return { ok: false, error: 'La sesión cambió. Revisa la cuenta activa antes de volver a vincular Google.' };
  }
  if (!user?.id || user.is_anonymous !== false || !user.identities?.some(identity => identity.provider === 'google')) {
    return { ok: false, retryable: linking, error: 'No se pudo confirmar la identidad de Google. Vuelve a intentarlo desde Cuenta.' };
  }
  return { ok: true, mode: flow.mode, user };
}

export function getGoogleCallbackUrl(origin) {
  return new URL('/cuenta/google', origin).toString();
}

export function guestSwitchWarning(user, campaigns, hasPending, confirmedKey) {
  if (!user?.is_anonymous) return null;
  const shared = campaigns.filter(c => c.isRemote);
  if (!shared.length) return null;
  const pending = shared.some(c => hasPending(c.id));
  const key = JSON.stringify([user.id, shared.map(c => [c.id, c.role]), pending]);
  if (confirmedKey === key) return null;
  return { key, count: shared.length, pending, owner: shared.some(c => c.role === 'owner') };
}
