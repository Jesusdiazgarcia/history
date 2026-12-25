-- Run after supabase_schema.sql, supabase_improvements.sql and supabase_combat.sql.
-- Lists only campaigns in which the currently authenticated user is a member.
-- No private state, invite hashes or character payloads are returned.

begin;

create or replace function public.list_my_campaigns()
returns table (
  campaign_id text,
  campaign_name text,
  campaign_role text
)
language sql
stable
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
  select campaign.id, campaign.name, member.role
  from public.campaign_members member
  join public.campaigns campaign on campaign.id = member.campaign_id
  where member.user_id = auth.uid()
  order by lower(campaign.name), campaign.id;
$$;

revoke all on function public.list_my_campaigns() from public, anon;
grant execute on function public.list_my_campaigns() to authenticated;

commit;

-- Rollback (only if no client uses this RPC):
-- drop function if exists public.list_my_campaigns();
