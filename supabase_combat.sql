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
  prior_plan jsonb;
begin
  -- Un RPC SECURITY DEFINER cambia current_user, pero no la identidad de Auth.
  if (actor is null and current_user not in ('authenticated','anon')) or public.is_campaign_owner(old.id) then return new; end if;
  if actor is null or new.id <> old.id or new.state->'liveTable' is distinct from board then
    raise exception 'combat_permission_denied' using errcode='42501';
  end if;
  -- Solo el DM abre y cierra el descanso. Los demás confirman una ficha.
  if old.state->'campReport' is distinct from new.state->'campReport' then
    raise exception 'camp_permission_denied' using errcode='42501';
  end if;
  if old.state->'camp' is distinct from new.state->'camp' then
    a := old.state->'camp';
    b := new.state->'camp';
    if jsonb_typeof(a) is distinct from 'object' or jsonb_typeof(b->'confirmations') is distinct from 'object'
       or (a-'confirmations') is distinct from (b-'confirmations') then
      raise exception 'camp_permission_denied' using errcode='42501';
    end if;
    for k in select jsonb_object_keys((a->'confirmations') || (b->'confirmations')) loop
      change := b->'confirmations'->k;
      if change is not distinct from a->'confirmations'->k then continue; end if;
      if (a->'members' ? k) is not true or jsonb_typeof(change->'ready') is distinct from 'boolean'
         or change is distinct from jsonb_build_object('by',actor,'ready',change->'ready')
         or (a#>>array['confirmations',k,'ready']='true' and a#>>array['confirmations',k,'by'] is distinct from actor)
         or (prev->>'mode'<>'manual' and board->'combatants' @> jsonb_build_array(jsonb_build_object('characterId',k))
             and prev->'claims'->>k is distinct from actor) then
        raise exception 'camp_permission_denied' using errcode='42501';
      end if;
    end loop;
  end if;
  if jsonb_typeof(prev) is distinct from 'object' or prev->>'mode' = 'manual'
     or jsonb_typeof(board) is distinct from 'object' then
    if prev is distinct from curr then raise exception 'combat_permission_denied' using errcode='42501'; end if;
    return new;
  end if;

  if (prev - array['claims','signals','plans','requests','proposals','whispers']) is distinct from
     (curr - array['claims','signals','plans','requests','proposals','whispers']) then
    raise exception 'combat_permission_denied' using errcode='42501';
  end if;
  select array(select elem->>'characterId' from jsonb_array_elements(board->'combatants') elem
    where elem->>'kind'='hero' and elem->>'characterId' is not null) into participating;
  current_turn := concat(board->>'turnId','/',board->>'round','/',board#>>'{turns,0,id}');
  -- Los planes no ejecutan acciones. Cada jugador solo confirma su propia ficha.
  if old.state->'cooperativeActions' is distinct from new.state->'cooperativeActions' then
    a := coalesce(old.state->'cooperativeActions', '[]');
    b := coalesce(new.state->'cooperativeActions', '[]');
    if jsonb_typeof(b) <> 'array' or jsonb_array_length(b) > 24
       or (select count(distinct p->>'id') from jsonb_array_elements(b) p) <> jsonb_array_length(b) then
      raise exception 'combat_permission_denied' using errcode='42501';
    end if;
    for change in select value from jsonb_array_elements(b) loop
      select value into prior_plan from jsonb_array_elements(a) where value->>'id'=change->>'id';
      if prior_plan is not distinct from change then continue; end if;
      if change->>'sessionId' is distinct from prev->>'id' then
        if prior_plan->>'sessionId'=prev->>'id' then raise exception 'combat_permission_denied' using errcode='42501'; end if;
        continue;
      end if;
      hero := change->>'leaderId';
      if prior_plan is null then
        if prev->'claims'->>hero=actor and change->'readyBy'='[]'::jsonb and change->>'status'='preparada'
           and hero=any(participating) then continue; end if;
      elsif (prior_plan - array['readyBy','status']) = (change - array['readyBy','status'])
        and prior_plan->>'status' in ('preparada','lista')
        and change->>'status' in ('preparada','lista','cancelada')
        and (prev->'claims'->>hero=actor or prev->'claims'->>(change->>'allyId')=actor)
        and jsonb_typeof(change->'readyBy')='array' then
        for k in select jsonb_array_elements_text(prior_plan->'readyBy' || (change->'readyBy')) loop
          if (prior_plan->'readyBy' ? k) is distinct from (change->'readyBy' ? k) and
            (prev->'claims'->>k is distinct from actor or (k is distinct from hero and k is distinct from change->>'allyId')) then
            raise exception 'combat_permission_denied' using errcode='42501';
          end if;
        end loop;
        continue;
      end if;
      raise exception 'combat_permission_denied' using errcode='42501';
    end loop;
    if exists (select 1 from jsonb_array_elements(a) p where p->>'sessionId'=prev->>'id'
        and p->>'status'<>'cancelada' and p->>'id' is distinct from prev#>>'{teamPlan,id}'
        and not (coalesce(prev->'teamReviewed','{}') ? (p->>'id'))
        and not (b @> jsonb_build_array(jsonb_build_object('id',p->>'id')))) then
      raise exception 'combat_permission_denied' using errcode='42501';
    end if;
  end if;
  foreach section in array array['claims','signals','plans','requests','proposals','combatTargets','whispers'] loop
    a := case when section='combatTargets' then coalesce(old.state->section,'{}')
              when section='whispers' then coalesce(prev->section,'{}') else prev->section end;
    b := case when section='combatTargets' then coalesce(new.state->section,'{}')
              when section='whispers' then coalesce(curr->section,'{}') else curr->section end;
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
      elsif section='whispers' then
        -- Solo el titular vinculado puede abrir su buzón o responder una vez.
        -- El mensaje y la clave de la solicitud pertenecen al DM.
        if k=any(owned) and curr->'claims'->>k=actor and change->>'owner'=actor
           and jsonb_typeof(change)='object' then
          if change = jsonb_build_object('owner',actor,'address',change->'address',
                  'letter',null,'request',null,'answer',null)
             and change#>>'{address,kty}'='RSA'
             and change#>>'{address,alg}'='RSA-OAEP-256'
             and change#>>'{address,e}'='AQAB'
             and length(change#>>'{address,n}')=342 and change#>>'{address,n}' ~ '^[A-Za-z0-9_-]+$'
             and change->'address'->'key_ops'='["encrypt"]'::jsonb
             and ((change->'address') - array['kty','alg','e','n','ext','key_ops'])='{}'::jsonb
             and length(change::text)<1024
             and (change#>>'{address,n}') is distinct from (a->k#>>'{address,n}') then continue; end if;
          if ((a->k)-'answer')=(change-'answer') and a->k->'answer'='null'::jsonb
             and jsonb_typeof(a->k->'request')='object'
             and jsonb_typeof(change->'answer')='string'
             and length(change->>'answer')=344 and change->>'answer' ~ '^[A-Za-z0-9+/]+==$' then continue; end if;
        end if;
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
           and (change - array['id','hero','device','kind','turn','request','note','spell','ally','index','name','consume','target','natural','rolls','level','gold'])='{}'::jsonb
           and (not (change ? 'level') or (change->>'kind' in ('spell','reaction') and change ? 'spell'
             and jsonb_typeof(change->'level')='number' and change->>'level' ~ '^[0-9]$'))
           and (not (change ? 'gold') or (change->>'kind'='trade' and change->>'ally'<>hero
             and change->>'ally'=any(participating) and jsonb_typeof(change->'gold')='number'
             and change->>'gold' ~ '^[1-9][0-9]{0,15}$' and change->>'name'=(change->>'gold') || ' PO'))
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
