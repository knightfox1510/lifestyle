-- Security review (Dec 2026).

-- 1. Fixed search_path on the functions the advisor flagged.
alter function public.tasks_check_parent() set search_path = public;
alter function public.new_referral_code() set search_path = public;
alter function public.guard_plus_columns() set search_path = public;

-- 2. Nobody signed out can call any function directly. Helpers that the access rules use stay callable by
--    signed-in users (they only ever answer about the caller); trigger functions can't be called by anyone
--    (triggers still fire: they don't need EXECUTE).
do $$
declare f text;
begin
  foreach f in array array[
    'public.can_access_row(uuid, uuid, text, text, text)', 'public.has_module_access(uuid, text, text)',
    'public.is_household_member(uuid)', 'public.is_household_owner(uuid)', 'public.shares_household(uuid)',
    'public.set_shopping_day(uuid, smallint)'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke all on function %s from public, anon', f);
      execute format('grant execute on function %s to authenticated', f);
    end if;
  end loop;
  foreach f in array array[
    'public.handle_new_user()', 'public.medicine_dose_stock()', 'public.start_plus_trial()',
    'public.subscription_payer_check()', 'public.rls_auto_enable()'
  ] loop
    if to_regprocedure(f) is not null then
      execute format('revoke all on function %s from public, anon, authenticated', f);
    end if;
  end loop;
end $$;

-- 3. Invite codes: harder to guess (32 symbols, no look-alikes) and at most 10 wrong guesses an hour per person.
create table if not exists public.invite_attempts (
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists invite_attempts_user_at on public.invite_attempts (user_id, at desc);
alter table public.invite_attempts enable row level security;

create or replace function public.create_invite(hid uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare new_code text;
begin
  if not public.is_household_member(hid) then
    raise exception 'not a member of this household';
  end if;
  loop
    new_code := (select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '') from generate_series(1, 8));
    exit when not exists (select 1 from public.invites where code = new_code);
  end loop;
  insert into public.invites (household_id, code, created_by) values (hid, new_code, auth.uid());
  return new_code;
end $$;

-- An unknown code returns null (not an error, so the failed guess is remembered).
create or replace function public.accept_invite(invite_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if (select count(*) from public.invite_attempts a where a.user_id = auth.uid() and a.at > now() - interval '1 hour') >= 10 then
    raise exception 'too many attempts';
  end if;
  select * into inv from public.invites where code = upper(trim(invite_code)) for update;
  if not found then
    insert into public.invite_attempts (user_id) values (auth.uid());
    delete from public.invite_attempts a where a.at < now() - interval '1 day';
    return null;
  end if;
  -- Already accepted by this person, or already a member: just make it active.
  if inv.accepted_by = auth.uid()
     or exists (select 1 from public.household_members m where m.household_id = inv.household_id and m.user_id = auth.uid()) then
    insert into public.household_members (household_id, user_id, role) values (inv.household_id, auth.uid(), 'member') on conflict do nothing;
    update public.profiles set active_household_id = inv.household_id where id = auth.uid();
    return inv.household_id;
  end if;
  if inv.accepted_at is not null then
    raise exception 'invite already used';
  end if;
  if inv.expires_at < now() then
    raise exception 'invite expired';
  end if;
  insert into public.household_members (household_id, user_id, role) values (inv.household_id, auth.uid(), 'member') on conflict do nothing;
  update public.invites set accepted_by = auth.uid(), accepted_at = now() where id = inv.id;
  update public.profiles set active_household_id = inv.household_id where id = auth.uid();
  return inv.household_id;
end $$;
revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;
revoke all on function public.create_invite(uuid) from public, anon;
grant execute on function public.create_invite(uuid) to authenticated;

-- 4. Meal photos follow food-diary sharing (before: anyone in the household could list and read them).
drop policy if exists "food photos: household read" on storage.objects;
create policy "food photos: household read" on storage.objects for select to authenticated using (
  bucket_id = 'food-photos'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.has_module_access(((storage.foldername(name))[1])::uuid, 'food_diary', 'read'))
);
