-- Planned tests: a blood test, scan or check-up booked (or to book) for a date, with reminders, an optional
-- repeat ("every 3 months"), and "done" that rolls a repeating one forward. Same access as medical records.
create table if not exists public.planned_tests (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'blood' check (kind in ('blood', 'urine', 'scan', 'checkup', 'dental', 'eye', 'other')),
  due_on date not null,
  due_time text check (due_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  place text check (char_length(place) <= 200),
  fasting boolean not null default false,
  repeat_months smallint check (repeat_months between 1 and 60),
  notes text check (char_length(notes) <= 1000),
  last_done_on date,
  include_in_ai boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists planned_tests_owner_idx on public.planned_tests (owner_id, due_on);
drop trigger if exists planned_tests_updated_at on public.planned_tests;
create trigger planned_tests_updated_at before update on public.planned_tests
  for each row execute function public.set_updated_at();

alter table public.planned_tests enable row level security;
drop policy if exists "planned_tests: read" on public.planned_tests;
create policy "planned_tests: read" on public.planned_tests for select to authenticated
  using (public.has_module_access(owner_id, 'medical_records', 'read'));
drop policy if exists "planned_tests: insert" on public.planned_tests;
create policy "planned_tests: insert" on public.planned_tests for insert to authenticated
  with check (public.has_module_access(owner_id, 'medical_records', 'write') and public.is_household_member(household_id));
drop policy if exists "planned_tests: update" on public.planned_tests;
create policy "planned_tests: update" on public.planned_tests for update to authenticated
  using (public.has_module_access(owner_id, 'medical_records', 'write'))
  with check (public.has_module_access(owner_id, 'medical_records', 'write') and public.is_household_member(household_id));
drop policy if exists "planned_tests: delete" on public.planned_tests;
create policy "planned_tests: delete" on public.planned_tests for delete to authenticated
  using (owner_id = auth.uid() or (created_by = auth.uid() and public.has_module_access(owner_id, 'medical_records', 'write')));
