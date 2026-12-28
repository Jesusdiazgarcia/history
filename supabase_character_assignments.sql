-- Ejecutar después de supabase_schema.sql y sus migraciones de cuenta/perfil.
-- Una asignación vincula una ficha de una campaña con un miembro de esa campaña.

begin;

create table if not exists public.campaign_character_assignments (
  campaign_id text not null references public.campaigns(id) on delete cascade,
  character_id text not null check (length(btrim(character_id)) between 1 and 160),
  user_id uuid not null,
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (campaign_id, character_id),
  constraint campaign_character_assignment_member_fk
    foreign key (campaign_id, user_id)
    references public.campaign_members(campaign_id, user_id)
    on delete cascade
);

create index if not exists campaign_character_assignments_user_idx
  on public.campaign_character_assignments(campaign_id, user_id);

alter table public.campaign_character_assignments enable row level security;

drop policy if exists "members can read own character assignments" on public.campaign_character_assignments;
create policy "members can read own character assignments"
  on public.campaign_character_assignments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_campaign_owner(campaign_id));

revoke all on public.campaign_character_assignments from public, anon, authenticated;
grant select on public.campaign_character_assignments to authenticated;

-- Un participante puede incorporar solo una ficha propia a su campaña.
-- La asignación y el roster se guardan en la misma transacción para evitar fichas sin dueño.
create or replace function public.create_my_character(cid text, hero jsonb)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  campaign_row public.campaigns%rowtype;
  character_id text;
begin
  if current_user_id is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_campaign_member(cid) then
    raise exception 'campaign_membership_required';
  end if;
  if public.is_campaign_owner(cid) then
    raise exception 'campaign_member_required';
  end if;
  if jsonb_typeof(hero) is distinct from 'object'
     or jsonb_typeof(hero->'id') is distinct from 'string'
     or jsonb_typeof(hero->'name') is distinct from 'string' then
    raise exception 'invalid_character';
  end if;
  character_id := btrim(hero->>'id');
  if length(character_id) < 1 or length(character_id) > 160
     or length(btrim(hero->>'name')) < 1 then
    raise exception 'invalid_character';
  end if;

  select campaign.* into campaign_row
  from public.campaigns campaign
  where campaign.id = cid
  for update;
  if not found then
    raise exception 'campaign_not_found';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(campaign_row.characters) = 'array' then campaign_row.characters else '[]'::jsonb end
    ) as stored(value)
    where stored.value->>'id' = character_id
  ) then
    if exists (
      select 1
      from jsonb_array_elements(campaign_row.characters) as stored(value)
      join public.campaign_character_assignments assignment
        on assignment.campaign_id = cid
       and assignment.character_id = character_id
       and assignment.user_id = current_user_id
      where stored.value->>'id' = character_id
        and stored.value = hero
    ) then
      return;
    end if;
    raise exception 'character_already_exists' using errcode = '42501';
  end if;

  insert into public.campaign_character_assignments (
    campaign_id, character_id, user_id, assigned_by
  ) values (
    cid, character_id, current_user_id, current_user_id
  );
  update public.campaigns campaign
  set characters = (case
        when jsonb_typeof(campaign.characters) = 'array' then campaign.characters
        else '[]'::jsonb
      end) || jsonb_build_array(hero),
      updated_at = greatest(clock_timestamp(), campaign.updated_at + interval '1 microsecond')
  where campaign.id = cid;
end;
$$;

revoke all on function public.create_my_character(text, jsonb) from public, anon, authenticated;
grant execute on function public.create_my_character(text, jsonb) to authenticated;

create or replace function public.list_campaign_character_assignments(target_campaign_id text)
returns table(character_id text, user_id uuid)
language sql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select assignment.character_id, assignment.user_id
  from public.campaign_character_assignments assignment
  where assignment.campaign_id = target_campaign_id
    and (assignment.user_id = (select auth.uid()) or public.is_campaign_owner(target_campaign_id))
  order by assignment.character_id;
$$;

create or replace function public.assign_campaign_character(
  target_campaign_id text,
  target_character_id text,
  target_user_id uuid
)
returns table(character_id text, user_id uuid)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_campaign_member(target_campaign_id) then
    raise exception 'campaign_membership_required';
  end if;
  perform campaign.id
  from public.campaigns campaign
  where campaign.id = target_campaign_id
  for update;
  if not found then
    raise exception 'campaign_not_found';
  end if;
  if target_character_id is null or length(btrim(target_character_id)) = 0 then
    raise exception 'character_id_required';
  end if;
  if target_user_id is null or not exists (
    select 1
    from public.campaign_members member
    where member.campaign_id = target_campaign_id
      and member.user_id = target_user_id
  ) then
    raise exception 'assignment_member_required';
  end if;
  if not public.is_campaign_owner(target_campaign_id) then
    raise exception 'assignment_owner_required';
  end if;
  if not exists (
    select 1
    from public.campaigns campaign
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(campaign.characters) = 'array' then campaign.characters else '[]'::jsonb end
    ) character
    where campaign.id = target_campaign_id
      and character ->> 'id' = target_character_id
  ) then
    raise exception 'campaign_character_not_found';
  end if;

  return query
  insert into public.campaign_character_assignments as assignment (
    campaign_id, character_id, user_id, assigned_by
  ) values (
    target_campaign_id, btrim(target_character_id), target_user_id, current_user_id
  )
  on conflict (campaign_id, character_id) do update
    set user_id = excluded.user_id,
        assigned_by = current_user_id,
        updated_at = now()
    where assignment.user_id = current_user_id
       or public.is_campaign_owner(target_campaign_id)
  returning assignment.character_id, assignment.user_id;

  if not found then
    raise exception 'character_already_assigned';
  end if;
  update public.campaigns campaign
  set updated_at = greatest(clock_timestamp(), campaign.updated_at + interval '1 microsecond')
  where campaign.id = target_campaign_id;
end;
$$;

create or replace function public.release_campaign_character_assignment(
  target_campaign_id text,
  target_character_id text
)
returns boolean
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  removed_count integer;
begin
  if auth.uid() is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_campaign_member(target_campaign_id) then
    raise exception 'campaign_membership_required';
  end if;
  perform campaign.id
  from public.campaigns campaign
  where campaign.id = target_campaign_id
  for update;
  if not found then
    raise exception 'campaign_not_found';
  end if;

  delete from public.campaign_character_assignments assignment
  where assignment.campaign_id = target_campaign_id
    and assignment.character_id = target_character_id
    and public.is_campaign_owner(target_campaign_id);
  get diagnostics removed_count = row_count;
  if removed_count > 0 then
    update public.campaigns campaign
    set updated_at = greatest(clock_timestamp(), campaign.updated_at + interval '1 microsecond')
    where campaign.id = target_campaign_id;
  end if;
  return removed_count > 0;
end;
$$;

-- Solo se comparten los diarios de las fichas controladas por la cuenta.
create or replace function public.visible_character_state(cid text, source jsonb)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select case when public.is_campaign_owner(cid) then source
    else (source - array['personalJournals','dmTopics','dmTools','pdfLibrary','privateState']) ||
      case when jsonb_typeof(source->'personalJournals')='object' then
        jsonb_build_object('personalJournals', coalesce((
          select jsonb_object_agg(j.key,j.value) from jsonb_each(source->'personalJournals') j
          join public.campaign_character_assignments a on a.campaign_id=cid
            and a.user_id=auth.uid() and a.character_id=j.key
        ),'{}'::jsonb))
      else '{}'::jsonb end
    end;
$$;
revoke all on function public.visible_character_state(text,jsonb) from public,anon,authenticated;

create or replace function public.get_campaign_camp(cid text)
returns jsonb language sql stable security definer set search_path=pg_catalog,public as $$
  select state->'camp' from public.campaigns where id=cid and public.is_campaign_member(cid);
$$;
revoke all on function public.get_campaign_camp(text) from public,anon,authenticated;
grant execute on function public.get_campaign_camp(text) to authenticated;

-- Los miembros no deben leer el JSONB completo de campaigns.characters.
-- El DM recibe el roster completo; cada jugador, únicamente sus fichas asignadas.
create or replace function public.get_campaign_snapshot(target_campaign_id text)
returns table(characters jsonb, state jsonb, updated_at timestamptz)
language plpgsql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
begin
  if current_user_id is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_campaign_member(target_campaign_id) then
    raise exception 'campaign_membership_required';
  end if;

  return query
  select
    case
      when public.is_campaign_owner(target_campaign_id) then campaign.characters
      else coalesce((
        select jsonb_agg(character.value order by character.ordinality)
        from jsonb_array_elements(
          case when jsonb_typeof(campaign.characters) = 'array' then campaign.characters else '[]'::jsonb end
        ) with ordinality as character(value, ordinality)
        join public.campaign_character_assignments assignment
          on assignment.campaign_id = campaign.id
         and assignment.character_id = character.value ->> 'id'
         and assignment.user_id = current_user_id
      ), '[]'::jsonb)
    end,
    public.visible_character_state(campaign.id, campaign.state),
    campaign.updated_at
  from public.campaigns campaign
  where campaign.id = target_campaign_id;
end;
$$;

-- Guarda la revisión completa del DM o combina el subconjunto asignado del jugador
-- con las fichas que permanecen privadas para otros participantes.
create or replace function public.sync_campaign_snapshot(
  target_campaign_id text,
  target_characters jsonb,
  target_state jsonb,
  expected_updated_at timestamptz
)
returns table(characters jsonb, state jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
#variable_conflict use_column
declare
  current_user_id uuid := auth.uid();
  campaign_row public.campaigns%rowtype;
  merged_characters jsonb;
  changed_at timestamptz;
  supplied_count integer;
  distinct_supplied_count integer;
  assigned_count integer;
begin
  if current_user_id is null then
    raise exception 'authentication_required';
  end if;
  if not public.is_campaign_member(target_campaign_id) then
    raise exception 'campaign_membership_required';
  end if;
  if jsonb_typeof(target_characters) is distinct from 'array'
     or jsonb_typeof(target_state) is distinct from 'object' then
    raise exception 'invalid_campaign_snapshot';
  end if;

  select campaign.* into campaign_row
  from public.campaigns campaign
  where campaign.id = target_campaign_id
  for update;
  if not found then
    raise exception 'campaign_not_found';
  end if;
  if campaign_row.updated_at is distinct from expected_updated_at then
    raise exception 'campaign_version_conflict' using errcode = '40001';
  end if;

  if public.is_campaign_owner(target_campaign_id) then
    merged_characters := target_characters;
  else
    if target_state ?| array['dmTopics','dmTools','pdfLibrary','privateState'] then
      raise exception 'private_state_forbidden' using errcode='42501';
    end if;
    if target_state ? 'personalJournals' or campaign_row.state ? 'personalJournals' then
      if jsonb_typeof(coalesce(target_state->'personalJournals','{}')) <> 'object'
          or exists (select from jsonb_object_keys(target_state->'personalJournals') k
            where not exists (select from public.campaign_character_assignments a
              where a.campaign_id=target_campaign_id and a.user_id=current_user_id and a.character_id=k)) then
        raise exception 'journal_permission_denied' using errcode='42501';
      end if;
      target_state := jsonb_set(target_state,'{personalJournals}',
        (case when jsonb_typeof(campaign_row.state->'personalJournals')='object'
          then campaign_row.state->'personalJournals' else '{}'::jsonb end) ||
        coalesce(target_state->'personalJournals','{}'));
    end if;
    select count(*)::integer, count(distinct proposed.value ->> 'id')::integer
      into supplied_count, distinct_supplied_count
    from jsonb_array_elements(target_characters) as proposed(value);
    select count(*)::integer into assigned_count
    from public.campaign_character_assignments assignment
    where assignment.campaign_id = target_campaign_id
      and assignment.user_id = current_user_id;

    if supplied_count <> distinct_supplied_count or supplied_count <> assigned_count
       or exists (
         select 1
         from jsonb_array_elements(target_characters) as proposed(value)
         where proposed.value ->> 'id' is null
            or not exists (
              select 1
              from public.campaign_character_assignments assignment
              where assignment.campaign_id = target_campaign_id
                and assignment.character_id = proposed.value ->> 'id'
                and assignment.user_id = current_user_id
            )
       ) then
      raise exception 'campaign_character_permission_denied' using errcode = '42501';
    end if;

    select coalesce(jsonb_agg(
      case
        when assignment.user_id = current_user_id then proposed.value
        else existing.value
      end
      order by existing.ordinality
    ), '[]'::jsonb)
    into merged_characters
    from jsonb_array_elements(
      case when jsonb_typeof(campaign_row.characters) = 'array' then campaign_row.characters else '[]'::jsonb end
    ) with ordinality as existing(value, ordinality)
    left join public.campaign_character_assignments assignment
      on assignment.campaign_id = target_campaign_id
     and assignment.character_id = existing.value ->> 'id'
     and assignment.user_id = current_user_id
    left join lateral (
      select candidate.value
      from jsonb_array_elements(target_characters) as candidate(value)
      where candidate.value ->> 'id' = existing.value ->> 'id'
      limit 1
    ) proposed on true;
  end if;

  changed_at := greatest(clock_timestamp(), campaign_row.updated_at + interval '1 microsecond');
  update public.campaigns campaign
  set characters = merged_characters,
      state = target_state,
      updated_at = changed_at
  where campaign.id = target_campaign_id;

  return query select * from public.get_campaign_snapshot(target_campaign_id);
end;
$$;

-- Limpia relaciones huérfanas cuando el DM elimina una ficha.
create or replace function public.cleanup_removed_campaign_character_assignments()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  delete from public.campaign_character_assignments assignment
  where assignment.campaign_id = new.id
    and not exists (
      select 1
      from jsonb_array_elements(
        case when jsonb_typeof(new.characters) = 'array' then new.characters else '[]'::jsonb end
      ) as character(value)
      where character.value ->> 'id' = assignment.character_id
    );
  return null;
end;
$$;

drop trigger if exists cleanup_removed_campaign_character_assignments on public.campaigns;
create trigger cleanup_removed_campaign_character_assignments
  after update of characters on public.campaigns
  for each row execute function public.cleanup_removed_campaign_character_assignments();

-- Mantiene el flujo de invitaciones vigente (caducidad y límite de usos),
-- pero no entrega el roster ajeno al jugador que acaba de entrar.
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
  where invite.invite_hash = encode(digest(lower(p_invite_code), 'sha256'), 'hex')
  for update;
  if matched_campaign_id is null then
    raise exception 'invalid_invitation_code';
  end if;

  if exists (
    select 1 from public.campaign_members member
    where member.campaign_id = matched_campaign_id and member.user_id = auth.uid()
  ) then
    return query
    select campaign.id, campaign.name,
      case when public.is_campaign_owner(matched_campaign_id) then campaign.characters
        else coalesce((
          select jsonb_agg(character.value order by character.ordinality)
          from jsonb_array_elements(
            case when jsonb_typeof(campaign.characters) = 'array' then campaign.characters else '[]'::jsonb end
          ) with ordinality as character(value, ordinality)
          join public.campaign_character_assignments assignment
            on assignment.campaign_id = campaign.id
           and assignment.character_id = character.value ->> 'id'
           and assignment.user_id = auth.uid()
        ), '[]'::jsonb)
      end,
      public.visible_character_state(campaign.id,campaign.state), member.role
    from public.campaigns campaign
    join public.campaign_members member
      on member.campaign_id = campaign.id and member.user_id = auth.uid()
    where campaign.id = matched_campaign_id;
    return;
  end if;

  if invitation_expires_at <= now() then raise exception 'invite_expired'; end if;
  if invitation_max_uses is not null and invitation_use_count >= invitation_max_uses then
    raise exception 'invite_limit_reached';
  end if;

  insert into public.campaign_members (campaign_id, user_id, role)
  values (matched_campaign_id, auth.uid(), 'member')
  on conflict on constraint campaign_members_pkey do nothing;
  get diagnostics inserted_membership_count = row_count;
  if inserted_membership_count > 0 then
    update public.campaign_invites set use_count = use_count + 1
    where campaign_id = matched_campaign_id;
  end if;

  return query
  select campaign.id, campaign.name, '[]'::jsonb, public.visible_character_state(campaign.id,campaign.state), member.role
  from public.campaigns campaign
  join public.campaign_members member
    on member.campaign_id = campaign.id and member.user_id = auth.uid()
  where campaign.id = matched_campaign_id;
end;
$$;

-- Conserva la validación existente de acciones de combate y añade la asignación persistente como requisito de control.
-- Un jugador solo puede mantener una reclamación de combate sobre fichas asignadas a su cuenta.
create or replace function public.guard_assigned_combat_claims()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  claimed_character_id text;
begin
  if current_user_id is null or public.is_campaign_owner(old.id) then
    return new;
  end if;

  if jsonb_typeof(new.state -> 'combatSession') is distinct from 'object'
     or jsonb_typeof(new.state #> '{combatSession,claims}') is distinct from 'object' then
    return new;
  end if;

  for claimed_character_id in
    select claim.key
    from jsonb_each(new.state #> '{combatSession,claims}') as claim
    where claim.value = to_jsonb(current_user_id::text)
  loop
    if not exists (
      select 1
      from public.campaign_character_assignments assignment
      where assignment.campaign_id = new.id
        and assignment.character_id = claimed_character_id
        and assignment.user_id = current_user_id
    ) then
      raise exception 'combat_permission_denied' using errcode = '42501';
    end if;
  end loop;

  return new;
end;
$$;

create or replace function public.guard_assigned_character_updates()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  previous_character jsonb;
  replacement_character jsonb;
  previous_character_id text;
begin
  if current_user_id is null or public.is_campaign_owner(old.id) then
    return new;
  end if;
  if old.characters is not distinct from new.characters then
    return new;
  end if;
  if jsonb_typeof(old.characters) is distinct from 'array'
     or jsonb_typeof(new.characters) is distinct from 'array' then
    raise exception 'combat_permission_denied' using errcode = '42501';
  end if;

  for previous_character in select value from jsonb_array_elements(old.characters)
  loop
    previous_character_id := previous_character ->> 'id';
    select character.value into replacement_character
    from jsonb_array_elements(new.characters) as character(value)
    where character.value ->> 'id' = previous_character_id
    limit 1;
    if replacement_character is distinct from previous_character and not exists (
      select 1
      from public.campaign_character_assignments assignment
      where assignment.campaign_id = old.id
        and assignment.character_id = previous_character_id
        and assignment.user_id = current_user_id
    ) then
      raise exception 'combat_permission_denied' using errcode = '42501';
    end if;
    replacement_character := null;
  end loop;

  return new;
end;
$$;

revoke all on function public.guard_assigned_combat_claims() from public, anon, authenticated;
revoke all on function public.guard_assigned_character_updates() from public, anon, authenticated;
drop trigger if exists guard_assigned_combat_claims on public.campaigns;
create trigger guard_assigned_combat_claims
  before update of state on public.campaigns
  for each row execute function public.guard_assigned_combat_claims();
drop trigger if exists guard_assigned_character_updates on public.campaigns;
create trigger guard_assigned_character_updates
  before update of characters on public.campaigns
  for each row execute function public.guard_assigned_character_updates();

revoke all on function public.list_campaign_character_assignments(text) from public, anon, authenticated;
revoke all on function public.assign_campaign_character(text, text, uuid) from public, anon, authenticated;
revoke all on function public.release_campaign_character_assignment(text, text) from public, anon, authenticated;
grant execute on function public.list_campaign_character_assignments(text) to authenticated;
grant execute on function public.assign_campaign_character(text, text, uuid) to authenticated;
grant execute on function public.release_campaign_character_assignment(text, text) to authenticated;
revoke all on function public.get_campaign_snapshot(text) from public, anon, authenticated;
revoke all on function public.sync_campaign_snapshot(text, jsonb, jsonb, timestamptz) from public, anon, authenticated;
revoke all on function public.cleanup_removed_campaign_character_assignments() from public, anon, authenticated;
revoke all on function public.join_campaign_by_invite(text) from public, anon;
grant execute on function public.get_campaign_snapshot(text) to authenticated;
grant execute on function public.sync_campaign_snapshot(text, jsonb, jsonb, timestamptz) to authenticated;
grant execute on function public.join_campaign_by_invite(text) to authenticated;

-- Retira la lectura del JSONB completo y conserva solo columnas no sensibles.
revoke all on public.campaigns from public, anon, authenticated;
revoke select (characters, state) on public.campaigns from public, anon, authenticated;
grant select (id, name, updated_at) on public.campaigns to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.campaign_character_assignments;
exception
  when duplicate_object then null;
end;
$$;

commit;

-- Reversión (solo si la aplicación aún no consume estas asignaciones):
-- drop function if exists public.release_campaign_character_assignment(text, text);
-- drop function if exists public.guard_assigned_character_updates();
-- drop function if exists public.guard_assigned_combat_claims();
-- drop function if exists public.assign_campaign_character(text, text, uuid);
-- drop function if exists public.list_campaign_character_assignments(text);
-- drop table if exists public.campaign_character_assignments;
