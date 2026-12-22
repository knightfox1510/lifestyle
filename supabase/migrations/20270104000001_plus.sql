-- Plus: AI on the app's Gemini key for paying households. plus_until is when Plus ends (Razorpay
-- moves it forward on each payment; an admin can grant it). A household's own Gemini key always
-- works. app_settings holds app-wide switches (ai_access: 'everyone' or 'plus'), written only with
-- the service role (the admin page).
alter table public.households add column if not exists plus_until timestamptz;
alter table public.households add column if not exists plus_source text check (plus_source in ('razorpay', 'admin'));
alter table public.households add column if not exists razorpay_subscription_id text;
alter table public.households add column if not exists razorpay_status text;

create table if not exists public.app_settings (
  key text primary key check (key ~ '^[a-z_]{2,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.app_settings enable row level security;
drop policy if exists "app_settings: read" on public.app_settings;
create policy "app_settings: read" on public.app_settings for select to authenticated using (true);
insert into public.app_settings (key, value) values ('ai_access', '"everyone"') on conflict (key) do nothing;

-- Owners can't hand themselves Plus: those columns change only with the service role.
create or replace function public.guard_plus_columns() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and (
    new.plus_until is distinct from old.plus_until or new.plus_source is distinct from old.plus_source
    or new.razorpay_subscription_id is distinct from old.razorpay_subscription_id or new.razorpay_status is distinct from old.razorpay_status
  ) then
    raise exception 'Plus is changed by payments or an admin' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists households_guard_plus on public.households;
create trigger households_guard_plus before update on public.households for each row execute function public.guard_plus_columns();
