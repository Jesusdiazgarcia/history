-- Después de supabase_character_assignments.sql y supabase_combat.sql.
begin;
alter table public.user_preferences add column if not exists last_views jsonb not null default '{}';

create table if not exists public.character_requests (
  campaign_id text not null,
  character_id text not null,
  user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (campaign_id,character_id,user_id),
  foreign key (campaign_id,user_id) references public.campaign_members on delete cascade
);
create table if not exists public.user_activity (
  id uuid primary key default gen_random_uuid(),
  campaign_id text not null,
  user_id uuid not null,
  character_id text,
  kind text not null,
  created_at timestamptz not null default clock_timestamp(),
  read_at timestamptz,
  foreign key (campaign_id,user_id) references public.campaign_members on delete cascade
);
create index if not exists user_activity_feed on public.user_activity(user_id,campaign_id,created_at desc);
alter table public.user_activity enable row level security;
alter table public.character_requests enable row level security;
revoke all on public.user_activity, public.character_requests from public,anon,authenticated;
grant select on public.user_activity, public.character_requests to authenticated;
drop policy if exists own_activity on public.user_activity;
create policy own_activity on public.user_activity for select to authenticated using (user_id=auth.uid());
drop policy if exists own_requests on public.character_requests;
create policy own_requests on public.character_requests for select to authenticated
  using (user_id=auth.uid() or public.is_campaign_owner(campaign_id));

create or replace function public.read_user_activity(cid text, event_id uuid default null)
returns void language sql security definer set search_path=pg_catalog,public as $$
  update public.user_activity set read_at=now() where user_id=auth.uid()
    and campaign_id=cid and read_at is null and (event_id is null or id=event_id);
$$;

create or replace function public.available_characters(cid text)
returns table(character_id text, character_name text, class_line text)
language sql stable security definer set search_path=pg_catalog,public as $$
  select hero->>'id', left(hero->>'name',120), left(hero->>'classLine',120)
  from public.campaigns c cross join lateral jsonb_array_elements(c.characters) hero
  where c.id=cid and public.is_campaign_member(cid)
    and not exists(select from public.campaign_character_assignments a where a.campaign_id=cid and a.character_id=hero->>'id');
$$;

create or replace function public.request_character(cid text, hero_id text)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform 1 from public.campaigns where id=cid for update;
  if not exists(select from public.available_characters(cid) where character_id=hero_id) then
    raise exception 'unavailable_character' using errcode='42501';
  end if;
  insert into public.character_requests(campaign_id,character_id,user_id) values(cid,hero_id,auth.uid()) on conflict do nothing;
end $$;

create or replace function public.review_character_request(cid text, hero_id text, requester uuid, approved boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  perform 1 from public.campaigns where id=cid for update;
  if not public.is_campaign_owner(cid) or not exists(select from public.character_requests
    where campaign_id=cid and character_id=hero_id and user_id=requester) then
    raise exception 'request_not_available' using errcode='42501';
  end if;
  if approved then
    if not exists(select from public.available_characters(cid) where character_id=hero_id) then
      raise exception 'unavailable_character';
    end if;
    perform public.assign_campaign_character(cid,hero_id,requester);
  else
    delete from public.character_requests where campaign_id=cid and character_id=hero_id and user_id=requester;
    insert into public.user_activity(campaign_id,user_id,kind) values(cid,requester,'declined');
  end if;
end $$;

-- Desactivar el enlace vigente impide volver con la misma invitación.
create or replace function public.remove_campaign_participant(cid text, participant uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
begin
  if not public.is_campaign_owner(cid) then raise exception 'owner_required' using errcode='42501'; end if;
  update public.campaign_invites set expires_at=now() where campaign_id=cid;
  perform 1 from public.campaigns where id=cid for update;
  delete from public.campaign_character_assignments where campaign_id=cid and user_id=participant;
  delete from public.campaign_members where campaign_id=cid and user_id=participant and role='member';
  if not found then raise exception 'member_required'; end if;
  update public.campaigns set updated_at=greatest(clock_timestamp(),updated_at+interval '1 microsecond') where id=cid;
end $$;

create or replace function public.create_my_character(cid text, hero jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,public as $$
declare
  current_user_id uuid := auth.uid();
  campaign_row public.campaigns%rowtype;
  hid text;
begin
  if current_user_id is null then raise exception 'authentication_required'; end if;
  if not public.is_campaign_member(cid) then raise exception 'campaign_membership_required'; end if;
  if public.is_campaign_owner(cid) then raise exception 'campaign_member_required'; end if;
  if jsonb_typeof(hero) is distinct from 'object'
     or jsonb_typeof(hero->'id') is distinct from 'string'
     or jsonb_typeof(hero->'name') is distinct from 'string' then
    raise exception 'invalid_character';
  end if;
  hid := btrim(hero->>'id');
  if length(hid) < 1 or length(hid) > 160 or length(btrim(hero->>'name')) < 1 then
    raise exception 'invalid_character';
  end if;

  select campaign.* into campaign_row
  from public.campaigns campaign
  where campaign.id = cid
  for update;
  if not found then raise exception 'campaign_not_found'; end if;

  if exists (
    select 1
    from jsonb_array_elements(
      case when jsonb_typeof(campaign_row.characters) = 'array' then campaign_row.characters else '[]'::jsonb end
    ) as stored(value)
    where stored.value->>'id' = hid
  ) then
    if exists (
      select 1
      from jsonb_array_elements(campaign_row.characters) as stored(value)
      join public.campaign_character_assignments assignment
        on assignment.campaign_id = cid
       and assignment.character_id = hid
       and assignment.user_id = current_user_id
      where stored.value->>'id' = hid and stored.value = hero
    ) then return; end if;
    raise exception 'character_already_exists' using errcode = '42501';
  end if;

  insert into public.campaign_character_assignments(campaign_id,character_id,user_id,assigned_by)
    values(cid,hid,current_user_id,current_user_id);
  update public.campaigns campaign
  set characters=(case when jsonb_typeof(campaign.characters) = 'array' then campaign.characters else '[]'::jsonb end) || jsonb_build_array(hero),
    updated_at=greatest(clock_timestamp(),campaign.updated_at+interval '1 microsecond')
  where campaign.id=cid;
end $$;

create or replace function public.assignment_activity()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare cid text:=coalesce(new.campaign_id,old.campaign_id);
  hid text:=coalesce(new.character_id,old.character_id);
begin
  if tg_op='UPDATE' and old.user_id=new.user_id then return new; end if;
  if tg_op<>'INSERT' then
    delete from public.user_activity where campaign_id=cid and user_id=old.user_id and character_id=hid;
    insert into public.user_activity(campaign_id,user_id,kind)
      select cid,old.user_id,'released' where exists(select from public.campaign_members where campaign_id=cid and user_id=old.user_id);
  end if;
  if tg_op<>'DELETE' then
    insert into public.user_activity(campaign_id,user_id,kind,character_id)
      select cid,new.user_id,case when exists(select from public.character_requests where campaign_id=cid
        and character_id=hid and user_id=new.user_id) then 'approved' else 'assigned' end,hid;
    insert into public.user_activity(campaign_id,user_id,kind)
      select cid,user_id,'declined' from public.character_requests where campaign_id=cid
        and character_id=hid and user_id<>new.user_id;
    delete from public.character_requests where campaign_id=cid and character_id=hid;
  end if;
  -- No conservar el control de combate ni el buzón de un jugador anterior.
  if public.is_campaign_owner(cid) then
    update public.campaigns set state=state #- array['combatSession','claims',hid]
      #- array['combatSession','whispers',hid] #- array['sessionReadiness',hid] #- array['tableCalls',hid]
      where id=cid and (state#>array['combatSession','claims',hid] is not null
        or state#>array['combatSession','whispers',hid] is not null or state#>array['sessionReadiness',hid] is not null
        or state#>array['tableCalls',hid] is not null);
  end if;
  return null;
end $$;
drop trigger if exists assignment_activity on public.campaign_character_assignments;
create trigger assignment_activity after insert or update or delete on public.campaign_character_assignments
  for each row execute function public.assignment_activity();

-- Validar cambios de preparación, avisos, descanso y progreso de misiones por personaje.
create or replace function public.guard_member_state()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare owned text[]; path text[]; before_map jsonb; after_map jsonb; q record;
begin
  if auth.uid() is null or public.is_campaign_owner(old.id) or new.state=old.state then return new; end if;
  if (old.state#-'{playerInfo,playerQuests}')->'playerInfo' is distinct from (new.state#-'{playerInfo,playerQuests}')->'playerInfo'
     or old.state->'encounterResults' is distinct from new.state->'encounterResults'
     or old.state->'sharedCampaignCover' is distinct from new.state->'sharedCampaignCover' then
    raise exception 'dm_only' using errcode='42501';
  end if;
  select coalesce(array_agg(character_id),'{}') into owned from public.campaign_character_assignments
    where campaign_id=old.id and user_id=auth.uid();
  for path in select unnest_path from (values (array['sessionReadiness']), (array['tableCalls']), (array['camp','confirmations'])) t(unnest_path) loop
    before_map:=coalesce(old.state#>path,'{}'); after_map:=coalesce(new.state#>path,'{}');
    if before_map is distinct from after_map and (jsonb_typeof(after_map)<>'object'
        or (before_map-owned) is distinct from (after_map-owned)) then
      raise exception 'character_required' using errcode='42501';
    end if;
  end loop;
  if old.state#>'{playerInfo,playerQuests}' is distinct from new.state#>'{playerInfo,playerQuests}' then
    for q in select a.value as prev,b.value as curr from jsonb_array_elements(old.state#>'{playerInfo,playerQuests}') with ordinality a
      full join jsonb_array_elements(new.state#>'{playerInfo,playerQuests}') with ordinality b using(ordinality) loop
      if (q.prev-'progressByCharacter') is distinct from (q.curr-'progressByCharacter')
         or (coalesce(q.prev->'progressByCharacter','{}')-owned) is distinct from (coalesce(q.curr->'progressByCharacter','{}')-owned) then
        raise exception 'quest_permission_denied' using errcode='42501';
      end if;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists guard_member_state on public.campaigns;
create trigger guard_member_state before update of state on public.campaigns for each row execute function public.guard_member_state();

create or replace function public.record_user_activity()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare pair record; event_kind text;
begin
  if old.characters is distinct from new.characters then
    delete from public.character_requests r where r.campaign_id=new.id and not exists(
      select from jsonb_array_elements(new.characters) h where h->>'id'=r.character_id);
  end if;
  if not public.is_campaign_owner(new.id) then return null; end if;
  if old.characters is distinct from new.characters then
    for pair in select a.user_id,a.character_id,p.value as prev,n.value as curr
      from public.campaign_character_assignments a
      join jsonb_array_elements(old.characters) p on p.value->>'id'=a.character_id
      join jsonb_array_elements(new.characters) n on n.value->>'id'=a.character_id
      where a.campaign_id=new.id and a.user_id<>auth.uid() and p.value<>n.value loop
      if coalesce(pair.curr->>'exp','') ~ '^[0-9]{1,12}$' and coalesce(pair.prev->>'exp','0') ~ '^[0-9]{1,12}$'
        and (pair.curr->>'exp')::numeric>coalesce(pair.prev->>'exp','0')::numeric then
        insert into public.user_activity(campaign_id,user_id,character_id,kind) values(new.id,pair.user_id,pair.character_id,'xp');
      end if;
      if pair.prev->'inventory' is distinct from pair.curr->'inventory' and exists(
        select 1 from (
          select item->>'name', sum(sign*case when item->>'quantity' ~ '^[0-9]{1,10}$' then (item->>'quantity')::numeric else 1 end) as gained
          from (values (pair.prev->'inventory',-1),(pair.curr->'inventory',1)) v(items,sign)
          cross join lateral jsonb_array_elements(case when jsonb_typeof(items)='array' then items else '[]' end) item group by 1
        ) delta where gained>0) then
        insert into public.user_activity(campaign_id,user_id,character_id,kind) values(new.id,pair.user_id,pair.character_id,'inventory');
      end if;
    end loop;
  end if;
  for event_kind in select kind from (values
    ('recap',new.state#>'{playerInfo,playerRecap}',old.state#>'{playerInfo,playerRecap}'),
    ('quest',new.state#>'{playerInfo,playerQuests}',old.state#>'{playerInfo,playerQuests}'),
    ('reward',new.state#>'{encounterResults,0,id}',old.state#>'{encounterResults,0,id}')
  ) t(kind,curr,prev) where curr is distinct from prev and curr not in ('null','{}','[]') loop
    insert into public.user_activity(campaign_id,user_id,kind)
      select new.id,user_id,event_kind from public.campaign_members where campaign_id=new.id and role='member';
  end loop;
  return null;
end $$;
drop trigger if exists record_user_activity on public.campaigns;
create trigger record_user_activity after update of characters,state on public.campaigns
  for each row execute function public.record_user_activity();

create or replace function public.preview_campaign_invite(code text)
returns text language sql stable security definer set search_path=pg_catalog,public,extensions as $$
  select left(c.name,120) from public.campaign_invites i join public.campaigns c on c.id=i.campaign_id
  where auth.uid() is not null and code ~ '^[a-f0-9]{32}$' and i.invite_hash=encode(digest(code,'sha256'),'hex')
    and i.expires_at>now() and (i.max_uses is null or i.use_count<i.max_uses);
$$;

revoke all on function public.assignment_activity(),public.guard_member_state(),public.record_user_activity() from public,anon,authenticated;
revoke all on function public.read_user_activity(text,uuid) from public,anon,authenticated;
grant execute on function public.read_user_activity(text,uuid) to authenticated;
revoke all on function public.available_characters(text) from public,anon,authenticated;
grant execute on function public.available_characters(text) to authenticated;
revoke all on function public.request_character(text,text) from public,anon,authenticated;
grant execute on function public.request_character(text,text) to authenticated;
revoke all on function public.review_character_request(text,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.review_character_request(text,text,uuid,boolean) to authenticated;
revoke all on function public.remove_campaign_participant(text,uuid) from public,anon,authenticated;
grant execute on function public.remove_campaign_participant(text,uuid) to authenticated;
revoke all on function public.create_my_character(text,jsonb) from public,anon,authenticated;
grant execute on function public.create_my_character(text,jsonb) to authenticated;
revoke all on function public.preview_campaign_invite(text) from public,anon,authenticated;
grant execute on function public.preview_campaign_invite(text) to authenticated;

do $$ begin
  if exists(select from pg_publication where pubname='supabase_realtime') then
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='user_activity') then
      alter publication supabase_realtime add table public.user_activity;
    end if;
    if not exists(select from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='character_requests') then
      alter publication supabase_realtime add table public.character_requests;
    end if;
  end if;
end $$;
commit;
