-- Foods imported from public databases, each tagged with where it came from so any one source can be removed.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.food_library (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('indb', 'ifct', 'off')),
  source_id text not null check (char_length(source_id) <= 64),
  name text not null check (char_length(name) between 1 and 160),
  brand text check (char_length(brand) <= 80),
  aliases text not null default '' check (char_length(aliases) <= 500),
  serving_label text check (char_length(serving_label) <= 60),
  serving_g numeric(7, 1) check (serving_g > 0 and serving_g <= 5000),
  per100 jsonb not null check (jsonb_typeof(per100) = 'object'),
  search text generated always as (lower(name || ' ' || coalesce(brand, '') || ' ' || aliases)) stored,
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);
create index if not exists food_library_search on public.food_library using gin (search extensions.gin_trgm_ops);
alter table public.food_library enable row level security;
drop policy if exists "food_library: read" on public.food_library;
create policy "food_library: read" on public.food_library for select to authenticated using (true);
revoke all on public.food_library from anon, authenticated;
grant select on public.food_library to authenticated;
grant all on public.food_library to service_role;

-- How a logged amount was measured ("1½ bhakri"), so it can be changed in the same measures.
alter table public.food_entries add column if not exists measure jsonb check (measure is null or pg_column_size(measure) <= 1500);
