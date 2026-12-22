-- Growth: a Plus trial for new households, referral links (a month of Plus for both), and emails.
alter table public.households drop constraint if exists households_plus_source_check;
alter table public.households add constraint households_plus_source_check check (plus_source in ('razorpay', 'admin', 'trial', 'referral'));
alter table public.households add column if not exists referral_code text;
alter table public.households add column if not exists referred_by uuid references public.households (id) on delete set null;

create or replace function public.new_referral_code() returns text language sql volatile as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 7)
$$;
update public.households set referral_code = public.new_referral_code() where referral_code is null;
alter table public.households alter column referral_code set default public.new_referral_code();
create unique index if not exists households_referral_code on public.households (referral_code);

insert into public.app_settings (key, value) values ('trial_days', '7') on conflict (key) do nothing;

-- New households start with a Plus trial (app_settings.trial_days; 0 turns it off).
create or replace function public.start_plus_trial() returns trigger language plpgsql security definer set search_path = public as $$
declare days int;
begin
  select coalesce((value #>> '{}')::int, 0) into days from public.app_settings where key = 'trial_days';
  if coalesce(days, 0) > 0 and new.plus_until is null then
    new.plus_until := now() + make_interval(days => days);
    new.plus_source := 'trial';
  end if;
  return new;
end $$;
drop trigger if exists households_plus_trial on public.households;
create trigger households_plus_trial before insert on public.households for each row execute function public.start_plus_trial();

-- A new household came through a friend's link: both get 30 more days of Plus. Only for a household you own that
-- is under two days old and not already referred; not your own code; at most 12 rewards per referrer.
create or replace function public.apply_referral(code text) returns text language plpgsql security definer set search_path = public as $$
declare mine public.households; theirs public.households; given int;
begin
  select h.* into mine from public.households h join public.household_members m on m.household_id = h.id
    where m.user_id = auth.uid() and m.role = 'owner' order by h.created_at desc limit 1;
  if mine.id is null then return 'no-household'; end if;
  if mine.referred_by is not null then return 'already'; end if;
  if mine.created_at < now() - interval '2 days' then return 'too-late'; end if;
  select * into theirs from public.households where referral_code = upper(trim(code));
  if theirs.id is null then return 'unknown'; end if;
  if theirs.id = mine.id or exists (select 1 from public.household_members a join public.household_members b on a.user_id = b.user_id where a.household_id = mine.id and b.household_id = theirs.id) then return 'self'; end if;
  update public.households set referred_by = theirs.id,
    plus_until = greatest(coalesce(plus_until, now()), now()) + interval '30 days',
    plus_source = case when plus_source = 'razorpay' then plus_source else 'referral' end
    where id = mine.id;
  select count(*) into given from public.households where referred_by = theirs.id;
  if given <= 12 then
    update public.households set plus_until = greatest(coalesce(plus_until, now()), now()) + interval '30 days',
      plus_source = case when plus_source = 'razorpay' then plus_source else 'referral' end
      where id = theirs.id;
  end if;
  return 'ok';
end $$;
revoke all on function public.apply_referral(text) from public, anon;
grant execute on function public.apply_referral(text) to authenticated;

-- Emails: an opt-out, and a log so each one goes once.
alter table public.notification_prefs add column if not exists emails boolean not null default true;
create table if not exists public.email_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 80),
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.email_log enable row level security;

-- Owners can't hand themselves Plus or referrals: those columns change only through payments, admins or apply_referral.
create or replace function public.guard_plus_columns() returns trigger language plpgsql as $$
begin
  if current_user = 'authenticated' and (
    new.plus_until is distinct from old.plus_until or new.plus_source is distinct from old.plus_source
    or new.razorpay_subscription_id is distinct from old.razorpay_subscription_id or new.razorpay_status is distinct from old.razorpay_status
    or new.referral_code is distinct from old.referral_code or new.referred_by is distinct from old.referred_by
  ) then
    raise exception 'Plus is changed by payments or an admin' using errcode = '42501';
  end if;
  return new;
end $$;

-- How many households joined through your household's link (the referred households themselves aren't visible to you).
create or replace function public.referral_count() returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.households r
  where r.referred_by = (select active_household_id from public.profiles where id = auth.uid())
$$;
revoke all on function public.referral_count() from public, anon;
grant execute on function public.referral_count() to authenticated;
