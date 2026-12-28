-- Run after supabase_schema.sql in the Supabase SQL Editor.
-- Adds owner-only campaign snapshots, member activity, and 30-day renewable invites.

begin;

alter table public.campaign_invites
  add column if not exists expires_at timestamptz,
  add column if not exists use_count integer not null default 0,
  add column if not exists max_uses integer;

update public.campaign_invites
set expires_at = now() + interval '30 days'
where expires_at is null;

alter table public.campaign_invites
  alter column expires_at set default (now() + interval '30 days'),
  alter column expires_at set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'campaign_invites_use_count_check'
      and conrelid = 'public.campaign_invites'::regclass
  ) then
    alter table public.campaign_invites
      add constraint campaign_invites_use_count_check check (use_count >= 0);
  end if;
  if not exists (
    select 1
    from pg_constraint
    where conname = 'campaign_invites_max_uses_check'
      and conrelid = 'public.campaign_invites'::regclass
  ) then
    alter table public.campaign_invites
      add constraint campaign_invites_max_uses_check
      check (max_uses is null or max_uses > 0);
  end if;
end;
$$;

create table if not exists public.campaign_snapshots (
  id bigint generated always as identity primary key,
  campaign_id text not null references public.campaigns(id) on delete cascade,
  captured_at timestamptz not null default now(),
  characters jsonb not null default '[]'::jsonb,
  state jsonb not null default '{}'::jsonb,
  private_state jsonb not null default '{}'::jsonb
);

create index if not exists campaign_snapshots_campaign_time_idx
  on public.campaign_snapshots (campaign_id, captured_at desc, id desc);

alter table public.campaign_snapshots enable row level security;
drop policy if exists "campaign owners can read snapshots" on public.campaign_snapshots;
create policy "campaign owners can read snapshots"
  on public.campaign_snapshots for select to authenticated
  using (public.is_campaign_owner(campaign_id));

revoke all on public.campaign_snapshots from public, anon, authenticated;
grant select on public.campaign_snapshots to authenticated;

create or replace function public.capture_campaign_snapshot()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  target_campaign_id text;
  snapshot_characters jsonb;
  snapshot_state jsonb;
  snapshot_private_state jsonb;
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if tg_table_name = 'campaigns' then
    if new.characters is not distinct from old.characters
       and new.state is not distinct from old.state then
      return new;
    end if;
    target_campaign_id := old.id;
    snapshot_characters := old.characters;
    snapshot_state := old.state;
    select private_campaign.state
      into snapshot_private_state
    from public.campaign_private_state private_campaign
    where private_campaign.campaign_id = target_campaign_id;
  elsif tg_table_name = 'campaign_private_state' then
    if new.state is not distinct from old.state then
      return new;
    end if;
    target_campaign_id := old.campaign_id;
    snapshot_private_state := old.state;
    select campaign.characters, campaign.state
      into snapshot_characters, snapshot_state
    from public.campaigns campaign
    where campaign.id = target_campaign_id;
  else
    return new;
  end if;

  if target_campaign_id is null or snapshot_characters is null then
    return new;
  end if;

  if exists (
    select 1
    from public.campaign_snapshots snapshot
    where snapshot.campaign_id = target_campaign_id
      and snapshot.captured_at > now() - interval '1 hour'
  ) then
    return new;
  end if;

  insert into public.campaign_snapshots (
    campaign_id, characters, state, private_state
  )
  values (
    target_campaign_id,
    coalesce(snapshot_characters, '[]'::jsonb),
    coalesce(snapshot_state, '{}'::jsonb),
    coalesce(snapshot_private_state, '{}'::jsonb)
  );

  delete from public.campaign_snapshots snapshot
  where snapshot.campaign_id = target_campaign_id
    and snapshot.id in (
      select old_snapshot.id
      from public.campaign_snapshots old_snapshot
      where old_snapshot.campaign_id = target_campaign_id
      order by old_snapshot.captured_at desc, old_snapshot.id desc
      offset 168
    );

  return new;
end;
$$;

drop trigger if exists capture_campaign_snapshot on public.campaigns;
create trigger capture_campaign_snapshot
before update of characters, state on public.campaigns
for each row execute function public.capture_campaign_snapshot();

drop trigger if exists capture_private_campaign_snapshot on public.campaign_private_state;
create trigger capture_private_campaign_snapshot
before update of state on public.campaign_private_state
for each row execute function public.capture_campaign_snapshot();

create table if not exists public.campaign_activity (
  id bigint generated always as identity primary key,
  campaign_id text not null references public.campaigns(id) on delete cascade,
  event_type text not null check (event_type in ('member_joined', 'member_left')),
  created_at timestamptz not null default now()
);

create index if not exists campaign_activity_campaign_time_idx
  on public.campaign_activity (campaign_id, created_at desc, id desc);
create index if not exists campaign_members_user_id_idx
  on public.campaign_members (user_id);

alter table public.campaign_activity enable row level security;
drop policy if exists "campaign members can read activity" on public.campaign_activity;
create policy "campaign members can read activity"
  on public.campaign_activity for select to authenticated
  using (public.is_campaign_member(campaign_id));

revoke all on public.campaign_activity from public, anon, authenticated;
grant select on public.campaign_activity to authenticated;

create or replace function public.log_campaign_member_activity()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'member' then
      return new;
    end if;
    insert into public.campaign_activity (campaign_id, event_type)
    values (new.campaign_id, 'member_joined');
    delete from public.campaign_activity activity
    where activity.campaign_id = new.campaign_id
      and activity.id in (
        select old_activity.id
        from public.campaign_activity old_activity
        where old_activity.campaign_id = new.campaign_id
        order by old_activity.created_at desc, old_activity.id desc
        offset 1000
      );
    return new;
  end if;

  if not exists (
    select 1
    from public.campaigns campaign
    where campaign.id = old.campaign_id
  ) then
    return old;
  end if;

  insert into public.campaign_activity (campaign_id, event_type)
  values (old.campaign_id, 'member_left');
  delete from public.campaign_activity activity
  where activity.campaign_id = old.campaign_id
    and activity.id in (
      select old_activity.id
      from public.campaign_activity old_activity
      where old_activity.campaign_id = old.campaign_id
      order by old_activity.created_at desc, old_activity.id desc
      offset 1000
    );
  return old;
end;
$$;

drop trigger if exists log_campaign_member_activity on public.campaign_members;
create trigger log_campaign_member_activity
after insert or delete on public.campaign_members
for each row execute function public.log_campaign_member_activity();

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

  insert into public.campaign_invites (
    campaign_id, invite_hash, expires_at, use_count, max_uses
  )
  values (
    p_campaign_id,
    encode(digest(lower(p_invite_code), 'sha256'), 'hex'),
    now() + interval '30 days',
    0,
    null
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
  invitation_expires_at timestamptz;
  invitation_use_count integer;
  invitation_max_uses integer;
  inserted_membership_count integer;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  if p_invite_code is null or lower(p_invite_code) !~ '^[a-f0-9]{32}$' then
    raise exception 'invalid_invitation_code';
  end if;

  select invite.campaign_id, invite.expires_at, invite.use_count, invite.max_uses
    into matched_campaign_id, invitation_expires_at, invitation_use_count, invitation_max_uses
  from public.campaign_invites invite
  where invite.invite_hash = encode(
    digest(lower(p_invite_code), 'sha256'),
    'hex'
  )
  for update;

  if matched_campaign_id is null then
    raise exception 'invalid_invitation_code';
  end if;

  if exists (
    select 1
    from public.campaign_members member
    where member.campaign_id = matched_campaign_id
      and member.user_id = auth.uid()
  ) then
    return query
    select campaign.id, campaign.name,
      case when member.role = 'owner' then campaign.characters else '[]'::jsonb end,
      campaign.state, member.role
    from public.campaigns campaign
    join public.campaign_members member
      on member.campaign_id = campaign.id
     and member.user_id = auth.uid()
    where campaign.id = matched_campaign_id;
    return;
  end if;

  if invitation_expires_at <= now() then
    raise exception 'invite_expired';
  end if;
  if invitation_max_uses is not null and invitation_use_count >= invitation_max_uses then
    raise exception 'invite_limit_reached';
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (matched_campaign_id, auth.uid(), 'member')
  on conflict on constraint campaign_members_pkey do nothing;
  get diagnostics inserted_membership_count = row_count;

  if inserted_membership_count > 0 then
    update public.campaign_invites
    set use_count = use_count + 1
    where campaign_id = matched_campaign_id;
  end if;

  return query
  select campaign.id, campaign.name,
    case when member.role = 'owner' then campaign.characters else '[]'::jsonb end,
    campaign.state, member.role
  from public.campaigns campaign
  join public.campaign_members member
    on member.campaign_id = campaign.id
   and member.user_id = auth.uid()
  where campaign.id = matched_campaign_id;
end;
$$;

create or replace function public.renew_campaign_invite(
  p_campaign_id text,
  p_invite_code text
)
returns timestamptz
language plpgsql
security definer
set search_path = pg_catalog, public, auth, extensions, pg_temp
as $$
declare
  renewed_expiration timestamptz;
begin
  if auth.uid() is null or not public.is_campaign_owner(p_campaign_id) then
    raise exception 'campaign_owner_required';
  end if;
  if p_invite_code is null or lower(p_invite_code) !~ '^[a-f0-9]{32}$' then
    raise exception 'invalid_invitation_code';
  end if;

  update public.campaign_invites
  set invite_hash = encode(digest(lower(p_invite_code), 'sha256'), 'hex'),
      expires_at = now() + interval '30 days',
      use_count = 0,
      max_uses = null
  where campaign_id = p_campaign_id
  returning expires_at into renewed_expiration;

  if renewed_expiration is null then
    raise exception 'campaign_invite_not_found';
  end if;
  return renewed_expiration;
end;
$$;

create or replace function public.restore_campaign_snapshot(p_snapshot_id bigint)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  target_campaign_id text;
  snapshot_characters jsonb;
  snapshot_state jsonb;
  snapshot_private_state jsonb;
begin
  select snapshot.campaign_id
    into target_campaign_id
  from public.campaign_snapshots snapshot
  where snapshot.id = p_snapshot_id;

  if target_campaign_id is null or not public.is_campaign_owner(target_campaign_id) then
    raise exception 'campaign_owner_required';
  end if;

  select snapshot.characters, snapshot.state, snapshot.private_state
    into snapshot_characters, snapshot_state, snapshot_private_state
  from public.campaign_snapshots snapshot
  where snapshot.id = p_snapshot_id
    and snapshot.campaign_id = target_campaign_id;

  if snapshot_characters is null then
    raise exception 'campaign_snapshot_not_found';
  end if;

  insert into public.campaign_snapshots (
    campaign_id, characters, state, private_state
  )
  select
    campaign.id,
    campaign.characters,
    campaign.state,
    coalesce(private_campaign.state, '{}'::jsonb)
  from public.campaigns campaign
  left join public.campaign_private_state private_campaign
    on private_campaign.campaign_id = campaign.id
  where campaign.id = target_campaign_id;

  delete from public.campaign_snapshots snapshot
  where snapshot.campaign_id = target_campaign_id
    and snapshot.id in (
      select old_snapshot.id
      from public.campaign_snapshots old_snapshot
      where old_snapshot.campaign_id = target_campaign_id
      order by old_snapshot.captured_at desc, old_snapshot.id desc
      offset 168
    );

  update public.campaigns
  set characters = snapshot_characters,
      state = snapshot_state,
      updated_at = now()
  where id = target_campaign_id;

  insert into public.campaign_private_state (campaign_id, state, updated_at)
  values (target_campaign_id, snapshot_private_state, now())
  on conflict (campaign_id) do update
    set state = excluded.state,
        updated_at = excluded.updated_at;
end;
$$;

revoke all on function public.capture_campaign_snapshot() from public, anon;
revoke all on function public.log_campaign_member_activity() from public, anon;
revoke all on function public.create_campaign_with_invite(text, text, jsonb, jsonb, jsonb, text) from public, anon;
revoke all on function public.join_campaign_by_invite(text) from public, anon;
revoke all on function public.renew_campaign_invite(text, text) from public, anon;
revoke all on function public.restore_campaign_snapshot(bigint) from public, anon;

grant execute on function public.create_campaign_with_invite(text, text, jsonb, jsonb, jsonb, text) to authenticated;
grant execute on function public.join_campaign_by_invite(text) to authenticated;
grant execute on function public.renew_campaign_invite(text, text) to authenticated;
grant execute on function public.restore_campaign_snapshot(bigint) to authenticated;

commit;
