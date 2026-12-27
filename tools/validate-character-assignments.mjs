// Ejecutar con Node 22+. Valida permisos, privacidad y sincronización en PostgreSQL efímero.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite({ parsers: {1184: value => value} });
const owner = crypto.randomUUID();
const firstPlayer = crypto.randomUUID();
const secondPlayer = crypto.randomUUID();
const outsider = crypto.randomUUID();

async function as(userId, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [userId]);
    return (await tx.query(sql, params)).rows;
  });
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create publication supabase_realtime;
    create schema auth;
    create schema extensions;
    create function extensions.digest(input text, algorithm text) returns bytea
      language sql immutable as $$ select convert_to(input, 'UTF8') $$;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    create table public.campaigns (
      id text primary key,
      name text not null default 'Campaign',
      characters jsonb not null default '[]'::jsonb,
      state jsonb not null default '{}'::jsonb,
      updated_at timestamptz not null default now()
    );
    create table public.campaign_members (
      campaign_id text not null references public.campaigns(id) on delete cascade,
      user_id uuid not null references auth.users(id) on delete cascade,
      role text not null check (role in ('owner','member')),
      created_at timestamptz not null default now(),
      primary key (campaign_id,user_id)
    );
    create table public.campaign_invites (
      campaign_id text primary key references public.campaigns(id) on delete cascade,
      invite_hash text not null unique,
      expires_at timestamptz not null default now() + interval '1 day',
      use_count integer not null default 0,
      max_uses integer
    );
    create function public.is_campaign_member(p_campaign_id text) returns boolean
      language sql stable security definer set search_path = pg_catalog, public, auth, pg_temp as $$
        select exists (
          select 1 from public.campaign_members
          where campaign_id = p_campaign_id and user_id = auth.uid()
        )
      $$;
    create function public.is_campaign_owner(p_campaign_id text) returns boolean
      language sql stable security definer set search_path = pg_catalog, public, auth, pg_temp as $$
        select exists (
          select 1 from public.campaign_members
          where campaign_id = p_campaign_id and user_id = auth.uid() and role = 'owner'
        )
      $$;
    grant usage on schema auth, public, extensions to authenticated, anon;
    grant select on public.campaign_members to authenticated;
    grant select, update on public.campaigns to authenticated;
    alter table public.campaign_members enable row level security;
    create policy own_memberships_only on public.campaign_members
      for select to authenticated using (user_id = (select auth.uid()));
  `);
  await db.query('insert into auth.users (id) values ($1),($2),($3),($4)', [owner, firstPlayer, secondPlayer, outsider]);
  await db.query('insert into public.campaigns (id,characters) values ($1,$2::jsonb)', [
    'shared-campaign', JSON.stringify([{ id: 'hero-1' }, { id: 'hero-2' }, { id: 'hero-3' }]),
  ]);
  await db.query('insert into public.campaign_members (campaign_id,user_id,role) values ($1,$2,$3),($1,$4,$5),($1,$6,$5)', [
    'shared-campaign', owner, 'owner', firstPlayer, 'member', secondPlayer,
  ]);

  const migration = await readFile(new URL('../supabase_character_assignments.sql', import.meta.url), 'utf8');
  await db.exec(migration);
  await db.exec(migration);

  await as(owner, 'select * from public.assign_campaign_character($1,$2,$3)', ['shared-campaign', 'hero-1', firstPlayer]);
  await assert.rejects(as(firstPlayer, 'select * from public.assign_campaign_character($1,$2,$3)', ['shared-campaign', 'hero-2', firstPlayer]), /assignment_owner_required/);
  await as(owner, 'select * from public.assign_campaign_character($1,$2,$3)', ['shared-campaign', 'hero-2', firstPlayer]);

  assert.deepEqual(
    await as(firstPlayer, "select has_column_privilege('authenticated','public.campaigns','characters','select') as can_read_characters"),
    [{ can_read_characters: false }],
    'Los jugadores no reciben permiso para leer el JSONB completo de fichas',
  );
  await assert.rejects(as(firstPlayer, 'select characters from public.campaigns where id=$1', ['shared-campaign']), { code: '42501' });

  const [firstSnapshot] = await as(firstPlayer, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  assert.deepEqual(firstSnapshot.characters.map((character) => character.id), ['hero-1', 'hero-2']);
  assert.equal((await as(secondPlayer, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']))[0].characters.length, 0);
  assert.equal((await as(outsider, 'select * from public.list_campaign_character_assignments($1)', ['shared-campaign'])).length, 0);
  assert.deepEqual(
    (await as(firstPlayer, 'select * from public.list_campaign_character_assignments($1)', ['shared-campaign']))
      .map((row) => row.character_id).sort(),
    ['hero-1', 'hero-2'],
  );

  const [updatedByFirst] = await as(firstPlayer,
    'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify([{ id: 'hero-1', name: 'Hero editado' }, { id: 'hero-2' }]), '{}', firstSnapshot.updated_at]);
  assert.equal(updatedByFirst.characters.length, 2);
  const [visibleToOwnerAfterPlayerSave] = await as(owner, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  assert.deepEqual(visibleToOwnerAfterPlayerSave.characters.map((character) => character.id), ['hero-1', 'hero-2', 'hero-3']);
  assert.equal(visibleToOwnerAfterPlayerSave.characters[0].name, 'Hero editado', 'El guardado conserva las fichas ajenas');

  await assert.rejects(as(firstPlayer,
    'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify([{ id: 'hero-1' }, { id: 'hero-2' }, { id: 'hero-3' }]), '{}', updatedByFirst.updated_at]),
  /campaign_character_permission_denied/);
  await assert.rejects(as(firstPlayer,
    'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify([{ id: 'hero-1' }, { id: 'hero-2' }]), '{}', firstSnapshot.updated_at]),
  { code: '40001' }, 'Una versión desactualizada obliga a comparar y reintentar');

  await as(firstPlayer,
    'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify([{ id: 'hero-1' }, { id: 'hero-2' }]), JSON.stringify({
      combatSession: { claims: { 'hero-1': firstPlayer, 'hero-2': firstPlayer } },
    }), updatedByFirst.updated_at]);
  const [claimableSnapshot] = await as(firstPlayer, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  await assert.rejects(as(firstPlayer,
    'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify(claimableSnapshot.characters), JSON.stringify({
      combatSession: { claims: { 'hero-3': firstPlayer } },
    }), claimableSnapshot.updated_at]), /combat_permission_denied/);

  await assert.rejects(as(secondPlayer, 'select * from public.assign_campaign_character($1,$2,$3)',
    ['shared-campaign', 'hero-1', secondPlayer]), /assignment_owner_required/);
  await assert.rejects(as(firstPlayer, 'select * from public.assign_campaign_character($1,$2,$3)',
    ['shared-campaign', 'hero-1', secondPlayer]), /assignment_owner_required/);
  await assert.rejects(as(owner, 'select * from public.assign_campaign_character($1,$2,$3)',
    ['shared-campaign', 'missing-hero', firstPlayer]), /campaign_character_not_found/);
  await assert.rejects(as(outsider, 'select * from public.assign_campaign_character($1,$2,$3)',
    ['shared-campaign', 'hero-1', outsider]), /campaign_membership_required/);

  const [beforeReassign] = await as(owner, 'select updated_at from public.campaigns where id=$1', ['shared-campaign']);
  await as(owner, 'select * from public.assign_campaign_character($1,$2,$3)', ['shared-campaign', 'hero-1', secondPlayer]);
  const [secondSnapshot] = await as(secondPlayer, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  assert.deepEqual(secondSnapshot.characters.map((character) => character.id), ['hero-1']);
  const [firstAfterReassign] = await as(firstPlayer, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  assert.deepEqual(firstAfterReassign.characters.map((character) => character.id), ['hero-2']);
  assert.notEqual(secondSnapshot.updated_at, beforeReassign.updated_at, 'La reasignación cambia la versión compartida');

  const inviteCode = 'b'.repeat(32);
  await db.query('insert into public.campaign_invites (campaign_id, invite_hash) values ($1, encode(extensions.digest($2, $3), $4))',
    ['shared-campaign', inviteCode, 'sha256', 'hex']);
  const joined = await as(outsider, 'select campaign_role, campaign_characters from public.join_campaign_by_invite($1)', [inviteCode]);
  assert.equal(joined[0].campaign_role, 'member');
  assert.deepEqual(joined[0].campaign_characters, [], 'La invitación no expone personajes ajenos antes de asignarlos');
  await assert.rejects(as(outsider, 'select use_count from public.campaign_invites where campaign_id=$1', ['shared-campaign']),
    { code: '42501' }, 'El jugador no puede leer directamente la tabla de invitaciones');

  const [ownerBeforeDelete] = await as(owner, 'select * from public.get_campaign_snapshot($1)', ['shared-campaign']);
  await as(owner, 'select * from public.sync_campaign_snapshot($1,$2::jsonb,$3::jsonb,$4::timestamptz)',
    ['shared-campaign', JSON.stringify([{ id: 'hero-2' }, { id: 'hero-3' }]), '{}', ownerBeforeDelete.updated_at]);
  assert.deepEqual(
    (await as(owner, 'select * from public.list_campaign_character_assignments($1)', ['shared-campaign']))
      .map((assignment) => assignment.character_id),
    ['hero-2'],
    'Eliminar una ficha limpia solo su asignación huérfana',
  );
  console.log('OK asignaciones: lectura privada, guardado parcial, concurrencia, invitación, combate, reasignación y limpieza.');
} finally {
  await db.close();
}
