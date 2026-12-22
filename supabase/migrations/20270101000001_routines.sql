-- Routines: a morning or evening checklist you run through in one go (water, supplements, a
-- weigh-in, a stretch timer, habits…). Each step logs into its own feature; the run itself only
-- records which steps were done today. Private to the owner.
create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  part text not null default 'morning' check (part in ('morning', 'evening', 'any')),
  -- [{ "key": "w1", "kind": "water" | "supplements" | "weight" | "timer" | "habit" | "checkin" | "note" | "custom", "label": "…", "ml"?: 250, "minutes"?: 5, "habitId"?: "…" }]
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 12),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists routines_owner_idx on public.routines (owner_id, sort);

create table if not exists public.routine_runs (
  routine_id uuid not null references public.routines (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_date date not null,
  done text[] not null default '{}' check (cardinality(done) <= 12),
  updated_at timestamptz not null default now(),
  primary key (routine_id, run_date)
);

alter table public.routines enable row level security;
alter table public.routine_runs enable row level security;
drop policy if exists "routines: owner" on public.routines;
create policy "routines: owner" on public.routines for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "routine_runs: owner" on public.routine_runs;
create policy "routine_runs: owner" on public.routine_runs for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.routines r where r.id = routine_id and r.owner_id = auth.uid()));
