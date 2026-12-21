-- Goals and milestones: the planner for the year. A goal belongs to one of six
-- life areas and has a finish line (due_date) and steps (milestones).
--
-- Two kinds, like documents: 'personal' goals follow the usual module sharing
-- (private unless the owner shares "goals" with their partner), and
-- 'household' goals are shared goals both partners can see and tick off.

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  scope text not null default 'personal' check (scope in ('personal', 'household')),
  area text not null check (area in ('work', 'health', 'money', 'family', 'learning', 'joy')),
  title text not null check (char_length(title) between 1 and 120),
  why text check (char_length(why) <= 500),
  start_date date not null default current_date,
  due_date date,
  status text not null default 'active' check (status in ('active', 'done', 'paused')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (due_date is null or due_date >= start_date)
);
create index if not exists goals_owner_idx on public.goals (owner_id, status);
create index if not exists goals_household_idx on public.goals (household_id, scope);

create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  due_date date,
  done_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists goal_milestones_goal_idx on public.goal_milestones (goal_id, position);

-- Who owns a goal, and which household it lives in, never changes (so a
-- partner who can edit a shared goal can't take it over).
create or replace function public.goals_keep_owner()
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
drop trigger if exists goals_keep_owner on public.goals;
create trigger goals_keep_owner before update on public.goals
  for each row execute function public.goals_keep_owner();

alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;

drop policy if exists "goals: read" on public.goals;
create policy "goals: read" on public.goals for select to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'goals', 'read'));
drop policy if exists "goals: insert" on public.goals;
create policy "goals: insert" on public.goals for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "goals: update" on public.goals;
create policy "goals: update" on public.goals for update to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'goals', 'write'))
  with check (public.can_access_row(owner_id, household_id, scope, 'goals', 'write') and public.is_household_member(household_id));
drop policy if exists "goals: owner delete" on public.goals;
create policy "goals: owner delete" on public.goals for delete to authenticated
  using (owner_id = auth.uid());

-- Milestones follow their goal: readable where the goal is, editable where the goal is.
drop policy if exists "goal milestones: read" on public.goal_milestones;
create policy "goal milestones: read" on public.goal_milestones for select to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'read')));
drop policy if exists "goal milestones: insert" on public.goal_milestones;
create policy "goal milestones: insert" on public.goal_milestones for insert to authenticated
  with check (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));
drop policy if exists "goal milestones: update" on public.goal_milestones;
create policy "goal milestones: update" on public.goal_milestones for update to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')))
  with check (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));
drop policy if exists "goal milestones: delete" on public.goal_milestones;
create policy "goal milestones: delete" on public.goal_milestones for delete to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));

-- ------------------------------------------- default module for households --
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
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'goals', true
from public.households h
on conflict (household_id, module_key) do nothing;
