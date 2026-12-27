export const providerNames = { google: 'Google', discord: 'Discord' };

export function enabledProviders(settings) {
  return Object.keys(providerNames).filter(id => settings?.external?.[id] === true);
}

export function providerFlowKey(provider) {
  if (!Object.hasOwn(providerNames, provider)) throw new Error('Proveedor desconocido');
  return `death-plays-${provider}-auth-flow-v1`;
}

export async function startProviderAuth(auth, provider, mode, origin) {
  const options = { redirectTo: getProviderCallbackUrl(origin, provider) };
  return mode === 'link'
    ? auth.linkIdentity({ provider, options })
    : auth.signInWithOAuth({ provider, options });
}

export async function verifyProviderSession(auth, flow, provider) {
  const linking = flow.mode === 'link';
  const { data, error } = linking ? await auth.refreshSession() : await auth.getSession();
  if (error) throw error;
  const user = data.session?.user;
  if (linking && (!flow.userId || user?.id !== flow.userId)) {
    return { ok: false, error: 'La sesión cambió. Revisa la cuenta activa antes de volver a vincular la cuenta.' };
  }
  if (!user?.id || user.is_anonymous !== false || !user.identities?.some(identity => identity.provider === provider)) {
    return { ok: false, retryable: linking, error: 'No se pudo confirmar tu identidad. Vuelve a intentarlo desde Cuenta.' };
  }
  return { ok: true, mode: flow.mode, user };
}

export function getProviderCallbackUrl(origin, provider) {
  if (!Object.hasOwn(providerNames, provider)) throw new Error('Proveedor desconocido');
  return new URL('/cuenta/' + provider, origin).toString();
}

export function shouldBlockExternalAccountSwitch({
  isAnonymous,
  hasRemoteCampaign,
  hasPendingRemoteChanges,
}) {
  return Boolean(isAnonymous && (hasRemoteCampaign || hasPendingRemoteChanges));
}
