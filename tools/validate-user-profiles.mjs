// Ejecutar con Node 22+. Solo utiliza un PostgreSQL efímero de PGlite.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const owner = crypto.randomUUID();
const member = crypto.randomUUID();
const companion = crypto.randomUUID();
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
    create schema auth;
    create table auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb not null default '{}'::jsonb
    );
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid
    $$;
    create table public.campaign_members (
      campaign_id text not null,
      user_id uuid not null references auth.users(id),
      role text not null,
      created_at timestamptz not null default now(),
      primary key (campaign_id, user_id)
    );
    create function public.is_campaign_owner(p_campaign_id text) returns boolean
      language sql stable security definer set search_path = pg_catalog, public, auth, pg_temp as $$
        select exists (
          select 1 from public.campaign_members
          where campaign_id = p_campaign_id and user_id = auth.uid() and role = 'owner'
        )
      $$;
    grant usage on schema auth, public to authenticated, anon;
    grant select on public.campaign_members to authenticated;
    alter table public.campaign_members enable row level security;
    create policy own_memberships_only on public.campaign_members
      for select to authenticated using (user_id = (select auth.uid()));
  `);
  await db.query('insert into auth.users (id) values ($1),($2),($3),($4)', [owner, member, companion, outsider]);
  await db.query('insert into public.campaign_members (campaign_id,user_id,role) values ($1,$2,$3),($1,$4,$5),($1,$6,$5)',
    ['shared-campaign', owner, 'owner', member, 'member', companion]);
  const migration = await readFile(new URL('../supabase_user_profiles.sql', import.meta.url), 'utf8');
  await db.exec(migration);

  const [ownProfile] = await as(member,
    'select id, display_name, avatar_url, avatar_key, avatar_customized from public.user_profiles where id=$1', [member]);
  assert.deepEqual(ownProfile, { id: member, display_name: 'Aventurero', avatar_url: null, avatar_key: null, avatar_customized: false });
  assert.equal((await as(member, 'select id from public.user_profiles where id=$1', [companion])).length, 1,
    'La persona del mismo grupo puede ver el nombre del compañero');
  const participants = await as(owner, 'select user_id, role, display_name, avatar_url, avatar_key from public.list_campaign_participants($1)', ['shared-campaign']);
  assert.deepEqual(participants.map((row) => row.user_id).sort(), [owner, member, companion].sort(),
    'Solo DM ve integrantes de esa campaña');
  assert.equal((await as(member, 'select user_id from public.list_campaign_participants($1)', ['shared-campaign'])).length, 0,
    'Un jugador no puede enumerar participantes mediante el RPC del DM');
  assert.equal((await as(outsider, 'select id from public.user_profiles where id=$1', [member])).length, 0,
    'Una persona ajena al grupo no ve el perfil');
  assert.equal((await as(outsider,
    'update public.user_profiles set display_name=$1 where id=$2 returning id', ['Intruso', member])).length, 0,
  'Una persona ajena no puede modificar el perfil');
  assert.equal((await as(member,
    'update public.user_profiles set display_name=$1 where id=$2 returning id', ['Ari', member])).length, 1);
  assert.equal((await as(member,
    "update public.user_profiles set avatar_key='shield', avatar_url=null, avatar_customized=true where id=$1 returning id", [member])).length, 1);
  await assert.rejects(as(member,
    "update public.user_profiles set avatar_key='unknown' where id=$1", [member]), { code: '23514' });
  assert.equal((await as(member, 'select user_id from public.user_preferences where user_id=$1', [member])).length, 1);
  assert.equal((await as(outsider, 'select user_id from public.user_preferences where user_id=$1', [member])).length, 0);
  assert.equal((await as(member,
    'update public.user_preferences set last_campaign_id=$1 where user_id=$2 returning user_id',
    ['shared-campaign', member])).length, 1);
  await assert.rejects(as(member,
    'insert into public.user_preferences (user_id) values ($1)', [companion]), { code: '42501' });
  await assert.rejects(as(member,
    'update public.user_profiles set display_name=$1 where id=$2', ['x'.repeat(33), member]), { code: '23514' });

  const googleUser = crypto.randomUUID();
  await db.query('insert into auth.users (id,email,raw_user_meta_data) values ($1,$2,$3::jsonb)',
    [googleUser, 'hidden@example.com', JSON.stringify({
      full_name: 'Bryn Vale', avatar_url: 'https://images.example/bryn.png',
    })]);
  const [createdProfile] = await as(googleUser,
    'select display_name, avatar_url, avatar_key, avatar_customized from public.user_profiles where id=$1', [googleUser]);
  assert.deepEqual(createdProfile, { display_name: 'Bryn Vale', avatar_url: 'https://images.example/bryn.png', avatar_key: null, avatar_customized: false });
  assert.equal((await as(googleUser,
    'select user_id from public.user_preferences where user_id=$1', [googleUser])).length, 1);

  await db.exec(migration);
  const [afterRerun] = await as(member,
    'select display_name from public.user_profiles where id=$1', [member]);
  assert.deepEqual(afterRerun, { display_name: 'Ari' }, 'Reaplicar la migración conserva una personalización');
  console.log('OK perfil inicial, lectura por membresía, aislamiento RLS, preferencias, trigger e idempotencia.');
} finally {
  await db.close();
}
