-- Strength sets: one row per set (exercise, weight, reps). They feed the body map
-- (sets per muscle), estimated one-rep maxes and weekly volume. Part of Fitness,
-- so they're shared exactly like workouts.
create table if not exists public.strength_sets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  performed_on date not null,
  exercise text not null check (char_length(exercise) between 1 and 60),
  -- The main muscle worked (see src/modules/body/muscles.ts).
  muscle text not null check (muscle in ('chest', 'shoulders', 'biceps', 'triceps', 'forearms', 'abs', 'obliques', 'quads', 'hamstrings', 'glutes', 'calves', 'lats', 'upper_back', 'lower_back', 'traps')),
  weight_kg numeric(6, 2) check (weight_kg between 0 and 500),
  reps smallint not null check (reps between 1 and 100),
  rpe numeric(3, 1) check (rpe between 5 and 10),
  workout_id uuid references public.workout_logs (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists strength_sets_owner_idx on public.strength_sets (owner_id, performed_on desc);

alter table public.strength_sets enable row level security;
drop policy if exists "strength_sets: read" on public.strength_sets;
create policy "strength_sets: read" on public.strength_sets for select to authenticated
  using (public.has_module_access(owner_id, 'fitness', 'read'));
drop policy if exists "strength_sets: insert" on public.strength_sets;
create policy "strength_sets: insert" on public.strength_sets for insert to authenticated
  with check (public.has_module_access(owner_id, 'fitness', 'write') and public.is_household_member(household_id));
drop policy if exists "strength_sets: update" on public.strength_sets;
create policy "strength_sets: update" on public.strength_sets for update to authenticated
  using (public.has_module_access(owner_id, 'fitness', 'write'))
  with check (public.has_module_access(owner_id, 'fitness', 'write') and public.is_household_member(household_id));
drop policy if exists "strength_sets: owner delete" on public.strength_sets;
create policy "strength_sets: owner delete" on public.strength_sets for delete to authenticated
  using (owner_id = auth.uid());
