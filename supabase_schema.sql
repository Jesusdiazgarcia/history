-- Ejecuta este script en el SQL Editor de tu proyecto Supabase
create table if not exists public.campaigns (
  id text primary key,
  name text not null default 'Campaña',
  characters jsonb not null default '[]'::jsonb,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.campaigns add column if not exists state jsonb not null default '{}'::jsonb;

alter table public.campaigns enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.campaigns to anon, authenticated;

-- Política abierta para sala compartida por código (ajusta si agregas Auth)
drop policy if exists "Permitir lectura pública de campañas" on public.campaigns;
create policy "Permitir lectura pública de campañas"
  on public.campaigns for select
  using (true);

drop policy if exists "Permitir escritura pública de campañas" on public.campaigns;
create policy "Permitir escritura pública de campañas"
  on public.campaigns for insert
  with check (true);

drop policy if exists "Permitir actualización pública de campañas" on public.campaigns;
create policy "Permitir actualización pública de campañas"
  on public.campaigns for update
  using (true);

-- Habilitar Realtime en la tabla campaigns (sin error si ya estaba agregada)
do $$
begin
  alter publication supabase_realtime add table public.campaigns;
exception
  when duplicate_object then null;
end $$;
