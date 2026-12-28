-- Run this script in the Supabase SQL Editor.
-- On an existing database that already uses supabase_improvements.sql, always re-run
-- supabase_improvements.sql right after this file to preserve invite expiration/limits.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.campaigns (
  id text primary key,
  name text not null default 'Campaña',
  characters jsonb not null default '[]'::jsonb,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.campaigns
  add column if not exists state jsonb not null default '{}'::jsonb;

create table if not exists public.campaign_members (
  campaign_id text not null references public.campaigns(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  created_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create table if not exists public.campaign_invites (
  campaign_id text primary key references public.campaigns(id) on delete cascade,
  invite_hash text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.campaign_private_state (
  campaign_id text primary key references public.campaigns(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Move legacy DM-only data out of the state visible to party members.
insert into public.campaign_private_state (campaign_id, state)
select
  id,
  jsonb_strip_nulls(jsonb_build_object(
    'dmTopics', state -> 'dmTopics',
    'dmTools', state -> 'dmTools'
  ))
from public.campaigns
where state ? 'dmTopics' or state ? 'dmTools'
on conflict (campaign_id) do update
set state = excluded.state || campaign_private_state.state,
    updated_at = now();

-- Move the imported PDF library metadata to the owner-only state.
insert into public.campaign_private_state (campaign_id, state)
select
  id,
  jsonb_build_object('pdfLibrary', state -> 'pdfLibrary')
from public.campaigns
where jsonb_typeof(state -> 'pdfLibrary') = 'array'
on conflict (campaign_id) do update
set state = case
      when jsonb_typeof(campaign_private_state.state -> 'pdfLibrary') = 'array'
        then campaign_private_state.state
      else campaign_private_state.state || excluded.state
    end,
    updated_at = now();

update public.campaigns
set state = case
  when state ? 'dmTopics' then
    (state - 'dmTopics' - 'dmTools' - 'pdfLibrary') || jsonb_build_object(
      'playerInfo',
      jsonb_strip_nulls(jsonb_build_object(
        'attendance', state -> 'dmTopics' -> 'attendance',
        'playerRecap', state -> 'dmTopics' -> 'playerRecap',
        'playerBoard', state -> 'dmTopics' -> 'playerBoard'
      )) || case
        when jsonb_typeof(state -> 'playerInfo') = 'object' then state -> 'playerInfo'
        else '{}'::jsonb
      end
    )
  else state - 'dmTopics' - 'dmTools' - 'pdfLibrary'
end
where state ? 'dmTopics' or state ? 'dmTools' or state ? 'pdfLibrary';

-- Move the same legacy metadata out of historical owner snapshots.
do $$
begin
  if to_regclass('public.campaign_snapshots') is not null then
    update public.campaign_snapshots
    set private_state = (
          jsonb_strip_nulls(jsonb_build_object(
            'dmTopics', case when state ? 'dmTopics' then state -> 'dmTopics' else null end,
            'dmTools', case when state ? 'dmTools' then state -> 'dmTools' else null end
          )) || case
            when jsonb_typeof(private_state) = 'object' then private_state
            else '{}'::jsonb
          end
        ) || case
          when jsonb_typeof(private_state -> 'pdfLibrary') = 'array' then '{}'::jsonb
          when jsonb_typeof(state -> 'pdfLibrary') = 'array'
            then jsonb_build_object('pdfLibrary', state -> 'pdfLibrary')
          else '{}'::jsonb
        end,
        state = (case
          when jsonb_typeof(state) = 'object' then state
          else '{}'::jsonb
        end) - 'dmTopics' - 'dmTools' - 'pdfLibrary'
    where state ? 'dmTopics' or state ? 'dmTools' or state ? 'pdfLibrary';
  end if;
end;
$$;

create or replace function public.strip_private_campaign_data()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  new.state := (case
    when jsonb_typeof(new.state) = 'object' then new.state
    else '{}'::jsonb
  end) - 'dmTopics' - 'dmTools' - 'pdfLibrary';
  return new;
end;
$$;

drop trigger if exists strip_private_campaign_data on public.campaigns;
create trigger strip_private_campaign_data
before insert or update of state on public.campaigns
for each row execute function public.strip_private_campaign_data();

create or replace function public.is_campaign_member(p_campaign_id text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.campaign_members member
    where member.campaign_id = p_campaign_id
      and member.user_id = auth.uid()
  );
$$;

create or replace function public.is_campaign_owner(p_campaign_id text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.campaign_members member
    where member.campaign_id = p_campaign_id
      and member.user_id = auth.uid()
      and member.role = 'owner'
  );
$$;

create or replace function public.create_campaign_with_invite(
  p_campaign_id text,
  p_campaign_name text,
  p_characters jsonb,
  p_state jsonb,
  p_private_state jsonb,
  p_invite_code text
)
returns table (
  campaign_id text,
  campaign_name text,
  campaign_characters jsonb,
  campaign_state jsonb,
  campaign_role text
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, pg_temp
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  if p_invite_code is null or lower(p_invite_code) !~ '^[a-f0-9]{32}$' then
    raise exception 'invalid_invitation_code';
  end if;
  if p_campaign_name is null or length(trim(p_campaign_name)) = 0 then
    raise exception 'campaign_name_required';
  end if;
  if p_characters is not null and jsonb_typeof(p_characters) <> 'array' then
    raise exception 'invalid_campaign_characters';
  end if;

  insert into public.campaigns (id, name, characters, state)
  values (
    p_campaign_id,
    left(trim(p_campaign_name), 100),
    coalesce(p_characters, '[]'::jsonb),
    (case
      when jsonb_typeof(p_state) = 'object' then p_state
      else '{}'::jsonb
    end) - 'dmTopics' - 'dmTools' - 'pdfLibrary'
  );

  insert into public.campaign_members (campaign_id, user_id, role)
  values (p_campaign_id, auth.uid(), 'owner');

  insert into public.campaign_invites (campaign_id, invite_hash)
  values (
    p_campaign_id,
    encode(digest(lower(p_invite_code), 'sha256'), 'hex')
  );

  insert into public.campaign_private_state (campaign_id, state)
  values (
    p_campaign_id,
    (case
      when jsonb_typeof(p_private_state) = 'object' then p_private_state
      else '{}'::jsonb
    end) || case
      when jsonb_typeof(p_state -> 'pdfLibrary') = 'array'
        and jsonb_typeof(p_private_state -> 'pdfLibrary') is distinct from 'array'
        then jsonb_build_object('pdfLibrary', p_state -> 'pdfLibrary')
      else '{}'::jsonb
    end
  );

  return query
  select campaign.id, campaign.name, campaign.characters, campaign.state, 'owner'::text
  from public.campaigns campaign
  where campaign.id = p_campaign_id;
end;
$$;

create or replace function public.join_campaign_by_invite(p_invite_code text)
returns table (
  campaign_id text,
  campaign_name text,
  campaign_characters jsonb,
  campaign_state jsonb,
  campaign_role text
)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, pg_temp
as $$
#variable_conflict use_column
declare
  matched_campaign_id text;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  if p_invite_code is null or lower(p_invite_code) !~ '^[a-f0-9]{32}$' then
    raise exception 'invalid_invitation_code';
  end if;

  select invite.campaign_id
    into matched_campaign_id
  from public.campaign_invites invite
  where invite.invite_hash = encode(digest(lower(p_invite_code), 'sha256'), 'hex');

  if matched_campaign_id is null then
    raise exception 'invalid_invitation_code';
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (matched_campaign_id, auth.uid(), 'member')
  on conflict on constraint campaign_members_pkey do nothing;

  return query
  select
    campaign.id,
    campaign.name,
    case
      when member.role = 'owner' then campaign.characters
      else '[]'::jsonb
    end,
    campaign.state,
    member.role
  from public.campaigns campaign
  join public.campaign_members member
    on member.campaign_id = campaign.id
   and member.user_id = auth.uid()
  where campaign.id = matched_campaign_id;
end;
$$;

alter table public.campaigns enable row level security;
alter table public.campaign_members enable row level security;
alter table public.campaign_invites enable row level security;
alter table public.campaign_private_state enable row level security;

do $$
declare
  old_policy record;
begin
  for old_policy in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'campaigns'
  loop
    execute format('drop policy if exists %I on public.campaigns', old_policy.policyname);
  end loop;
end;
$$;

drop policy if exists "campaign members can read campaigns" on public.campaigns;
create policy "campaign members can read campaigns"
  on public.campaigns for select to authenticated
  using (public.is_campaign_member(id));

drop policy if exists "campaign members can update campaigns" on public.campaigns;
create policy "campaign members can update campaigns"
  on public.campaigns for update to authenticated
  using (public.is_campaign_member(id))
  with check (public.is_campaign_member(id));

drop policy if exists "users can read their memberships" on public.campaign_members;
create policy "users can read their memberships"
  on public.campaign_members for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "campaign owners can read private state" on public.campaign_private_state;
create policy "campaign owners can read private state"
  on public.campaign_private_state for select to authenticated
  using (public.is_campaign_owner(campaign_id));

drop policy if exists "campaign owners can insert private state" on public.campaign_private_state;
create policy "campaign owners can insert private state"
  on public.campaign_private_state for insert to authenticated
  with check (public.is_campaign_owner(campaign_id));

drop policy if exists "campaign owners can update private state" on public.campaign_private_state;
create policy "campaign owners can update private state"
  on public.campaign_private_state for update to authenticated
  using (public.is_campaign_owner(campaign_id))
  with check (public.is_campaign_owner(campaign_id));

revoke all on public.campaigns from public, anon, authenticated;
grant select, update on public.campaigns to authenticated;

revoke all on public.campaign_members from public, anon, authenticated;
grant select on public.campaign_members to authenticated;

revoke all on public.campaign_invites from public, anon, authenticated;

revoke all on public.campaign_private_state from public, anon, authenticated;
grant select, insert, update on public.campaign_private_state to authenticated;

revoke all on function public.is_campaign_member(text) from public, anon;
revoke all on function public.is_campaign_owner(text) from public, anon;
revoke all on function public.create_campaign_with_invite(text, text, jsonb, jsonb, jsonb, text) from public, anon;
revoke all on function public.join_campaign_by_invite(text) from public, anon;
grant execute on function public.is_campaign_member(text) to authenticated;
grant execute on function public.is_campaign_owner(text) to authenticated;
grant execute on function public.create_campaign_with_invite(text, text, jsonb, jsonb, jsonb, text) to authenticated;
grant execute on function public.join_campaign_by_invite(text) to authenticated;

grant usage on schema public to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.campaigns;
exception
  when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.campaign_private_state;
exception
  when duplicate_object then null;
end;
$$;
