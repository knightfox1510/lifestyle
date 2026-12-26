-- The body-recomposition plan: one per person. What they have (setup), the person's numbers it was worked out from,
-- the targets (calculated in code with safety limits, never by the AI), any hand tweaks, the week's schedule, and
-- "today is different" days (eating out, travel, unwell…), kept for a few weeks. Same access as Body.
create table if not exists public.body_plans (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  setup jsonb not null check (jsonb_typeof(setup) = 'object'),
  person jsonb not null check (jsonb_typeof(person) = 'object'),
  targets jsonb not null check (jsonb_typeof(targets) = 'object'),
  overrides jsonb not null default '{}' check (jsonb_typeof(overrides) = 'object'),
  week jsonb not null check (jsonb_typeof(week) = 'array'),
  day_modes jsonb not null default '{}' check (jsonb_typeof(day_modes) = 'object'),
  started_on date not null default current_date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
drop trigger if exists body_plans_updated_at on public.body_plans;
create trigger body_plans_updated_at before update on public.body_plans
  for each row execute function public.set_updated_at();

alter table public.body_plans enable row level security;
drop policy if exists "body_plans: read" on public.body_plans;
create policy "body_plans: read" on public.body_plans for select to authenticated
  using (public.has_module_access(owner_id, 'body_recomp', 'read'));
drop policy if exists "body_plans: insert" on public.body_plans;
create policy "body_plans: insert" on public.body_plans for insert to authenticated
  with check (public.has_module_access(owner_id, 'body_recomp', 'write') and public.is_household_member(household_id));
drop policy if exists "body_plans: update" on public.body_plans;
create policy "body_plans: update" on public.body_plans for update to authenticated
  using (public.has_module_access(owner_id, 'body_recomp', 'write'))
  with check (public.has_module_access(owner_id, 'body_recomp', 'write') and public.is_household_member(household_id));
drop policy if exists "body_plans: owner delete" on public.body_plans;
create policy "body_plans: owner delete" on public.body_plans for delete to authenticated using (owner_id = auth.uid());
