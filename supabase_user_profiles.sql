-- Ejecutar después de supabase_schema.sql, supabase_improvements.sql,
-- supabase_combat.sql y supabase_accounts.sql.
-- Separa el nombre visible de los datos privados de Supabase Auth.

begin;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Aventurero',
  display_name_customized boolean not null default false,
  avatar_url text,
  avatar_key text,
  avatar_customized boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_profiles_display_name_length check (
    length(btrim(display_name)) between 1 and 32
  ),
  constraint user_profiles_display_name_control_chars check (
    display_name !~ '[[:cntrl:]]'
  ),
  constraint user_profiles_avatar_https check (
    avatar_url is null or avatar_url like 'https://%'
  ),
  constraint user_profiles_avatar_key check (
    avatar_key is null or avatar_key in ('swords', 'shield', 'auto_awesome', 'explore', 'psychology', 'visibility')
  )
);

alter table public.user_profiles
  add column if not exists display_name_customized boolean not null default false;

alter table public.user_profiles
  add column if not exists avatar_key text;

alter table public.user_profiles
  add column if not exists avatar_customized boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'user_profiles_avatar_key'
      and conrelid = 'public.user_profiles'::regclass
  ) then
    alter table public.user_profiles
      add constraint user_profiles_avatar_key check (
        avatar_key is null or avatar_key in ('swords', 'shield', 'auto_awesome', 'explore', 'psychology', 'visibility')
      );
  end if;
end;
$$;

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_campaign_id text,
  last_character_ids jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint user_preferences_character_ids_object check (
    jsonb_typeof(last_character_ids) = 'object'
  )
);

alter table public.user_profiles enable row level security;
alter table public.user_preferences enable row level security;

-- La función definer lee membresías compartidas sin ampliar la política
-- de lectura de campaign_members. Solo devuelve si existe una campaña común.
create or replace function public.can_view_user_profile(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select target_user_id = (select auth.uid())
    or exists (
      select 1
      from public.campaign_members viewer
      join public.campaign_members profile_member
        on profile_member.campaign_id = viewer.campaign_id
      where viewer.user_id = (select auth.uid())
        and profile_member.user_id = target_user_id
    );
$$;

revoke all on function public.can_view_user_profile(uuid) from public, anon, authenticated;
grant execute on function public.can_view_user_profile(uuid) to authenticated;

create or replace function public.list_campaign_participants(target_campaign_id text)
returns table(user_id uuid, role text, display_name text, avatar_url text, avatar_key text)
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select member.user_id, member.role, profile.display_name, profile.avatar_url, profile.avatar_key
  from public.campaign_members member
  left join public.user_profiles profile on profile.id = member.user_id
  where member.campaign_id = target_campaign_id
    and public.is_campaign_owner(target_campaign_id)
  order by member.created_at, member.user_id;
$$;

revoke all on function public.list_campaign_participants(text) from public, anon, authenticated;
grant execute on function public.list_campaign_participants(text) to authenticated;

drop policy if exists "users can read visible campaign profiles" on public.user_profiles;
create policy "users can read visible campaign profiles"
  on public.user_profiles for select to authenticated
  using (public.can_view_user_profile(id));

drop policy if exists "users can create their own profile" on public.user_profiles;
create policy "users can create their own profile"
  on public.user_profiles for insert to authenticated
  with check (id = (select auth.uid()));

drop policy if exists "users can update their own profile" on public.user_profiles;
create policy "users can update their own profile"
  on public.user_profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "users can read their own preferences" on public.user_preferences;
create policy "users can read their own preferences"
  on public.user_preferences for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "users can create their own preferences" on public.user_preferences;
create policy "users can create their own preferences"
  on public.user_preferences for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "users can update their own preferences" on public.user_preferences;
create policy "users can update their own preferences"
  on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on public.user_profiles from public, anon, authenticated;
grant select, insert, update on public.user_profiles to authenticated;
revoke all on public.user_preferences from public, anon, authenticated;
grant select, insert, update on public.user_preferences to authenticated;

create or replace function public.create_user_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  profile_name text;
  profile_avatar text;
begin
  profile_name := coalesce(
    nullif(regexp_replace(btrim(new.raw_user_meta_data ->> 'full_name'), '[[:space:]]+', ' ', 'g'), ''),
    nullif(regexp_replace(btrim(new.raw_user_meta_data ->> 'name'), '[[:space:]]+', ' ', 'g'), ''),
    nullif(regexp_replace(btrim(new.raw_user_meta_data ->> 'preferred_username'), '[[:space:]]+', ' ', 'g'), ''),
    'Aventurero'
  );
  if length(profile_name) > 32 or profile_name ~ '[[:cntrl:]]' then
    profile_name := 'Aventurero';
  end if;

  profile_avatar := coalesce(
    nullif(new.raw_user_meta_data ->> 'avatar_url', ''),
    nullif(new.raw_user_meta_data ->> 'picture', '')
  );
  if profile_avatar is not null and profile_avatar not like 'https://%' then
    profile_avatar := null;
  end if;

  insert into public.user_profiles (id, display_name, avatar_url)
  values (new.id, profile_name, profile_avatar)
  on conflict (id) do nothing;

  insert into public.user_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

revoke all on function public.create_user_profile_for_auth_user() from public, anon, authenticated;
drop trigger if exists create_user_profile_after_auth_user on auth.users;
create trigger create_user_profile_after_auth_user
  after insert on auth.users
  for each row execute function public.create_user_profile_for_auth_user();

-- Completa cuentas existentes con valores neutros. No sustituye un perfil existente.
insert into public.user_profiles (id, display_name, avatar_url)
select
  users.id,
  case
    when length(candidate.name) between 1 and 32 and candidate.name !~ '[[:cntrl:]]'
      then candidate.name
    else 'Aventurero'
  end,
  case when candidate.avatar like 'https://%' then candidate.avatar else null end
from auth.users users
cross join lateral (
  select
    coalesce(
      nullif(regexp_replace(btrim(users.raw_user_meta_data ->> 'full_name'), '[[:space:]]+', ' ', 'g'), ''),
      nullif(regexp_replace(btrim(users.raw_user_meta_data ->> 'name'), '[[:space:]]+', ' ', 'g'), ''),
      nullif(regexp_replace(btrim(users.raw_user_meta_data ->> 'preferred_username'), '[[:space:]]+', ' ', 'g'), ''),
      'Aventurero'
    ) as name,
    coalesce(
      nullif(users.raw_user_meta_data ->> 'avatar_url', ''),
      nullif(users.raw_user_meta_data ->> 'picture', '')
    ) as avatar
) candidate
on conflict (id) do nothing;

insert into public.user_preferences (user_id)
select users.id from auth.users users
on conflict (user_id) do nothing;

commit;

-- Reversión opcional. Ejecutar solo si la app todavía no usa estos datos.
-- drop trigger if exists create_user_profile_after_auth_user on auth.users;
-- drop function if exists public.create_user_profile_for_auth_user();
-- drop function if exists public.list_campaign_participants(text);
-- drop function if exists public.can_view_user_profile(uuid);
-- drop table if exists public.user_preferences;
-- drop table if exists public.user_profiles;
