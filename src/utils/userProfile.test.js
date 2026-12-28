import { describe, expect, it } from 'vitest';
import {
  getCampaignResumeTarget, visiblePendingSnapshot,
  getInitialProfile,
  getSessionIdentity,
  getProfileInitials,
  loadOrCreateUserProfile,
  normalizeDisplayName,
  saveUserAvatar,
  saveUserDisplayName,
  validateDisplayName,
} from './userProfile';

describe('Identidad en la navegación', () => {
  const session = {
    isCloudSync: true, accountReady: true, isPermanentAccount: true,
    accountUser: { id: 'a', email: 'privado@example.org' },
    accountProfile: { id: 'a', display_name: 'Luna', avatar_key: 'shield' },
  };

  it('distingue el modo local, la comprobación y la sesión sin confirmar', () => {
    expect(getSessionIdentity({ ...session, isCloudSync: false })).toEqual({ state: 'local' });
    expect(getSessionIdentity({ ...session, accountReady: false })).toEqual({ state: 'checking' });
    expect(getSessionIdentity({ ...session, accountReady: false, syncStatus: 'error' })).toEqual({ state: 'unknown' });
    expect(getSessionIdentity({ ...session, accountUser: null })).toEqual({ state: 'unknown' });
  });

  it('un invitado con nombre y avatar no parece una cuenta registrada', () => {
    expect(getSessionIdentity({ ...session, isPermanentAccount: false,
      accountUser: { id: 'a', is_anonymous: true } })).toEqual({ state: 'guest' });
  });

  it('mantiene la identidad al perder conexión y descarta el perfil al cambiar de usuario', () => {
    expect(getSessionIdentity({ ...session, syncStatus: 'offline' })).toEqual({
      state: 'signed-in', profile: session.accountProfile,
    });
    const changed = getSessionIdentity({ ...session, accountUser: { id: 'b', user_metadata: { name: 'Sol' } } });
    expect(changed.profile).toMatchObject({ display_name: 'Sol', avatar_key: null });
  });

  it('evita mostrar el correo en la navegación', () => {
    const identity = getSessionIdentity({ ...session, accountProfile: { id: 'a', display_name: 'privado@example.org' } });
    expect(identity.profile.display_name).toBe('Mi cuenta');
  });
});

it('aísla diarios y fichas revocadas en la edición y la base sin mutar la copia recuperable',()=>{
  const before={characters:[{id:'a'},{id:'b'}],state:{personalJournals:{a:['A'],b:['B']},sharedNotes:'Nota'}};
  const original={...before,version:'v1',baseSnapshot:before};
  const next=visiblePendingSnapshot(original,[{id:'b'}]);
  expect(next.characters).toEqual([{id:'b'}]);
  expect(next.state).toEqual({personalJournals:{b:['B']},sharedNotes:'Nota'});
  expect(next.baseSnapshot.state).toEqual(next.state);
  expect(original.characters).toHaveLength(2);
  expect(original.state.personalJournals.a).toEqual(['A']);
});

function profileClient(initialProfile) {
  const updates = [];
  return {
    updates,
    from(table) {
      if (table !== 'user_profiles') throw new Error(`Tabla inesperada: ${table}`);
      let operation = 'select';
      let patch = null;
      const filters = {};
      const query = {
        select() { return query; },
        eq(column, value) { filters[column] = value; return query; },
        update(value) { operation = 'update'; patch = value; updates.push(value); return query; },
        insert(value) { operation = 'insert'; patch = value; updates.push(value); return query; },
        async maybeSingle() {
          if (operation === 'select') return { data: initialProfile, error: null };
          if (filters.id && filters.id !== initialProfile.id) return { data: null, error: null };
          if (filters.display_name_customized === false && initialProfile.display_name_customized) {
            return { data: null, error: null };
          }
          return { data: { ...initialProfile, ...patch }, error: null };
        },
        async single() { return query.maybeSingle(); },
      };
      return query;
    },
  };
}

describe('perfil de usuario', () => {
  it('normaliza espacios y conserva nombres con acentos', () => {
    expect(normalizeDisplayName('  María   del Mar ')).toBe('María del Mar');
    expect(validateDisplayName('María del Mar')).toEqual({ ok: true, displayName: 'María del Mar' });
  });

  it('rechaza nombres vacíos, demasiado largos y caracteres de control', () => {
    expect(validateDisplayName('  ').ok).toBe(false);
    expect(validateDisplayName('a'.repeat(33)).ok).toBe(false);
    expect(validateDisplayName('Jugador\u0000').ok).toBe(false);
  });

  it('obtiene un nombre y avatar seguros de Google sin usar el correo', () => {
    expect(getInitialProfile({
      id: 'user-1',
      user_metadata: { full_name: 'Ari Sol', avatar_url: 'https://images.example/avatar.png' },
      email: 'private@example.com',
    })).toEqual({
      id: 'user-1',
      display_name: 'Ari Sol',
      display_name_customized: false,
      avatar_url: 'https://images.example/avatar.png',
      avatar_key: null,
      avatar_customized: false,
    });
    expect(getInitialProfile({ id: 'user-2', email: 'private@example.com' }).display_name).toBe('Aventurero');
  });

  it('actualiza el nombre inicial al vincular Google, pero conserva el nombre personalizado', async () => {
    const autoProfile = {
    id: 'user-1', display_name: 'Invitado', display_name_customized: false, avatar_url: null,
    avatar_key: null, avatar_customized: false,
    };
    const autoClient = profileClient(autoProfile);
    const synced = await loadOrCreateUserProfile(autoClient, {
      id: 'user-1', user_metadata: { full_name: 'Bryn Vale', avatar_url: 'https://images.example/bryn.png' },
    });
    expect(synced.display_name).toBe('Bryn Vale');
    expect(synced.avatar_url).toBe('https://images.example/bryn.png');
    expect(autoClient.updates).toHaveLength(1);
    expect(autoClient.updates[0].display_name_customized).toBeUndefined();

    const customClient = profileClient({ ...autoProfile, display_name: 'Kael', display_name_customized: true });
    const custom = await loadOrCreateUserProfile(customClient, {
      id: 'user-1', user_metadata: { full_name: 'Bryn Vale' },
    });
    expect(custom.display_name).toBe('Kael');
    expect(customClient.updates).toHaveLength(0);

    const avatarClient = profileClient({
      ...autoProfile,
      display_name: 'Bryn Vale',
      avatar_key: 'shield',
      avatar_customized: true,
    });
    const avatar = await loadOrCreateUserProfile(avatarClient, {
      id: 'user-1', user_metadata: { full_name: 'Bryn Vale', avatar_url: 'https://images.example/bryn.png' },
    });
    expect(avatar.avatar_key).toBe('shield');
    expect(avatar.avatar_url).toBeNull();
    expect(avatarClient.updates).toHaveLength(0);
  });

  it('marca un nombre visible editado como personalizado', async () => {
    const client = profileClient({ id: 'user-1', display_name: 'Aventurero', display_name_customized: false });
    const result = await saveUserDisplayName(client, 'user-1', 'María');
    expect(result).toMatchObject({ ok: true, profile: { display_name: 'María', display_name_customized: true } });
  });

  it('guarda un avatar predeterminado y rechaza claves ajenas a la lista', async () => {
    const client = profileClient({ id: 'user-1', display_name: 'Ari', avatar_url: null, avatar_key: null, avatar_customized: false });
    const result = await saveUserAvatar(client, 'user-1', 'shield');
    expect(result).toMatchObject({ ok: true, profile: { avatar_key: 'shield', avatar_url: null } });
    expect(client.updates[0]).toMatchObject({ avatar_key: 'shield', avatar_url: null, avatar_customized: true });
    const invalid = await saveUserAvatar(client, 'user-1', 'unknown');
    expect(invalid.ok).toBe(false);
    expect(client.updates).toHaveLength(1);
  });

  it('genera iniciales y retoma solo una campaña remota de la membresía actual', () => {
    expect(getProfileInitials('Ari Sol')).toBe('AS');
    expect(getProfileInitials('Kael')).toBe('KA');
    const remote = { id: 'shared-1', isRemote: true };
    expect(getCampaignResumeTarget({ last_campaign_id: 'shared-1' }, [remote])).toBe(remote);
    expect(getCampaignResumeTarget({ last_campaign_id: 'revoked' }, [remote])).toBeNull();
    expect(getCampaignResumeTarget({ last_campaign_id: 'local' }, [{ id: 'local' }])).toBeNull();
  });
});
