-- Daybeat's food list: Indian dishes, snacks, fast food, packaged foods and drinks, built once with AI and
-- cross-checked (ingredients vs a direct estimate, or two independent estimates; macros must add up to the
-- calories; values must be plausible for the category). Only verified or admin-approved items are used.
-- Written only by the server (the admin build); everyone signed in reads the usable ones.
create table if not exists public.food_catalog (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,60}$'),
  name text not null check (char_length(name) between 1 and 120),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 20),
  category text not null check (char_length(category) <= 60),
  brand text check (char_length(brand) <= 60),
  veg boolean,
  serving_label text check (char_length(serving_label) <= 80),
  serving_g numeric(7, 1) check (serving_g > 0 and serving_g <= 2000),
  per100 jsonb check (per100 is null or jsonb_typeof(per100) = 'object'),
  ingredients jsonb check (ingredients is null or jsonb_typeof(ingredients) = 'array'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'flagged', 'approved', 'rejected')),
  checks jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists food_catalog_status on public.food_catalog (status);
alter table public.food_catalog enable row level security;
drop policy if exists "food_catalog: read usable" on public.food_catalog;
create policy "food_catalog: read usable" on public.food_catalog for select to authenticated using (status in ('verified', 'approved'));
