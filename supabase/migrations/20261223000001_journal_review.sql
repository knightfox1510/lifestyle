-- Planner phase 3: a daily journal (one entry per day, with an optional mood)
-- and the short reflection you can leave on each weekly review.
--
-- Both are private to their owner. A partner can only read them if the owner
-- shares the module ("journal" / "goals"), and only the owner can ever write.

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  body text not null default '' check (char_length(body) <= 5000),
  -- 1 (rough) to 5 (great). Shown on the year in pixels.
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, entry_date),
  check (body <> '' or mood is not null)
);

create table if not exists public.weekly_reflections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The Monday the week starts on.
  week_start date not null check (extract(isodow from week_start) = 1),
  win text check (win is null or char_length(win) <= 500),
  next_focus text check (next_focus is null or char_length(next_focus) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, week_start)
);

drop trigger if exists journal_entries_updated_at on public.journal_entries;
create trigger journal_entries_updated_at before update on public.journal_entries
  for each row execute function public.set_updated_at();
drop trigger if exists weekly_reflections_updated_at on public.weekly_reflections;
create trigger weekly_reflections_updated_at before update on public.weekly_reflections
  for each row execute function public.set_updated_at();

alter table public.journal_entries enable row level security;
alter table public.weekly_reflections enable row level security;

drop policy if exists "journal: read" on public.journal_entries;
create policy "journal: read" on public.journal_entries for select to authenticated
  using (public.has_module_access(owner_id, 'journal', 'read'));
drop policy if exists "journal: insert" on public.journal_entries;
create policy "journal: insert" on public.journal_entries for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "journal: update" on public.journal_entries;
create policy "journal: update" on public.journal_entries for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "journal: delete" on public.journal_entries;
create policy "journal: delete" on public.journal_entries for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "reflections: read" on public.weekly_reflections;
create policy "reflections: read" on public.weekly_reflections for select to authenticated
  using (public.has_module_access(owner_id, 'goals', 'read'));
drop policy if exists "reflections: insert" on public.weekly_reflections;
create policy "reflections: insert" on public.weekly_reflections for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "reflections: update" on public.weekly_reflections;
create policy "reflections: update" on public.weekly_reflections for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "reflections: delete" on public.weekly_reflections;
create policy "reflections: delete" on public.weekly_reflections for delete to authenticated
  using (owner_id = auth.uid());

-- New households get the journal switched on; existing ones too.
create or replace function public.create_household(household_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.households (name, created_by)
  values (trim(household_name), auth.uid())
  returning id into hid;

  insert into public.household_members (household_id, user_id, role)
  values (hid, auth.uid(), 'owner');

  insert into public.household_modules (household_id, module_key, enabled)
  select hid, k, true
  from unnest(array[
    'medical_records', 'medicines', 'supplements', 'bladder_diary', 'pelvic_floor', 'checkin', 'habits', 'groceries',
    'food_diary', 'body_recomp', 'pantry', 'recipes',
    'fitness', 'maintenance', 'documents', 'subscriptions',
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals', 'journal'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'journal', true
from public.households h
on conflict (household_id, module_key) do nothing;
