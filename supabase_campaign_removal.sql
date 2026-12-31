-- Ejecutar después de supabase_user_activity.sql. Ningún borrado al instalar.
begin;

create or replace function public.delete_my_campaign(cid text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_campaign_owner(cid) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  -- Mismo orden de bloqueos que al unirse con una invitación.
  perform 1 from public.campaign_invites where campaign_id = cid for update;
  perform 1 from public.campaigns where id = cid for update;
  if not found or not public.is_campaign_owner(cid) then
    raise exception 'owner_required' using errcode = '42501';
  end if;
  update public.user_preferences
    set last_campaign_id = nullif(last_campaign_id, cid),
        last_character_ids = last_character_ids - cid, last_views = last_views - cid
    where last_campaign_id = cid or last_character_ids ? cid or last_views ? cid;
  -- Las claves foráneas eliminan miembros, invitación, asignaciones y datos privados.
  delete from public.campaigns where id = cid;
end $$;

create or replace function public.leave_campaign(cid text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  payload jsonb;
  hero text;
begin
  if actor is null or not public.is_campaign_member(cid) then
    raise exception 'member_required' using errcode = '42501';
  end if;
  select state into payload from public.campaigns where id = cid for update;
  perform 1 from public.campaign_members
    where campaign_id = cid and user_id = actor and role = 'member' for update;
  if not found then raise exception 'member_required' using errcode = '42501'; end if;

  -- Soltar el control antes de perder la asignación. Las fichas quedan en la mesa.
  for hero in select character_id from public.campaign_character_assignments
    where campaign_id = cid and user_id = actor
  loop
    payload := payload #- array['sessionReadiness',hero] #- array['tableCalls',hero];
    if payload #>> array['combatSession','claims',hero] = actor::text
       and payload #>> '{combatSession,mode}' <> 'manual'
       and payload #> '{liveTable,combatants}' @> jsonb_build_array(jsonb_build_object('kind','hero','characterId',hero)) then
      payload := jsonb_set(payload, array['combatSession','claims',hero], '""'::jsonb);
    end if;
  end loop;
  update public.campaigns set state = payload,
    updated_at = greatest(clock_timestamp(), updated_at + interval '1 microsecond') where id = cid;
  delete from public.campaign_members where campaign_id = cid and user_id = actor and role = 'member';
  update public.user_preferences set last_campaign_id = nullif(last_campaign_id, cid),
    last_character_ids = last_character_ids - cid, last_views = last_views - cid where user_id = actor;
end $$;

revoke all on function public.delete_my_campaign(text), public.leave_campaign(text) from public, anon;
grant execute on function public.delete_my_campaign(text), public.leave_campaign(text) to authenticated;
commit;
