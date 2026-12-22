-- Quiet mode: a holiday or sick-day pause. While it's on, streaks don't break (the days count as
-- rest), the weekly challenge pauses, and reminders other than medicines stay quiet. Only dates are
-- stored; household members can see that someone is paused (it explains their streak), not why.
create table if not exists public.quiet_periods (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_date date not null,
  until_date date not null,
  created_at timestamptz not null default now(),
  check (until_date >= from_date and until_date - from_date <= 60)
);
create index if not exists quiet_periods_owner_idx on public.quiet_periods (owner_id, until_date desc);

alter table public.quiet_periods enable row level security;
drop policy if exists "quiet_periods: read" on public.quiet_periods;
create policy "quiet_periods: read" on public.quiet_periods for select to authenticated
  using (owner_id = auth.uid() or public.shares_household(owner_id));
drop policy if exists "quiet_periods: insert" on public.quiet_periods;
create policy "quiet_periods: insert" on public.quiet_periods for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "quiet_periods: update" on public.quiet_periods;
create policy "quiet_periods: update" on public.quiet_periods for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "quiet_periods: delete" on public.quiet_periods;
create policy "quiet_periods: delete" on public.quiet_periods for delete to authenticated
  using (owner_id = auth.uid());
