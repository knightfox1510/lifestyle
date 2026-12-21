-- Planner phase 2: tasks (optionally for a goal, optionally given a time on a
-- day) and focus sessions (a timed stretch of work, climbed or burned down as a
-- fire). Both belong to the Goals module: private to their owner unless the
-- owner shares "goals" with their partner.

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  title text not null check (char_length(title) between 1 and 160),
  due_date date,
  est_minutes smallint not null default 25 check (est_minutes between 5 and 480),
  -- The day (and time) it's planned for, once it has a slot.
  planned_date date,
  planned_start time,
  done_at timestamptz,
  created_at timestamptz not null default now(),
  check (planned_start is null or planned_date is not null)
);
create index if not exists tasks_owner_idx on public.tasks (owner_id, done_at, planned_date);
create index if not exists tasks_goal_idx on public.tasks (goal_id);

create table if not exists public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  goal_id uuid references public.goals (id) on delete set null,
  task_id uuid references public.tasks (id) on delete set null,
  theme text not null default 'climb' check (theme in ('climb', 'fire')),
  planned_minutes smallint not null check (planned_minutes between 5 and 180),
  started_at timestamptz not null default now(),
  -- Null while it's running. A session that ran its full time is completed.
  ended_at timestamptz,
  completed boolean not null default false,
  check (ended_at is null or ended_at >= started_at)
);
create index if not exists focus_sessions_owner_idx on public.focus_sessions (owner_id, started_at desc);
create index if not exists focus_sessions_goal_idx on public.focus_sessions (goal_id);

alter table public.tasks enable row level security;
alter table public.focus_sessions enable row level security;

-- A goal or task can only be linked if the person can see it.
drop policy if exists "tasks: read" on public.tasks;
create policy "tasks: read" on public.tasks for select to authenticated
  using (public.has_module_access(owner_id, 'goals', 'read'));
drop policy if exists "tasks: insert" on public.tasks;
create policy "tasks: insert" on public.tasks for insert to authenticated
  with check (
    public.has_module_access(owner_id, 'goals', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id))
  );
drop policy if exists "tasks: update" on public.tasks;
create policy "tasks: update" on public.tasks for update to authenticated
  using (public.has_module_access(owner_id, 'goals', 'write'))
  with check (
    public.has_module_access(owner_id, 'goals', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id))
  );
drop policy if exists "tasks: delete" on public.tasks;
create policy "tasks: delete" on public.tasks for delete to authenticated
  using (public.has_module_access(owner_id, 'goals', 'write'));

-- Focus sessions are the owner's own record: only they start and end them.
drop policy if exists "focus: read" on public.focus_sessions;
create policy "focus: read" on public.focus_sessions for select to authenticated
  using (public.has_module_access(owner_id, 'goals', 'read'));
drop policy if exists "focus: insert" on public.focus_sessions;
create policy "focus: insert" on public.focus_sessions for insert to authenticated
  with check (
    owner_id = auth.uid() and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id))
    and (task_id is null or exists (select 1 from public.tasks t where t.id = task_id))
  );
drop policy if exists "focus: update" on public.focus_sessions;
create policy "focus: update" on public.focus_sessions for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "focus: delete" on public.focus_sessions;
create policy "focus: delete" on public.focus_sessions for delete to authenticated
  using (owner_id = auth.uid());
