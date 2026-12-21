-- Planner phase 4: savings jars, a reading library and household chores.
--
--  * jars + jar_entries: things you save towards (personal, or shared by both of
--    you). Amounts are typed in by hand: Hearth never connects to a bank.
--  * library_items: books, courses and articles you want to get through. Private
--    unless the owner shares the module.
--  * chores + chore_log: who does what around the house, with points so the load
--    stays fair. Shared by everyone in the household.

-- ------------------------------------------------------------------- jars --

create table if not exists public.jars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  scope text not null default 'personal' check (scope in ('personal', 'household')),
  name text not null check (char_length(name) between 1 and 80),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  target numeric(12, 2) not null check (target > 0),
  target_date date,
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  goal_id uuid references public.goals (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists jars_owner_idx on public.jars (owner_id, archived_at);
create index if not exists jars_household_idx on public.jars (household_id, scope);

create table if not exists public.jar_entries (
  id uuid primary key default gen_random_uuid(),
  jar_id uuid not null references public.jars (id) on delete cascade,
  -- Positive = put in, negative = taken out.
  amount numeric(12, 2) not null check (amount <> 0 and abs(amount) <= 100000000),
  entry_date date not null default current_date,
  note text check (note is null or char_length(note) <= 120),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists jar_entries_jar_idx on public.jar_entries (jar_id, entry_date desc);

-- Who owns a jar, and which household it lives in, never changes.
create or replace function public.jars_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.owner_id := old.owner_id;
  new.household_id := old.household_id;
  return new;
end;
$$;
drop trigger if exists jars_keep_owner on public.jars;
create trigger jars_keep_owner before update on public.jars
  for each row execute function public.jars_keep_owner();

alter table public.jars enable row level security;
alter table public.jar_entries enable row level security;

drop policy if exists "jars: read" on public.jars;
create policy "jars: read" on public.jars for select to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'jars', 'read'));
drop policy if exists "jars: insert" on public.jars;
create policy "jars: insert" on public.jars for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "jars: update" on public.jars;
create policy "jars: update" on public.jars for update to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'jars', 'write'))
  with check (public.can_access_row(owner_id, household_id, scope, 'jars', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "jars: owner delete" on public.jars;
create policy "jars: owner delete" on public.jars for delete to authenticated
  using (owner_id = auth.uid());

-- Entries follow their jar: readable where the jar is, writable where the jar is.
drop policy if exists "jar entries: read" on public.jar_entries;
create policy "jar entries: read" on public.jar_entries for select to authenticated
  using (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'read')));
drop policy if exists "jar entries: insert" on public.jar_entries;
create policy "jar entries: insert" on public.jar_entries for insert to authenticated
  with check (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'write')));
drop policy if exists "jar entries: delete" on public.jar_entries;
create policy "jar entries: delete" on public.jar_entries for delete to authenticated
  using (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'write')));

-- ---------------------------------------------------------------- library --

create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null default 'book' check (kind in ('book', 'course', 'article')),
  title text not null check (char_length(title) between 1 and 160),
  author text check (author is null or char_length(author) <= 120),
  status text not null default 'want' check (status in ('want', 'reading', 'done')),
  total_pages integer check (total_pages is null or total_pages > 0),
  current_page integer not null default 0 check (current_page >= 0),
  rating smallint check (rating between 1 and 5),
  notes text check (notes is null or char_length(notes) <= 1000),
  goal_id uuid references public.goals (id) on delete set null,
  started_on date,
  finished_on date,
  created_at timestamptz not null default now(),
  check (total_pages is null or current_page <= total_pages),
  check (finished_on is null or started_on is null or finished_on >= started_on)
);
create index if not exists library_owner_idx on public.library_items (owner_id, status);

alter table public.library_items enable row level security;
drop policy if exists "library: read" on public.library_items;
create policy "library: read" on public.library_items for select to authenticated
  using (public.has_module_access(owner_id, 'library', 'read'));
drop policy if exists "library: insert" on public.library_items;
create policy "library: insert" on public.library_items for insert to authenticated
  with check (public.has_module_access(owner_id, 'library', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "library: update" on public.library_items;
create policy "library: update" on public.library_items for update to authenticated
  using (public.has_module_access(owner_id, 'library', 'write'))
  with check (public.has_module_access(owner_id, 'library', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "library: owner delete" on public.library_items;
create policy "library: owner delete" on public.library_items for delete to authenticated
  using (owner_id = auth.uid());

-- ----------------------------------------------------------------- chores --

create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 100),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  every_days smallint not null default 7 check (every_days between 1 and 365),
  points smallint not null default 1 check (points between 1 and 10),
  -- anyone: whoever gets to it. alternate: the turn passes to the other person after each time.
  assign text not null default 'anyone' check (assign in ('anyone', 'alternate')),
  assigned_to uuid references auth.users (id) on delete set null,
  last_done_on date,
  next_due_on date not null default current_date,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chores_household_idx on public.chores (household_id, archived_at, next_due_on);

create table if not exists public.chore_log (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  done_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_on date not null default current_date,
  points smallint not null default 1 check (points between 1 and 10),
  created_at timestamptz not null default now()
);
create index if not exists chore_log_household_idx on public.chore_log (household_id, done_on desc);
create index if not exists chore_log_chore_idx on public.chore_log (chore_id, done_on desc);

-- A turn can only be assigned to someone in the household, and a log entry
-- belongs to the chore's own household.
create or replace function public.chores_check_members()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.assigned_to
  ) then
    raise exception 'assigned_to must be a member of the household';
  end if;
  new.household_id := old.household_id;
  return new;
end;
$$;
create or replace function public.chores_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.assigned_to
  ) then
    raise exception 'assigned_to must be a member of the household';
  end if;
  return new;
end;
$$;
drop trigger if exists chores_check_insert on public.chores;
create trigger chores_check_insert before insert on public.chores
  for each row execute function public.chores_check_insert();
drop trigger if exists chores_check_members on public.chores;
create trigger chores_check_members before update on public.chores
  for each row execute function public.chores_check_members();

create or replace function public.chore_log_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.chores c where c.id = new.chore_id and c.household_id = new.household_id) then
    raise exception 'that chore is not in this household';
  end if;
  return new;
end;
$$;
drop trigger if exists chore_log_check on public.chore_log;
create trigger chore_log_check before insert on public.chore_log
  for each row execute function public.chore_log_check();

alter table public.chores enable row level security;
alter table public.chore_log enable row level security;

drop policy if exists "chores: members read" on public.chores;
create policy "chores: members read" on public.chores for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists "chores: members insert" on public.chores;
create policy "chores: members insert" on public.chores for insert to authenticated
  with check (public.is_household_member(household_id));
drop policy if exists "chores: members update" on public.chores;
create policy "chores: members update" on public.chores for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "chores: members delete" on public.chores;
create policy "chores: members delete" on public.chores for delete to authenticated
  using (public.is_household_member(household_id));

-- Anyone in the household can see the log, but you can only record (or undo) your own.
drop policy if exists "chore log: members read" on public.chore_log;
create policy "chore log: members read" on public.chore_log for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists "chore log: insert own" on public.chore_log;
create policy "chore log: insert own" on public.chore_log for insert to authenticated
  with check (done_by = auth.uid() and public.is_household_member(household_id));
drop policy if exists "chore log: delete own" on public.chore_log;
create policy "chore log: delete own" on public.chore_log for delete to authenticated
  using (done_by = auth.uid());

-- ------------------------------------------- default modules for households --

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
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals', 'journal',
    'jars', 'library', 'chores'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, k, true
from public.households h, unnest(array['jars', 'library', 'chores']) as k
on conflict (household_id, module_key) do nothing;
