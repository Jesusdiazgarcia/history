const DISPLAY_NAME_MAX_LENGTH = 32;
export const PROFILE_AVATARS = Object.freeze([
  { key: 'swords', label: 'Espadas cruzadas' },
  { key: 'shield', label: 'Escudo' },
  { key: 'auto_awesome', label: 'Magia' },
  { key: 'explore', label: 'Exploración' },
  { key: 'psychology', label: 'Conocimiento' },
  { key: 'visibility', label: 'Vigilancia' },
]);

function containsControlCharacters(value) {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0);
    return codePoint <= 0x1f || (codePoint >= 0x7f && codePoint <= 0x9f);
  });
}

export function normalizeDisplayName(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export function validateDisplayName(value) {
  const displayName = normalizeDisplayName(value);
  if (!displayName) return { ok: false, error: 'Escribe un nombre para mostrar.' };
  if (displayName.length > DISPLAY_NAME_MAX_LENGTH) {
    return { ok: false, error: `El nombre puede tener hasta ${DISPLAY_NAME_MAX_LENGTH} caracteres.` };
  }
  if (containsControlCharacters(displayName)) {
    return { ok: false, error: 'El nombre contiene caracteres no permitidos.' };
  }
  return { ok: true, displayName };
}

export function getInitialProfile(user) {
  const metadata = user?.user_metadata || {};
  const candidate = metadata.full_name || metadata.name || metadata.preferred_username;
  const checked = validateDisplayName(candidate);
  const avatarUrl = [metadata.avatar_url, metadata.picture]
    .find((value) => typeof value === 'string' && value.startsWith('https://')) || null;
  return {
    id: user?.id,
    display_name: checked.ok ? checked.displayName : user?.is_anonymous ? 'Invitado' : 'Aventurero',
    display_name_customized: false,
    avatar_url: avatarUrl,
    avatar_key: null,
    avatar_customized: false,
  };
}

export function getSessionIdentity({ isCloudSync, accountReady, accountUser, isPermanentAccount, accountProfile, syncStatus }) {
  if (!isCloudSync) return { state: 'local' };
  if (!accountReady) {
    return { state: ['error', 'offline'].includes(syncStatus) ? 'unknown' : 'checking' };
  }
  if (!accountUser) return { state: 'unknown' };
  if (!isPermanentAccount) return { state: 'guest' };

  // Al cambiar de sesión, el perfil anterior puede seguir en memoria durante la carga.
  const profile = accountProfile?.id === accountUser.id ? accountProfile : getInitialProfile(accountUser);
  const name = normalizeDisplayName(profile.display_name);
  return {
    state: 'signed-in',
    profile: { ...profile, display_name: !name || name.includes('@') ? 'Mi cuenta' : name },
  };
}

export function getProfileInitials(name) {
  const words = normalizeDisplayName(name).split(' ').filter(Boolean);
  return words.length > 1
    ? `${words[0][0]}${words.at(-1)[0]}`.toLocaleUpperCase('es')
    : (words[0]?.slice(0, 2) || 'DP').toLocaleUpperCase('es');
}

// Una reasignación no debe reintroducir una ficha o su diario desde una edición sin conexión.
// Filtrar también la base para que la comparación a tres bandas no proponga borrarlos.
export function visiblePendingSnapshot(pending, characters) {
  const ids = new Set(characters.map(hero=>hero.id));
  const project = snapshot => {
    const journals = snapshot.state?.personalJournals;
    return {
      ...snapshot,
      characters: Array.isArray(snapshot.characters) ? snapshot.characters.filter(hero=>ids.has(hero?.id)) : [],
      ...(journals ? {state: {...snapshot.state, personalJournals: Object.fromEntries(
        Object.entries(journals).filter(([id])=>ids.has(id)),
      )}} : {}),
    };
  };
  return {...project(pending), ...(pending.baseSnapshot ? {baseSnapshot: project(pending.baseSnapshot)} : {})};
}

export function getCampaignResumeTarget(preferences, campaigns) {
  const id = preferences?.last_campaign_id;
  return campaigns.find((campaign) => campaign.id === id && campaign.isRemote) || null;
}

const PROFILE_COLUMNS = 'id, display_name, display_name_customized, avatar_url, avatar_key, avatar_customized, created_at, updated_at';
const PREFERENCE_COLUMNS = 'user_id, last_campaign_id, last_character_ids, last_views, updated_at';

export async function loadOrCreateUserProfile(client, user) {
  const existing = await client.from('user_profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', user.id)
    .maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data) {
    const initial = getInitialProfile(user);
    const shouldRefreshProviderName = !existing.data.display_name_customized &&
      initial.display_name !== 'Aventurero' && initial.display_name !== 'Invitado' &&
      initial.display_name !== existing.data.display_name;
    const shouldAddProviderAvatar = !existing.data.avatar_customized && !existing.data.avatar_url && !existing.data.avatar_key && initial.avatar_url;
    if (!shouldRefreshProviderName && !shouldAddProviderAvatar) return existing.data;
    let updateQuery = client.from('user_profiles')
      .update({
        ...(shouldRefreshProviderName ? { display_name: initial.display_name } : {}),
        ...(shouldAddProviderAvatar ? { avatar_url: initial.avatar_url } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);
    if (shouldRefreshProviderName) updateQuery = updateQuery.eq('display_name_customized', false);
    if (shouldAddProviderAvatar) updateQuery = updateQuery.eq('avatar_customized', false);
    const update = await updateQuery
      .select(PROFILE_COLUMNS)
      .maybeSingle();
    if (update.error) throw update.error;
    if (update.data) return update.data;
    const raced = await client.from('user_profiles')
      .select(PROFILE_COLUMNS)
      .eq('id', user.id)
      .single();
    if (raced.error) throw raced.error;
    return raced.data;
  }

  const created = await client.from('user_profiles')
    .insert(getInitialProfile(user))
    .select(PROFILE_COLUMNS)
    .single();
  if (!created.error) return created.data;
  if (created.error.code !== '23505') throw created.error;

  const raced = await client.from('user_profiles')
    .select(PROFILE_COLUMNS)
    .eq('id', user.id)
    .single();
  if (raced.error) throw raced.error;
  return raced.data;
}

export async function saveUserDisplayName(client, userId, value) {
  const validation = validateDisplayName(value);
  if (!validation.ok) return validation;
  const result = await client.from('user_profiles')
    .update({ display_name: validation.displayName, display_name_customized: true, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single();
  if (result.error) throw result.error;
  return { ok: true, profile: result.data };
}

export async function saveUserAvatar(client, userId, avatarKey, avatarUrl = null) {
  const normalizedKey = avatarKey || null;
  if (normalizedKey && !PROFILE_AVATARS.some((avatar) => avatar.key === normalizedKey)) {
    return { ok: false, error: 'Elige uno de los avatares disponibles.' };
  }
  const normalizedUrl = typeof avatarUrl === 'string' && avatarUrl.startsWith('https://') ? avatarUrl : null;
  if (avatarUrl && !normalizedUrl) return { ok: false, error: 'La foto debe usar una dirección segura.' };
  const result = await client.from('user_profiles')
    .update({ avatar_key: normalizedKey, avatar_url: normalizedUrl, avatar_customized: true, updated_at: new Date().toISOString() })
    .eq('id', userId)
    .select(PROFILE_COLUMNS)
    .single();
  if (result.error) throw result.error;
  return { ok: true, profile: result.data };
}

export async function loadUserPreferences(client, userId) {
  const result = await client.from('user_preferences')
    .select(PREFERENCE_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (result.error) throw result.error;
  return result.data || { user_id: userId, last_campaign_id: null, last_character_ids: {} };
}

export async function saveUserPreferences(client, userId, patch) {
  const result = await client.from('user_preferences')
    .upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    .select(PREFERENCE_COLUMNS)
    .single();
  if (result.error) throw result.error;
  return result.data;
}
