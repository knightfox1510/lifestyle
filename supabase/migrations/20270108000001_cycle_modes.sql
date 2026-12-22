-- Cycle tracker modes: tracking periods (default), trying to conceive, or pregnant (with the due date).
-- Visible to whoever can see your cycle (Settings → Sharing); only you change it.
create table if not exists public.cycle_settings (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  mode text not null default 'periods' check (mode in ('periods', 'conceive', 'pregnant')),
  due_date date,
  updated_at timestamptz not null default now(),
  check (mode <> 'pregnant' or due_date is not null)
);
alter table public.cycle_settings enable row level security;
drop policy if exists "cycle_settings: read" on public.cycle_settings;
create policy "cycle_settings: read" on public.cycle_settings for select to authenticated using (public.has_module_access(owner_id, 'cycle', 'read'));
drop policy if exists "cycle_settings: write own" on public.cycle_settings;
create policy "cycle_settings: write own" on public.cycle_settings for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
