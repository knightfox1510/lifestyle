-- Phone widgets (iPhone WidgetKit, Android Glance). A widget can't use the
-- browser's sign-in cookie, so each device gets its own revocable token.
-- Only a SHA-256 hash is stored, exactly like ingest_tokens.

create table if not exists public.widget_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  token_hash text not null unique check (char_length(token_hash) = 64),
  label text not null default 'Phone' check (char_length(label) between 1 and 60),
  platform text not null default 'other' check (platform in ('ios', 'android', 'other')),
  -- private: lock-screen safe, medicine names are never sent to the device.
  -- full: names and strengths are included (the app hides them while locked on iOS).
  privacy text not null default 'private' check (privacy in ('private', 'full')),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists widget_tokens_user_idx on public.widget_tokens (user_id);

alter table public.widget_tokens enable row level security;
drop policy if exists "widget tokens: own" on public.widget_tokens;
create policy "widget tokens: own" on public.widget_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- The streak scan, split in two so the widget API (service role, no auth.uid())
-- can reuse it. The core is callable by the service role only; activity_days
-- keeps its exact behaviour for signed-in people.
create or replace function public.activity_days_core(target uuid, since date)
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz text;
begin
  select coalesce(p.timezone, 'Asia/Kolkata') into tz from public.profiles p where p.id = target;
  return query
  select distinct d from (
    select (f.eaten_at at time zone tz)::date as d from public.food_entries f where f.owner_id = target and f.eaten_at >= since - 1
    union all select (w.occurred_at at time zone tz)::date from public.fluid_intake w where w.owner_id = target and w.occurred_at >= since - 1
    union all select (b.occurred_at at time zone tz)::date from public.bladder_events b where b.owner_id = target and b.occurred_at >= since - 1
    union all select md.scheduled_date from public.medicine_doses md where md.owner_id = target and md.status = 'taken' and md.scheduled_date >= since
    union all select c.checkin_date from public.daily_checkins c where c.owner_id = target and c.checkin_date >= since
    union all select (m.measured_at at time zone tz)::date from public.body_metrics m where m.owner_id = target and m.measured_at >= since - 1
    union all select s.log_date from public.supplement_logs s where s.owner_id = target and s.log_date >= since
    union all select (p.performed_at at time zone tz)::date from public.pelvic_floor_sessions p where p.owner_id = target and p.performed_at >= since - 1
  ) x
  where d >= since
  order by d;
end;
$$;
revoke all on function public.activity_days_core(uuid, date) from public, anon, authenticated;
grant execute on function public.activity_days_core(uuid, date) to service_role;

create or replace function public.activity_days(target uuid, since date)
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or (target <> auth.uid() and not public.shares_household(target)) then
    return;
  end if;
  return query select * from public.activity_days_core(target, since);
end;
$$;
revoke all on function public.activity_days(uuid, date) from public, anon;
grant execute on function public.activity_days(uuid, date) to authenticated;
