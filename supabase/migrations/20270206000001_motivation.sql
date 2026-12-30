-- Motivation: the voice someone picked, why they started, a treat they're working towards, and the lines shown
-- lately (so they aren't repeated). Their own only.
create table if not exists public.motivation (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  voice text not null default 'straight' check (voice in ('gentle', 'straight', 'funny', 'numbers')),
  why text check (char_length(why) between 1 and 200),
  why_on date,
  treat_name text check (char_length(treat_name) between 1 and 80),
  treat_goal integer check (treat_goal between 1 and 1000000),
  treat_per integer check (treat_per between 1 and 100000),
  treat_since date,
  seen jsonb not null default '[]' check (jsonb_typeof(seen) = 'array' and pg_column_size(seen) <= 16000)
);
alter table public.motivation enable row level security;
drop policy if exists "motivation: own" on public.motivation;
create policy "motivation: own" on public.motivation for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- One promise a week. A partner sees it (to cheer), only the owner changes it.
create table if not exists public.weekly_promises (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  kind text not null check (kind in ('walk', 'gym', 'protein', 'custom')),
  title text not null check (char_length(title) between 1 and 80),
  target integer not null check (target between 1 and 7),
  ticks date[] not null default '{}' check (cardinality(ticks) <= 7),
  primary key (owner_id, week_start)
);
alter table public.weekly_promises enable row level security;
drop policy if exists "weekly_promises: read" on public.weekly_promises;
create policy "weekly_promises: read" on public.weekly_promises for select to authenticated
  using (owner_id = auth.uid() or public.shares_household(owner_id));
drop policy if exists "weekly_promises: insert" on public.weekly_promises;
create policy "weekly_promises: insert" on public.weekly_promises for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "weekly_promises: update" on public.weekly_promises;
create policy "weekly_promises: update" on public.weekly_promises for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "weekly_promises: delete" on public.weekly_promises;
create policy "weekly_promises: delete" on public.weekly_promises for delete to authenticated using (owner_id = auth.uid());
