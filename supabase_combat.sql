-- Ejecutar después de supabase_schema.sql. Conserva las políticas RLS existentes.
begin;

create or replace function public.guard_combat_update()
returns trigger language plpgsql security invoker set search_path = pg_catalog as $$
declare
  actor text := auth.uid()::text;
  prev jsonb := old.state->'combatSession';
  curr jsonb := new.state->'combatSession';
  board jsonb := old.state->'liveTable';
  owned text[] := '{}';
  participating text[];
  section text;
  k text;
  a jsonb;
  b jsonb;
  change jsonb;
  hero text;
  req jsonb;
  current_turn text;
begin
  if current_user not in ('authenticated','anon') or public.is_campaign_owner(old.id) then return new; end if;
  if actor is null or new.id <> old.id or new.state->'liveTable' is distinct from board then
    raise exception 'combat_permission_denied' using errcode='42501';
  end if;
  if jsonb_typeof(prev) is distinct from 'object' or prev->>'mode' = 'manual'
     or jsonb_typeof(board) is distinct from 'object' then
    if prev is distinct from curr then raise exception 'combat_permission_denied' using errcode='42501'; end if;
    return new;
  end if;

  if (prev - array['claims','signals','plans','requests','proposals']) is distinct from
     (curr - array['claims','signals','plans','requests','proposals']) then
    raise exception 'combat_permission_denied' using errcode='42501';
  end if;
  select array(select elem->>'characterId' from jsonb_array_elements(board->'combatants') elem
    where elem->>'kind'='hero' and elem->>'characterId' is not null) into participating;
  current_turn := concat(board->>'turnId','/',board->>'round','/',board#>>'{turns,0,id}');
  foreach section in array array['claims','signals','plans','requests','proposals','combatTargets'] loop
    a := case when section='combatTargets' then coalesce(old.state->section,'{}') else prev->section end;
    b := case when section='combatTargets' then coalesce(new.state->section,'{}') else curr->section end;
    if jsonb_typeof(b) is distinct from 'object' then raise exception 'combat_permission_denied' using errcode='42501'; end if;
    for k in select jsonb_object_keys(a || b) loop
      change := b->k;
      if section='claims' and k=any(participating) and
        ((a->>k)=actor or (coalesce(a->>k,'')='' and b->>k=actor)) then
        owned := array_append(owned,k);
      end if;
      if a->k is not distinct from change then continue; end if;
      if section='claims' then
        if k=any(owned) and b->>k in ('',actor) then continue; end if;
      elsif section in ('signals','plans','combatTargets') then
        if k=any(owned) and (change is null or (jsonb_typeof(change)='string' and length(b->>k)<=200)) then continue; end if;
      elsif section='requests' then
        req := a->k;
        if req is not null and req->>'kind'<>'reaction' and not coalesce((req->>'closed')::boolean,false)
           and (req-'answers')=(change-'answers') and jsonb_typeof(change->'answers')='object'
           and (change->'answers') @> (req->'answers') then
          for hero in select jsonb_object_keys(change->'answers') loop
            if req->'answers'->hero = change->'answers'->hero then continue; end if;
            if hero=any(owned) and (req->'heroes') ? hero and not ((req->'answers') ? hero)
               and jsonb_typeof(change->'answers'->hero->'total')='number'
               and jsonb_typeof(change->'answers'->hero->'autoFail')='boolean'
               and (change->'answers'->hero->>'natural')::int between 1 and (req->>'sides')::int
               and ((change->'answers'->hero) - array['total','autoFail','natural'])='{}'::jsonb then continue; end if;
            raise exception 'combat_permission_denied' using errcode='42501';
          end loop;
          continue;
        end if;
      elsif section='proposals' then
        hero := change->>'hero';
        if a ? k then
          if a->k->>'kind'='trade' and a->k->>'ally'=any(owned)
             and coalesce(a->k->>'status','')='' and not (a->k ? 'accepted')
             and (change = (a->k || '{"accepted":true,"status":""}'::jsonb)
               or change = (a->k || '{"accepted":false,"status":"rechazado"}'::jsonb)) then continue; end if;
        elsif hero=any(owned) and curr->'claims'->>hero=actor and change->>'device'=actor
           and change->>'id'=k and change->>'turn'=current_turn and length(change::text)<4096
           and (change - array['id','hero','device','kind','turn','request','note','spell','ally','index','name','consume','target','natural','rolls'])='{}'::jsonb
           and jsonb_typeof(coalesce(change->'note','""'))='string'
           and jsonb_typeof(coalesce(change->'name','""'))='string'
           and not exists (select 1 from jsonb_each(b) other where other.key<>k
             and other.value->>'hero'=hero and other.value->>'turn'=current_turn and coalesce(other.value->>'status','')=''
             and (other.value->>'kind' in ('reaction','pass'))=(change->>'kind' in ('reaction','pass'))) then
          if change->>'kind' in ('reaction','pass') then
            req := prev->'requests'->(change->>'request');
            if req->>'kind'='reaction' and req->>'turn'=current_turn and (req->'heroes') ? hero
               and not coalesce((req->>'closed')::boolean,false) and not ((req->'answers') ? hero) then continue; end if;
          elsif change->>'kind'='trade' or (change->>'kind' in ('attack','spell','dodge','move','item','help','other','bonus','end','inspire')
             and board->>'activeCharacterId'=hero) then continue; end if;
        end if;
      end if;
      raise exception 'combat_permission_denied' using errcode='42501';
    end loop;
  end loop;
  -- Las fichas en combate solo pueden modificarlas el DM o su jugador vinculado.
  if old.characters is distinct from new.characters then
    foreach hero in array participating loop
      if hero=any(owned) and (select count(*) from jsonb_array_elements(new.characters) e where e->>'id'=hero)=1 then continue; end if;
      if (select jsonb_agg(e) from jsonb_array_elements(old.characters) e where e->>'id'=hero)
         is distinct from (select jsonb_agg(e) from jsonb_array_elements(new.characters) e where e->>'id'=hero) then
        raise exception 'combat_permission_denied' using errcode='42501';
      end if;
    end loop;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_combat_update() from public, anon, authenticated;
drop trigger if exists guard_combat_update on public.campaigns;
create trigger guard_combat_update before update on public.campaigns
for each row execute function public.guard_combat_update();
commit;
