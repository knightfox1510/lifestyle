-- Hearth: update for an EXISTING database (set up before November 2026's redesign).
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once: anything already there is left as it is.
-- Adds: Home view choice, "close your day" and partner-update settings,
-- partner cheers, milestones, the streak calendar function, the AI model setting
-- the "Other / misc" meal, re-joining a household with the same invite,
-- supplement nutrients and pantry running-low / staples.
-- (New projects don't need this; all-in-one.sql already includes it.)

-- ---------------------------------------------------------------- profiles --
alter table public.profiles
  add column if not exists home_view text not null default 'arc';
do $$ begin
  alter table public.profiles add constraint profiles_home_view_check check (home_view in ('arc', 'bars', 'tiles'));
exception when duplicate_object then null;
end $$;

-- ------------------------------------------------------ notification prefs --
alter table public.notification_prefs
  add column if not exists close_day boolean not null default true,
  add column if not exists close_day_time time not null default '21:00',
  add column if not exists partner_updates boolean not null default true;

-- ------------------------------------------------------------------ cheers --
create table if not exists public.cheers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  from_user uuid not null default auth.uid() references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '❤️', '💪', '🎉')),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists cheers_to_idx on public.cheers (to_user, created_at desc);
create index if not exists cheers_from_idx on public.cheers (from_user, created_at desc);
alter table public.cheers enable row level security;
drop policy if exists "cheers: send to household members" on public.cheers;
create policy "cheers: send to household members" on public.cheers for insert to authenticated
  with check (from_user = auth.uid() and public.is_household_member(household_id) and public.shares_household(to_user)
    and exists (select 1 from public.household_members m where m.household_id = cheers.household_id and m.user_id = cheers.to_user));
drop policy if exists "cheers: sender or recipient reads" on public.cheers;
create policy "cheers: sender or recipient reads" on public.cheers for select to authenticated
  using (from_user = auth.uid() or to_user = auth.uid());

-- -------------------------------------------------------------- milestones --
create table if not exists public.milestones (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_.:-]{1,60}$'),
  achieved_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.milestones enable row level security;
drop policy if exists "milestones: own rows" on public.milestones;
create policy "milestones: own rows" on public.milestones for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ------------------------------------------------- streak calendar (dates) --
create or replace function public.activity_days(target uuid, since date)
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  tz text;
begin
  if auth.uid() is null or (target <> auth.uid() and not public.shares_household(target)) then
    return;
  end if;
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
revoke all on function public.activity_days(uuid, date) from public, anon;
grant execute on function public.activity_days(uuid, date) to authenticated;

-- -------------------------------------------------------------- AI model --
alter table public.households
  add column if not exists ai_model text not null default 'standard';
do $$ begin
  alter table public.households add constraint households_ai_model_check check (ai_model in ('standard', 'best'));
exception when duplicate_object then null;
end $$;

-- --------------------------------------------------- "Other / misc" meal --
alter table public.food_entries drop constraint if exists food_entries_meal_check;
alter table public.food_entries add constraint food_entries_meal_check check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'other'));
alter table public.meal_plan drop constraint if exists meal_plan_meal_check;
alter table public.meal_plan add constraint meal_plan_meal_check check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'other'));

-- --------------------------------------- re-joining with the same invite --
create or replace function public.accept_invite(invite_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  select * into inv from public.invites
  where code = upper(trim(invite_code))
  for update;

  if not found then
    raise exception 'invite not found';
  end if;

  -- Already accepted by this person, or already a member: just make it active.
  if inv.accepted_by = auth.uid()
     or exists (select 1 from public.household_members m where m.household_id = inv.household_id and m.user_id = auth.uid()) then
    insert into public.household_members (household_id, user_id, role)
    values (inv.household_id, auth.uid(), 'member')
    on conflict do nothing;
    update public.profiles set active_household_id = inv.household_id where id = auth.uid();
    return inv.household_id;
  end if;

  if inv.accepted_at is not null then
    raise exception 'invite already used';
  end if;
  if inv.expires_at < now() then
    raise exception 'invite expired';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (inv.household_id, auth.uid(), 'member')
  on conflict do nothing;

  update public.invites
  set accepted_by = auth.uid(), accepted_at = now()
  where id = inv.id;

  update public.profiles set active_household_id = inv.household_id where id = auth.uid();
  return inv.household_id;
end;
$$;
revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

-- ---------------- supplement nutrients, pantry running low / staples --
alter table public.supplements
  add column if not exists nutrients jsonb not null default '{}'::jsonb,
  add column if not exists serving_label text,
  add column if not exists nutrients_source text;
do $$ begin
  alter table public.supplements add constraint supplements_nutrients_object check (jsonb_typeof(nutrients) = 'object');
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.supplements add constraint supplements_serving_label_len check (char_length(serving_label) <= 40);
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.supplements add constraint supplements_nutrients_source_check check (nutrients_source in ('manual', 'label', 'catalog'));
exception when duplicate_object then null;
end $$;

alter table public.pantry_items
  add column if not exists staple boolean not null default false,
  add column if not exists running_low boolean not null default false;

alter table public.grocery_items
  add column if not exists reason text,
  add column if not exists pantry_item_id uuid references public.pantry_items (id) on delete set null;
do $$ begin
  alter table public.grocery_items add constraint grocery_items_reason_check check (reason in ('used_up', 'running_low', 'staple'));
exception when duplicate_object then null;
end $$;

-- A grocery item can only point at a pantry item of the same household.
create or replace function public.grocery_pantry_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.pantry_item_id is not null and not exists (
    select 1 from public.pantry_items p where p.id = new.pantry_item_id and p.household_id = new.household_id
  ) then
    raise exception 'pantry item not found in this household' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists grocery_items_pantry_check on public.grocery_items;
create trigger grocery_items_pantry_check before insert or update on public.grocery_items
  for each row execute function public.grocery_pantry_check();

-- --------------------------------------- weekly meal plan: shopping day --
-- Weekly meal planning: the household's grocery-shopping day (0 = Sunday …
-- 6 = Saturday). The plan week starts on it. Any member may change it.

alter table public.households
  add column if not exists shopping_day smallint not null default 0;
do $$ begin
  alter table public.households add constraint households_shopping_day_check check (shopping_day between 0 and 6);
exception when duplicate_object then null;
end $$;

create or replace function public.set_shopping_day(p_household uuid, p_day smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_household_member(p_household) then
    raise exception 'not a member of this household' using errcode = '42501';
  end if;
  if p_day is null or p_day < 0 or p_day > 6 then
    raise exception 'shopping day must be 0-6' using errcode = '22023';
  end if;
  update public.households set shopping_day = p_day where id = p_household;
end;
$$;
revoke all on function public.set_shopping_day(uuid, smallint) from public;
grant execute on function public.set_shopping_day(uuid, smallint) to authenticated;

-- ------------------------------ medicines: whoever added one can delete it --
-- A medicine added by mistake can be deleted by whoever added it (e.g. a
-- partner managing someone's medicines with write access), not only its owner.
drop policy if exists "medicines: creator delete" on public.medicines;
create policy "medicines: creator delete" on public.medicines for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'medicines', 'write'));

-- ------------- edit/delete imported records; medicine composition + nutrients --
-- Timeline entries and lab results (e.g. read from papers) can be deleted by
-- whoever added them while they have write access, not only by their owner.
drop policy if exists "medical events: creator delete" on public.medical_events;
create policy "medical events: creator delete" on public.medical_events for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'medical_records', 'write'));
drop policy if exists "lab_results: creator delete" on public.lab_results;
create policy "lab_results: creator delete" on public.lab_results for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'medical_records', 'write'));

-- Medicines: active ingredients (composition) and vitamins/minerals per unit
-- (one tablet / capsule / ml), counted in the day's nutrients when a dose is taken.
alter table public.medicines
  add column if not exists ingredients text,
  add column if not exists nutrients jsonb not null default '{}'::jsonb;
do $$ begin
  alter table public.medicines add constraint medicines_ingredients_length check (char_length(ingredients) <= 400);
exception when duplicate_object then null;
end $$;
do $$ begin
  alter table public.medicines add constraint medicines_nutrients_object check (jsonb_typeof(nutrients) = 'object');
exception when duplicate_object then null;
end $$;

-- ------------------------------ food entries: whoever logged one can delete it --
-- A logged food can be deleted by whoever logged it (e.g. a partner logging a
-- shared meal) while they have write access, not only by its owner.
drop policy if exists "food_entries: creator delete" on public.food_entries;
create policy "food_entries: creator delete" on public.food_entries for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'food_diary', 'write'));

-- -------------------------------------------------------------- cycle tracker --
-- Cycle tracker: one row per person per day with period flow and symptoms.
-- Private by default (shared only through module_shares like other health data).

create table if not exists public.cycle_days (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  day date not null,
  flow text check (flow in ('spotting', 'light', 'medium', 'heavy')),
  symptoms text[] not null default '{}' check (symptoms <@ array[
    'cramps', 'bloating', 'headache', 'back_pain', 'breast_tenderness', 'fatigue', 'mood', 'acne', 'nausea', 'cravings', 'discharge', 'pelvic_pain'
  ]),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, day)
);
create index if not exists cycle_days_owner_idx on public.cycle_days (owner_id, day desc);

drop trigger if exists cycle_days_updated_at on public.cycle_days;
create trigger cycle_days_updated_at before update on public.cycle_days
  for each row execute function public.set_updated_at();

alter table public.cycle_days enable row level security;
drop policy if exists "cycle_days: read" on public.cycle_days;
create policy "cycle_days: read" on public.cycle_days for select to authenticated
  using (public.has_module_access(owner_id, 'cycle', 'read'));
drop policy if exists "cycle_days: insert" on public.cycle_days;
create policy "cycle_days: insert" on public.cycle_days for insert to authenticated
  with check (public.has_module_access(owner_id, 'cycle', 'write') and public.is_household_member(household_id));
drop policy if exists "cycle_days: update" on public.cycle_days;
create policy "cycle_days: update" on public.cycle_days for update to authenticated
  using (public.has_module_access(owner_id, 'cycle', 'write'))
  with check (public.has_module_access(owner_id, 'cycle', 'write') and public.is_household_member(household_id));
drop policy if exists "cycle_days: delete" on public.cycle_days;
create policy "cycle_days: delete" on public.cycle_days for delete to authenticated
  using (owner_id = auth.uid() or (created_by = auth.uid() and public.has_module_access(owner_id, 'cycle', 'write')));

-- Switch it on for existing households (new ones: Settings → Household).
insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'cycle', true from public.households h
on conflict (household_id, module_key) do nothing;

-- ---------------------- bladder diary: whoever logged an entry can delete it --
-- Bladder diary entries and drinks can be deleted by whoever logged them
-- (e.g. a partner logging for someone) while they have write access.
drop policy if exists "bladder_events: creator delete" on public.bladder_events;
create policy "bladder_events: creator delete" on public.bladder_events for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'bladder_diary', 'write'));
drop policy if exists "fluid_intake: creator delete" on public.fluid_intake;
create policy "fluid_intake: creator delete" on public.fluid_intake for delete to authenticated
  using (created_by = auth.uid() and public.has_module_access(owner_id, 'bladder_diary', 'write'));

-- ------------------------------ week plan: per-person portions, macros, ingredients --
-- Week plan per person: a dish can be for one member only, each person has
-- their own portion, dishes carry per-serving macros and an ingredient list
-- (for the grocery list), and we remember when a planned meal was logged.
alter table public.meal_plan
  add column if not exists for_user uuid references auth.users (id) on delete cascade,
  add column if not exists portions jsonb not null default '{}'::jsonb,
  add column if not exists kcal_per_serving integer,
  add column if not exists protein_g numeric(6, 1),
  add column if not exists carbs_g numeric(6, 1),
  add column if not exists fat_g numeric(6, 1),
  add column if not exists ingredients jsonb not null default '[]'::jsonb,
  add column if not exists logged_at timestamptz;
do $$ begin
  alter table public.meal_plan add constraint meal_plan_portions_object check (jsonb_typeof(portions) = 'object');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.meal_plan add constraint meal_plan_ingredients_array check (jsonb_typeof(ingredients) = 'array');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.meal_plan add constraint meal_plan_kcal_range check (kcal_per_serving between 0 and 5000);
exception when duplicate_object then null; end $$;

-- A dish "just for" someone must be for a member of the same household.
create or replace function public.meal_plan_member_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.for_user is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.for_user
  ) then
    raise exception 'that person is not in this household' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists meal_plan_member_check on public.meal_plan;
create trigger meal_plan_member_check before insert or update on public.meal_plan
  for each row execute function public.meal_plan_member_check();

-- -------------------------------------- features switched off per person --
-- Features each person has switched off for themselves (e.g. Gaurav hides the
-- cycle tracker). The household setting still decides what exists at all.
alter table public.profiles
  add column if not exists hidden_modules text[] not null default '{}';
do $$ begin
  alter table public.profiles add constraint profiles_hidden_modules_check check (cardinality(hidden_modules) <= 60);
exception when duplicate_object then null; end $$;

-- ------------------------------------------------- remembered food matches --
-- Remembered food matches: when you log an ingredient with a match you've
-- seen (or fixed), the same name uses the same food data next time, so
-- "pink guava" is always the same 68 kcal/100 g and never re-guessed.
create table if not exists public.food_aliases (
  household_id uuid not null references public.households (id) on delete cascade,
  name_key text not null check (char_length(name_key) between 1 and 80),
  label text not null check (char_length(label) between 1 and 200),
  ref jsonb not null check (jsonb_typeof(ref) = 'object'),
  per100 jsonb not null check (jsonb_typeof(per100) = 'object'),
  source text check (char_length(source) <= 40),
  confirmed boolean not null default false,
  uses integer not null default 1,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (household_id, name_key)
);

alter table public.food_aliases enable row level security;
drop policy if exists "food_aliases: members read" on public.food_aliases;
create policy "food_aliases: members read" on public.food_aliases for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "food_aliases: members insert" on public.food_aliases;
create policy "food_aliases: members insert" on public.food_aliases for insert to authenticated with check (public.is_household_member(household_id));
drop policy if exists "food_aliases: members update" on public.food_aliases;
create policy "food_aliases: members update" on public.food_aliases for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "food_aliases: members delete" on public.food_aliases;
create policy "food_aliases: members delete" on public.food_aliases for delete to authenticated using (public.is_household_member(household_id));

-- ----------------------------- how often (medicines, supplements); supplement times --
-- How often: medicines and supplements can repeat every N days (weekly =
-- one weekday, fortnightly = every 14 days, monthly D3 60K = every 30 days…),
-- supplements can also be on chosen weekdays. Each person can set the clock
-- time for supplement timings (morning, with a meal, bedtime…).
alter table public.medicines
  add column if not exists repeat_every_days smallint;
do $$ begin
  alter table public.medicines add constraint medicines_repeat_every_days_check check (repeat_every_days between 2 and 365);
exception when duplicate_object then null; end $$;

alter table public.supplements
  add column if not exists days_of_week smallint[],
  add column if not exists repeat_every_days smallint,
  add column if not exists schedule_start date;
update public.supplements set schedule_start = (created_at at time zone 'Asia/Kolkata')::date where schedule_start is null;
alter table public.supplements alter column schedule_start set default current_date;
do $$ begin
  alter table public.supplements add constraint supplements_repeat_every_days_check check (repeat_every_days between 2 and 365);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.supplements add constraint supplements_days_of_week_check check (days_of_week <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(days_of_week) between 1 and 7);
exception when duplicate_object then null; end $$;

alter table public.profiles
  add column if not exists supplement_times jsonb not null default '{}'::jsonb;
do $$ begin
  alter table public.profiles add constraint profiles_supplement_times_object check (jsonb_typeof(supplement_times) = 'object');
exception when duplicate_object then null; end $$;

-- -------------------------------------------------- Health Connect daily sync --
-- Health Connect daily sync: a private bucket the sync script uploads the
-- export zip to (through a signed upload URL from the app; the app deletes
-- the file once it's read), and each person's last sync result.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('health-imports', 'health-imports', false, 52428800, array['application/zip', 'application/x-zip-compressed', 'application/octet-stream'])
on conflict (id) do nothing;

create table if not exists public.health_connect_syncs (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_file text check (char_length(last_file) <= 300),
  last_file_modified timestamptz,
  last_run_at timestamptz,
  last_status text check (last_status in ('ok', 'error', 'skipped')),
  last_message text check (char_length(last_message) <= 500),
  last_day date,
  days_imported integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.health_connect_syncs enable row level security;
drop policy if exists "health_connect_syncs: read own" on public.health_connect_syncs;
create policy "health_connect_syncs: read own" on public.health_connect_syncs for select to authenticated using (user_id = auth.uid());

-- Days imported from Health Connect are marked as such.
alter table public.wearable_daily drop constraint if exists wearable_daily_source_check;
alter table public.wearable_daily add constraint wearable_daily_source_check check (source in ('manual', 'csv', 'webhook', 'health_connect'));

-- ---- 20261126000001_coach_reports.sql ----
-- AI coach: saved reports (insights + plan) so progress can be compared over
-- time. A report can mention medical details, so it's visible only to the
-- person it's about and to whoever ran it, not to everyone with Body access.
create table if not exists public.coach_reports (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  owner_id uuid not null references auth.users (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  goal text not null check (char_length(goal) <= 40),
  question text check (char_length(question) <= 600),
  period_days integer not null check (period_days between 7 and 180),
  included text[] not null default '{}',
  facts jsonb not null default '{}'::jsonb,
  result jsonb not null,
  applied_at timestamptz
);
create index if not exists coach_reports_owner_idx on public.coach_reports (owner_id, created_at desc);

alter table public.coach_reports enable row level security;
drop policy if exists "coach_reports: read" on public.coach_reports;
create policy "coach_reports: read" on public.coach_reports for select to authenticated
  using (owner_id = auth.uid() or created_by = auth.uid());
drop policy if exists "coach_reports: insert" on public.coach_reports;
create policy "coach_reports: insert" on public.coach_reports for insert to authenticated
  with check (created_by = auth.uid() and public.is_household_member(household_id) and public.has_module_access(owner_id, 'body_recomp', 'read'));
drop policy if exists "coach_reports: update" on public.coach_reports;
create policy "coach_reports: update" on public.coach_reports for update to authenticated
  using (owner_id = auth.uid() or created_by = auth.uid())
  with check (public.is_household_member(household_id));
drop policy if exists "coach_reports: delete" on public.coach_reports;
create policy "coach_reports: delete" on public.coach_reports for delete to authenticated
  using (owner_id = auth.uid() or created_by = auth.uid());

-- ---- 20261127000001_water_sharing.sql ----
-- Water has its own share ("Water intake"), separate from the bladder diary:
-- someone can see (and, with "can edit", log) your water and other
-- non-alcoholic drinks without seeing your bladder diary. Alcohol stays
-- with the bladder diary share.
drop policy if exists "fluid_intake: read" on public.fluid_intake;
create policy "fluid_intake: read" on public.fluid_intake for select to authenticated
  using (
    public.has_module_access(owner_id, 'bladder_diary', 'read')
    or (drink <> 'alcohol' and public.has_module_access(owner_id, 'water', 'read'))
  );

drop policy if exists "fluid_intake: insert" on public.fluid_intake;
create policy "fluid_intake: insert" on public.fluid_intake for insert to authenticated
  with check (
    public.is_household_member(household_id)
    and (
      public.has_module_access(owner_id, 'bladder_diary', 'write')
      or (drink = 'water' and public.has_module_access(owner_id, 'water', 'write'))
    )
  );

drop policy if exists "fluid_intake: update" on public.fluid_intake;
create policy "fluid_intake: update" on public.fluid_intake for update to authenticated
  using (
    public.has_module_access(owner_id, 'bladder_diary', 'write')
    or (drink = 'water' and public.has_module_access(owner_id, 'water', 'write'))
  )
  with check (
    public.is_household_member(household_id)
    and (
      public.has_module_access(owner_id, 'bladder_diary', 'write')
      or (drink = 'water' and public.has_module_access(owner_id, 'water', 'write'))
    )
  );

drop policy if exists "fluid_intake: creator delete" on public.fluid_intake;
create policy "fluid_intake: creator delete" on public.fluid_intake for delete to authenticated
  using (
    created_by = auth.uid()
    and (
      public.has_module_access(owner_id, 'bladder_diary', 'write')
      or (drink = 'water' and public.has_module_access(owner_id, 'water', 'write'))
    )
  );

-- ---- 20261128000001_meal_templates.sql ----
-- Saved meals ("our usual breakfast"): a household's list of foods with their
-- numbers, added to anyone's diary in one tap with a portion per person.
create table if not exists public.meal_templates (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 80),
  meal text check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'other')),
  items jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 30),
  uses integer not null default 0,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists meal_templates_household_idx on public.meal_templates (household_id, last_used_at desc nulls last);

alter table public.meal_templates enable row level security;
drop policy if exists "meal_templates: members read" on public.meal_templates;
create policy "meal_templates: members read" on public.meal_templates for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "meal_templates: members insert" on public.meal_templates;
create policy "meal_templates: members insert" on public.meal_templates for insert to authenticated with check (public.is_household_member(household_id));
drop policy if exists "meal_templates: members update" on public.meal_templates;
create policy "meal_templates: members update" on public.meal_templates for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "meal_templates: members delete" on public.meal_templates;
create policy "meal_templates: members delete" on public.meal_templates for delete to authenticated using (public.is_household_member(household_id));

-- ---- 20261129000001_food_photos.sql ----
-- Meal photos: a small copy of the photo a meal was logged from, shown next
-- to the entry and on Today. Paths are "<uploader id>/<uuid>.jpg"; members of
-- the uploader's household can view them (the entry itself stays private).
alter table public.food_entries add column if not exists photo_path text check (char_length(photo_path) <= 200);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('food-photos', 'food-photos', false, 2097152, array['image/jpeg', 'image/webp', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "food photos: household read" on storage.objects;
create policy "food photos: household read" on storage.objects for select to authenticated using (
  bucket_id = 'food-photos'
  and ((storage.foldername(name))[1] = auth.uid()::text or public.shares_household(((storage.foldername(name))[1])::uuid))
);
drop policy if exists "food photos: upload your own" on storage.objects;
create policy "food photos: upload your own" on storage.objects for insert to authenticated with check (
  bucket_id = 'food-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "food photos: delete your own" on storage.objects;
create policy "food photos: delete your own" on storage.objects for delete to authenticated using (
  bucket_id = 'food-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

-- ---- 20261130000001_pill_look_welcome.sql ----
-- How each medicine / supplement looks (shape and colour), so they're easy to
-- tell apart in the schedule; and when someone finished the welcome steps.
alter table public.medicines add column if not exists pill_shape text check (pill_shape in ('round', 'oval', 'capsule', 'softgel', 'liquid', 'sachet', 'injection', 'drops', 'inhaler'));
alter table public.medicines add column if not exists pill_color text check (pill_color in ('white', 'yellow', 'orange', 'pink', 'red', 'purple', 'blue', 'green', 'brown', 'grey'));
alter table public.supplements add column if not exists pill_shape text check (pill_shape in ('round', 'oval', 'capsule', 'softgel', 'liquid', 'sachet', 'injection', 'drops', 'inhaler'));
alter table public.supplements add column if not exists pill_color text check (pill_color in ('white', 'yellow', 'orange', 'pink', 'red', 'purple', 'blue', 'green', 'brown', 'grey'));

alter table public.profiles add column if not exists welcome_done_at timestamptz;

-- ---- 20261201000001_day_closes.sql ----
-- Closing a day: when it was closed, what was skipped on purpose (so it isn't
-- counted as missed), and a one-line note for the day ("travelled"). The
-- note is personal like a check-in, so it's shared through the check-in share.
create table if not exists public.day_closes (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  day date not null,
  closed_at timestamptz,
  note text check (char_length(note) <= 280),
  skipped text[] not null default '{}' check (cardinality(skipped) <= 60),
  updated_at timestamptz not null default now(),
  primary key (owner_id, day)
);

alter table public.day_closes enable row level security;
drop policy if exists "day_closes: read" on public.day_closes;
create policy "day_closes: read" on public.day_closes for select to authenticated
  using (owner_id = auth.uid() or public.has_module_access(owner_id, 'checkin', 'read'));
drop policy if exists "day_closes: write own" on public.day_closes;
create policy "day_closes: write own" on public.day_closes for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "day_closes: update own" on public.day_closes;
create policy "day_closes: update own" on public.day_closes for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "day_closes: delete own" on public.day_closes;
create policy "day_closes: delete own" on public.day_closes for delete to authenticated using (owner_id = auth.uid());

-- ---- 20261202000001_app_errors_refills_labs.sql ----
-- Problems the app ran into (server and browser), so they can be spotted
-- and fixed without waiting for a report. Only the error message, the page
-- path (no query string or form data), time and browser: no health data.
create table if not exists public.app_errors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  source text not null check (source in ('server', 'client')),
  path text check (char_length(path) <= 300),
  message text not null check (char_length(message) <= 500),
  digest text check (char_length(digest) <= 100),
  stack text check (char_length(stack) <= 2000),
  user_agent text check (char_length(user_agent) <= 300)
);
create index if not exists app_errors_created_idx on public.app_errors (created_at desc);
alter table public.app_errors enable row level security;
-- Written by the server only (service role); you can read your own.
drop policy if exists "app_errors: read own" on public.app_errors;
create policy "app_errors: read own" on public.app_errors for select to authenticated using (user_id = auth.uid());

-- ---- 20261203000001_goals_private_log_watch_info.sql ----
-- Weekly fitness goals ("gym 4 times a week, walk 3 times"), a private log
-- (alcohol, intimacy, solo sex, smoking…) and looked-up details for the
-- watchlist (year, IMDb rating, genres, where to stream).

-- ------------------------------------------------------- fitness goals --
create table if not exists public.fitness_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  -- A workout type, or 'any' for "any workout N times a week".
  kind text not null check (kind in ('any', 'gym', 'yoga', 'pilates', 'swim', 'run', 'walk', 'cycle', 'dance', 'sport', 'class', 'physio', 'other')),
  times_per_week smallint not null check (times_per_week between 1 and 14),
  -- Only sessions at least this long count (null: any length).
  min_minutes smallint check (min_minutes between 1 and 600),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (owner_id, kind)
);

alter table public.fitness_goals enable row level security;
drop policy if exists "fitness_goals: read" on public.fitness_goals;
create policy "fitness_goals: read" on public.fitness_goals for select to authenticated
  using (public.has_module_access(owner_id, 'fitness', 'read'));
drop policy if exists "fitness_goals: insert" on public.fitness_goals;
create policy "fitness_goals: insert" on public.fitness_goals for insert to authenticated
  with check (public.has_module_access(owner_id, 'fitness', 'write') and public.is_household_member(household_id));
drop policy if exists "fitness_goals: update" on public.fitness_goals;
create policy "fitness_goals: update" on public.fitness_goals for update to authenticated
  using (public.has_module_access(owner_id, 'fitness', 'write'))
  with check (public.has_module_access(owner_id, 'fitness', 'write') and public.is_household_member(household_id));
drop policy if exists "fitness_goals: owner delete" on public.fitness_goals;
create policy "fitness_goals: owner delete" on public.fitness_goals for delete to authenticated
  using (owner_id = auth.uid());

-- --------------------------------------------------------- private log --
-- Only the owner writes; a partner sees it only if it's shared with them
-- (Settings → Sharing). Never sent to AI unless the owner turns that on.
create table if not exists public.private_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null check (kind in ('alcohol', 'intimacy', 'solo', 'smoking', 'cannabis', 'other')),
  -- What exactly: 'beer', 'wine', 'spirits' / 'cuddle', 'kiss', 'sex' / free text for 'other'.
  detail text check (char_length(detail) <= 40),
  -- Standard drinks, cigarettes… (null when a count doesn't apply).
  amount numeric(5, 1) check (amount > 0 and amount <= 100),
  occurred_on date not null,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists private_logs_owner_idx on public.private_logs (owner_id, occurred_on desc);

alter table public.private_logs enable row level security;
drop policy if exists "private_logs: read" on public.private_logs;
create policy "private_logs: read" on public.private_logs for select to authenticated
  using (public.has_module_access(owner_id, 'private_log', 'read'));
drop policy if exists "private_logs: insert" on public.private_logs;
create policy "private_logs: insert" on public.private_logs for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "private_logs: update" on public.private_logs;
create policy "private_logs: update" on public.private_logs for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "private_logs: delete" on public.private_logs;
create policy "private_logs: delete" on public.private_logs for delete to authenticated
  using (owner_id = auth.uid());

-- Whether the AI coach may count drinks (only drinks; the rest never goes to AI).
alter table public.profiles add column if not exists ai_include_alcohol boolean not null default false;

-- Switch it on for existing households; each person can hide it in Settings → My features.
insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'private_log', true from public.households h
on conflict (household_id, module_key) do nothing;

-- ---------------------------------------------------- watchlist details --
alter table public.watchlist_items add column if not exists year smallint check (year between 1880 and 2100);
alter table public.watchlist_items add column if not exists imdb_rating numeric(3, 1) check (imdb_rating between 0 and 10);
alter table public.watchlist_items add column if not exists genres text[] not null default '{}' check (cardinality(genres) <= 8);
alter table public.watchlist_items add column if not exists overview text check (char_length(overview) <= 600);
alter table public.watchlist_items add column if not exists runtime_minutes smallint check (runtime_minutes between 1 and 1000);
alter table public.watchlist_items add column if not exists total_episodes smallint check (total_episodes between 1 and 5000);
alter table public.watchlist_items add column if not exists info_checked_at timestamptz;

-- ---- 20261204000001_workout_sync_seasons.sql ----
-- Workouts from Health Connect (so band/phone sessions count toward weekly
-- goals) and new-season checks for the watchlist.

-- "hc:<start ms>" for a session imported from Health Connect; null for ones logged in Hearth.
alter table public.workout_logs add column if not exists external_id text check (char_length(external_id) <= 80);
do $$ begin
  alter table public.workout_logs add constraint workout_logs_owner_external_key unique (owner_id, external_id);
exception when duplicate_object or duplicate_table then null;
end $$;

alter table public.watchlist_items add column if not exists latest_season smallint check (latest_season between 1 and 100);
alter table public.watchlist_items add column if not exists next_season text check (char_length(next_season) <= 80);
alter table public.watchlist_items add column if not exists seasons_checked_at timestamptz;

-- ---- 20261205000001_ai_cost.sql ----
-- AI spend: log everything Google bills (hidden thinking, cached input, web
-- searches, model, retries), and keep answers to repeated requests (the same
-- meal typed again) so they don't cost another AI call.

alter table public.ai_usage add column if not exists thinking_tokens integer;
alter table public.ai_usage add column if not exists cached_tokens integer;
alter table public.ai_usage add column if not exists search_queries smallint;
alter table public.ai_usage add column if not exists model text check (char_length(model) <= 80);
alter table public.ai_usage add column if not exists attempts smallint not null default 1;
-- Answered from the cache: free, and not counted toward the daily limit.
alter table public.ai_usage add column if not exists from_cache boolean not null default false;

create table if not exists public.ai_cache (
  household_id uuid not null references public.households (id) on delete cascade,
  -- SHA-256 of the feature and the request (never a photo).
  key text not null check (char_length(key) = 64),
  feature text not null check (char_length(feature) <= 60),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key (household_id, key)
);
create index if not exists ai_cache_created_idx on public.ai_cache (created_at);

alter table public.ai_cache enable row level security;
drop policy if exists "ai_cache: members read" on public.ai_cache;
create policy "ai_cache: members read" on public.ai_cache for select to authenticated using (public.is_household_member(household_id));
drop policy if exists "ai_cache: members insert" on public.ai_cache;
create policy "ai_cache: members insert" on public.ai_cache for insert to authenticated with check (public.is_household_member(household_id));
drop policy if exists "ai_cache: members update" on public.ai_cache;
create policy "ai_cache: members update" on public.ai_cache for update to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "ai_cache: members delete" on public.ai_cache;
create policy "ai_cache: members delete" on public.ai_cache for delete to authenticated using (public.is_household_member(household_id));

-- ---- 20261206000001_ai_budget_batch.sql ----
-- More AI savings: a monthly budget and a daily web-search limit per
-- household, Google's half-price batch mode for work nobody is waiting on,
-- a weekly summary that's built without AI unless chosen, and imported
-- workouts that stay deleted.

-- Household AI limits (null = no cap). The warned month stops the 80% warning repeating.
alter table public.households add column if not exists ai_monthly_budget_inr integer check (ai_monthly_budget_inr between 10 and 1000000);
alter table public.households add column if not exists ai_search_daily_limit smallint check (ai_search_daily_limit between 0 and 500);
alter table public.households add column if not exists ai_budget_warned_month text check (ai_budget_warned_month ~ '^\d{4}-\d{2}$');

-- Sent in batch mode (half price).
alter table public.ai_usage add column if not exists batch boolean not null default false;

-- Weekly summary written by AI instead of from the week's numbers.
alter table public.notification_prefs add column if not exists digest_ai boolean not null default false;

-- Batch jobs waiting at Google: submitted on one reminder run, collected on a later one.
create table if not exists public.ai_batches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (char_length(feature) <= 60),
  job_name text not null check (char_length(job_name) <= 200),
  model text check (char_length(model) <= 80),
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  payload jsonb not null default '{}',
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists ai_batches_pending_idx on public.ai_batches (user_id) where status = 'pending';
alter table public.ai_batches enable row level security;
-- Written by the server (service role); you can see your own.
drop policy if exists "ai_batches: read own" on public.ai_batches;
create policy "ai_batches: read own" on public.ai_batches for select to authenticated using (user_id = auth.uid());

-- Health Connect workouts the person deleted, so a re-sync doesn't bring them back.
create table if not exists public.workout_dismissed (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  external_id text not null check (char_length(external_id) <= 80),
  created_at timestamptz not null default now(),
  primary key (owner_id, external_id)
);
alter table public.workout_dismissed enable row level security;
drop policy if exists "workout_dismissed: own" on public.workout_dismissed;
create policy "workout_dismissed: own" on public.workout_dismissed for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ============================================================
-- 20261115000002_widgets.sql
-- ============================================================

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

-- ============================================================
-- 20261220000001_calendar.sql
-- ============================================================

-- Work calendar (Outlook "published calendar" ICS link). The link is a secret:
-- anyone holding it can read the calendar, so it is stored encrypted (AES-GCM,
-- APP_ENCRYPTION_KEY) and only the server reads it. Meetings themselves are
-- never stored; they are fetched on demand and cached in memory for minutes.

create table if not exists public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  url_enc text not null check (char_length(url_enc) between 20 and 4000),
  label text not null default 'Work calendar' check (char_length(label) between 1 and 60),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;
drop policy if exists "calendar feeds: own" on public.calendar_feeds;
create policy "calendar feeds: own" on public.calendar_feeds for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ============================================================
-- 20261221000001_goals.sql
-- ============================================================

-- Goals and milestones: the planner for the year. A goal belongs to one of six
-- life areas and has a finish line (due_date) and steps (milestones).
--
-- Two kinds, like documents: 'personal' goals follow the usual module sharing
-- (private unless the owner shares "goals" with their partner), and
-- 'household' goals are shared goals both partners can see and tick off.

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  scope text not null default 'personal' check (scope in ('personal', 'household')),
  area text not null check (area in ('work', 'health', 'money', 'family', 'learning', 'joy')),
  title text not null check (char_length(title) between 1 and 120),
  why text check (char_length(why) <= 500),
  start_date date not null default current_date,
  due_date date,
  status text not null default 'active' check (status in ('active', 'done', 'paused')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  check (due_date is null or due_date >= start_date)
);
create index if not exists goals_owner_idx on public.goals (owner_id, status);
create index if not exists goals_household_idx on public.goals (household_id, scope);

create table if not exists public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 160),
  due_date date,
  done_at timestamptz,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists goal_milestones_goal_idx on public.goal_milestones (goal_id, position);

-- Who owns a goal, and which household it lives in, never changes (so a
-- partner who can edit a shared goal can't take it over).
create or replace function public.goals_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.owner_id := old.owner_id;
  new.household_id := old.household_id;
  return new;
end;
$$;
drop trigger if exists goals_keep_owner on public.goals;
create trigger goals_keep_owner before update on public.goals
  for each row execute function public.goals_keep_owner();

alter table public.goals enable row level security;
alter table public.goal_milestones enable row level security;

drop policy if exists "goals: read" on public.goals;
create policy "goals: read" on public.goals for select to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'goals', 'read'));
drop policy if exists "goals: insert" on public.goals;
create policy "goals: insert" on public.goals for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "goals: update" on public.goals;
create policy "goals: update" on public.goals for update to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'goals', 'write'))
  with check (public.can_access_row(owner_id, household_id, scope, 'goals', 'write') and public.is_household_member(household_id));
drop policy if exists "goals: owner delete" on public.goals;
create policy "goals: owner delete" on public.goals for delete to authenticated
  using (owner_id = auth.uid());

-- Milestones follow their goal: readable where the goal is, editable where the goal is.
drop policy if exists "goal milestones: read" on public.goal_milestones;
create policy "goal milestones: read" on public.goal_milestones for select to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'read')));
drop policy if exists "goal milestones: insert" on public.goal_milestones;
create policy "goal milestones: insert" on public.goal_milestones for insert to authenticated
  with check (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));
drop policy if exists "goal milestones: update" on public.goal_milestones;
create policy "goal milestones: update" on public.goal_milestones for update to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')))
  with check (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));
drop policy if exists "goal milestones: delete" on public.goal_milestones;
create policy "goal milestones: delete" on public.goal_milestones for delete to authenticated
  using (exists (select 1 from public.goals g where g.id = goal_id and public.can_access_row(g.owner_id, g.household_id, g.scope, 'goals', 'write')));

-- ------------------------------------------- default module for households --
create or replace function public.create_household(household_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.households (name, created_by)
  values (trim(household_name), auth.uid())
  returning id into hid;

  insert into public.household_members (household_id, user_id, role)
  values (hid, auth.uid(), 'owner');

  insert into public.household_modules (household_id, module_key, enabled)
  select hid, k, true
  from unnest(array[
    'medical_records', 'medicines', 'supplements', 'bladder_diary', 'pelvic_floor', 'checkin', 'habits', 'groceries',
    'food_diary', 'body_recomp', 'pantry', 'recipes',
    'fitness', 'maintenance', 'documents', 'subscriptions',
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'goals', true
from public.households h
on conflict (household_id, module_key) do nothing;

-- ============================================================
-- 20261222000001_tasks_focus.sql
-- ============================================================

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

-- ============================================================
-- 20261223000001_journal_review.sql
-- ============================================================

-- Planner phase 3: a daily journal (one entry per day, with an optional mood)
-- and the short reflection you can leave on each weekly review.
--
-- Both are private to their owner. A partner can only read them if the owner
-- shares the module ("journal" / "goals"), and only the owner can ever write.

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  body text not null default '' check (char_length(body) <= 5000),
  -- 1 (rough) to 5 (great). Shown on the year in pixels.
  mood smallint check (mood between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, entry_date),
  check (body <> '' or mood is not null)
);

create table if not exists public.weekly_reflections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- The Monday the week starts on.
  week_start date not null check (extract(isodow from week_start) = 1),
  win text check (win is null or char_length(win) <= 500),
  next_focus text check (next_focus is null or char_length(next_focus) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, week_start)
);

drop trigger if exists journal_entries_updated_at on public.journal_entries;
create trigger journal_entries_updated_at before update on public.journal_entries
  for each row execute function public.set_updated_at();
drop trigger if exists weekly_reflections_updated_at on public.weekly_reflections;
create trigger weekly_reflections_updated_at before update on public.weekly_reflections
  for each row execute function public.set_updated_at();

alter table public.journal_entries enable row level security;
alter table public.weekly_reflections enable row level security;

drop policy if exists "journal: read" on public.journal_entries;
create policy "journal: read" on public.journal_entries for select to authenticated
  using (public.has_module_access(owner_id, 'journal', 'read'));
drop policy if exists "journal: insert" on public.journal_entries;
create policy "journal: insert" on public.journal_entries for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "journal: update" on public.journal_entries;
create policy "journal: update" on public.journal_entries for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "journal: delete" on public.journal_entries;
create policy "journal: delete" on public.journal_entries for delete to authenticated
  using (owner_id = auth.uid());

drop policy if exists "reflections: read" on public.weekly_reflections;
create policy "reflections: read" on public.weekly_reflections for select to authenticated
  using (public.has_module_access(owner_id, 'goals', 'read'));
drop policy if exists "reflections: insert" on public.weekly_reflections;
create policy "reflections: insert" on public.weekly_reflections for insert to authenticated
  with check (owner_id = auth.uid());
drop policy if exists "reflections: update" on public.weekly_reflections;
create policy "reflections: update" on public.weekly_reflections for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "reflections: delete" on public.weekly_reflections;
create policy "reflections: delete" on public.weekly_reflections for delete to authenticated
  using (owner_id = auth.uid());

-- New households get the journal switched on; existing ones too.
create or replace function public.create_household(household_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.households (name, created_by)
  values (trim(household_name), auth.uid())
  returning id into hid;

  insert into public.household_members (household_id, user_id, role)
  values (hid, auth.uid(), 'owner');

  insert into public.household_modules (household_id, module_key, enabled)
  select hid, k, true
  from unnest(array[
    'medical_records', 'medicines', 'supplements', 'bladder_diary', 'pelvic_floor', 'checkin', 'habits', 'groceries',
    'food_diary', 'body_recomp', 'pantry', 'recipes',
    'fitness', 'maintenance', 'documents', 'subscriptions',
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals', 'journal'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, 'journal', true
from public.households h
on conflict (household_id, module_key) do nothing;

-- ============================================================
-- 20261224000001_money_library_chores.sql
-- ============================================================

-- Planner phase 4: savings jars, a reading library and household chores.
--
--  * jars + jar_entries: things you save towards (personal, or shared by both of
--    you). Amounts are typed in by hand: Hearth never connects to a bank.
--  * library_items: books, courses and articles you want to get through. Private
--    unless the owner shares the module.
--  * chores + chore_log: who does what around the house, with points so the load
--    stays fair. Shared by everyone in the household.

-- ------------------------------------------------------------------- jars --

create table if not exists public.jars (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  scope text not null default 'personal' check (scope in ('personal', 'household')),
  name text not null check (char_length(name) between 1 and 80),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  target numeric(12, 2) not null check (target > 0),
  target_date date,
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  goal_id uuid references public.goals (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists jars_owner_idx on public.jars (owner_id, archived_at);
create index if not exists jars_household_idx on public.jars (household_id, scope);

create table if not exists public.jar_entries (
  id uuid primary key default gen_random_uuid(),
  jar_id uuid not null references public.jars (id) on delete cascade,
  -- Positive = put in, negative = taken out.
  amount numeric(12, 2) not null check (amount <> 0 and abs(amount) <= 100000000),
  entry_date date not null default current_date,
  note text check (note is null or char_length(note) <= 120),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists jar_entries_jar_idx on public.jar_entries (jar_id, entry_date desc);

-- Who owns a jar, and which household it lives in, never changes.
create or replace function public.jars_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.owner_id := old.owner_id;
  new.household_id := old.household_id;
  return new;
end;
$$;
drop trigger if exists jars_keep_owner on public.jars;
create trigger jars_keep_owner before update on public.jars
  for each row execute function public.jars_keep_owner();

alter table public.jars enable row level security;
alter table public.jar_entries enable row level security;

drop policy if exists "jars: read" on public.jars;
create policy "jars: read" on public.jars for select to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'jars', 'read'));
drop policy if exists "jars: insert" on public.jars;
create policy "jars: insert" on public.jars for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "jars: update" on public.jars;
create policy "jars: update" on public.jars for update to authenticated
  using (public.can_access_row(owner_id, household_id, scope, 'jars', 'write'))
  with check (public.can_access_row(owner_id, household_id, scope, 'jars', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "jars: owner delete" on public.jars;
create policy "jars: owner delete" on public.jars for delete to authenticated
  using (owner_id = auth.uid());

-- Entries follow their jar: readable where the jar is, writable where the jar is.
drop policy if exists "jar entries: read" on public.jar_entries;
create policy "jar entries: read" on public.jar_entries for select to authenticated
  using (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'read')));
drop policy if exists "jar entries: insert" on public.jar_entries;
create policy "jar entries: insert" on public.jar_entries for insert to authenticated
  with check (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'write')));
drop policy if exists "jar entries: delete" on public.jar_entries;
create policy "jar entries: delete" on public.jar_entries for delete to authenticated
  using (exists (select 1 from public.jars j where j.id = jar_id and public.can_access_row(j.owner_id, j.household_id, j.scope, 'jars', 'write')));

-- ---------------------------------------------------------------- library --

create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  kind text not null default 'book' check (kind in ('book', 'course', 'article')),
  title text not null check (char_length(title) between 1 and 160),
  author text check (author is null or char_length(author) <= 120),
  status text not null default 'want' check (status in ('want', 'reading', 'done')),
  total_pages integer check (total_pages is null or total_pages > 0),
  current_page integer not null default 0 check (current_page >= 0),
  rating smallint check (rating between 1 and 5),
  notes text check (notes is null or char_length(notes) <= 1000),
  goal_id uuid references public.goals (id) on delete set null,
  started_on date,
  finished_on date,
  created_at timestamptz not null default now(),
  check (total_pages is null or current_page <= total_pages),
  check (finished_on is null or started_on is null or finished_on >= started_on)
);
create index if not exists library_owner_idx on public.library_items (owner_id, status);

alter table public.library_items enable row level security;
drop policy if exists "library: read" on public.library_items;
create policy "library: read" on public.library_items for select to authenticated
  using (public.has_module_access(owner_id, 'library', 'read'));
drop policy if exists "library: insert" on public.library_items;
create policy "library: insert" on public.library_items for insert to authenticated
  with check (public.has_module_access(owner_id, 'library', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "library: update" on public.library_items;
create policy "library: update" on public.library_items for update to authenticated
  using (public.has_module_access(owner_id, 'library', 'write'))
  with check (public.has_module_access(owner_id, 'library', 'write') and public.is_household_member(household_id)
    and (goal_id is null or exists (select 1 from public.goals g where g.id = goal_id)));
drop policy if exists "library: owner delete" on public.library_items;
create policy "library: owner delete" on public.library_items for delete to authenticated
  using (owner_id = auth.uid());

-- ----------------------------------------------------------------- chores --

create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 100),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  every_days smallint not null default 7 check (every_days between 1 and 365),
  points smallint not null default 1 check (points between 1 and 10),
  -- anyone: whoever gets to it. alternate: the turn passes to the other person after each time.
  assign text not null default 'anyone' check (assign in ('anyone', 'alternate')),
  assigned_to uuid references auth.users (id) on delete set null,
  last_done_on date,
  next_due_on date not null default current_date,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists chores_household_idx on public.chores (household_id, archived_at, next_due_on);

create table if not exists public.chore_log (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  done_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_on date not null default current_date,
  points smallint not null default 1 check (points between 1 and 10),
  created_at timestamptz not null default now()
);
create index if not exists chore_log_household_idx on public.chore_log (household_id, done_on desc);
create index if not exists chore_log_chore_idx on public.chore_log (chore_id, done_on desc);

-- A turn can only be assigned to someone in the household, and a log entry
-- belongs to the chore's own household.
create or replace function public.chores_check_members()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.assigned_to
  ) then
    raise exception 'assigned_to must be a member of the household';
  end if;
  new.household_id := old.household_id;
  return new;
end;
$$;
create or replace function public.chores_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.household_members m where m.household_id = new.household_id and m.user_id = new.assigned_to
  ) then
    raise exception 'assigned_to must be a member of the household';
  end if;
  return new;
end;
$$;
drop trigger if exists chores_check_insert on public.chores;
create trigger chores_check_insert before insert on public.chores
  for each row execute function public.chores_check_insert();
drop trigger if exists chores_check_members on public.chores;
create trigger chores_check_members before update on public.chores
  for each row execute function public.chores_check_members();

create or replace function public.chore_log_check()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.chores c where c.id = new.chore_id and c.household_id = new.household_id) then
    raise exception 'that chore is not in this household';
  end if;
  return new;
end;
$$;
drop trigger if exists chore_log_check on public.chore_log;
create trigger chore_log_check before insert on public.chore_log
  for each row execute function public.chore_log_check();

alter table public.chores enable row level security;
alter table public.chore_log enable row level security;

drop policy if exists "chores: members read" on public.chores;
create policy "chores: members read" on public.chores for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists "chores: members insert" on public.chores;
create policy "chores: members insert" on public.chores for insert to authenticated
  with check (public.is_household_member(household_id));
drop policy if exists "chores: members update" on public.chores;
create policy "chores: members update" on public.chores for update to authenticated
  using (public.is_household_member(household_id)) with check (public.is_household_member(household_id));
drop policy if exists "chores: members delete" on public.chores;
create policy "chores: members delete" on public.chores for delete to authenticated
  using (public.is_household_member(household_id));

-- Anyone in the household can see the log, but you can only record (or undo) your own.
drop policy if exists "chore log: members read" on public.chore_log;
create policy "chore log: members read" on public.chore_log for select to authenticated
  using (public.is_household_member(household_id));
drop policy if exists "chore log: insert own" on public.chore_log;
create policy "chore log: insert own" on public.chore_log for insert to authenticated
  with check (done_by = auth.uid() and public.is_household_member(household_id));
drop policy if exists "chore log: delete own" on public.chore_log;
create policy "chore log: delete own" on public.chore_log for delete to authenticated
  using (done_by = auth.uid());

-- ------------------------------------------- default modules for households --

create or replace function public.create_household(household_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;

  insert into public.households (name, created_by)
  values (trim(household_name), auth.uid())
  returning id into hid;

  insert into public.household_members (household_id, user_id, role)
  values (hid, auth.uid(), 'owner');

  insert into public.household_modules (household_id, module_key, enabled)
  select hid, k, true
  from unnest(array[
    'medical_records', 'medicines', 'supplements', 'bladder_diary', 'pelvic_floor', 'checkin', 'habits', 'groceries',
    'food_diary', 'body_recomp', 'pantry', 'recipes',
    'fitness', 'maintenance', 'documents', 'subscriptions',
    'watchlist', 'dining', 'travel', 'occasions', 'wearables', 'goals', 'journal',
    'jars', 'library', 'chores'
  ]) as k;

  insert into public.household_modules (household_id, module_key, enabled) values (hid, 'child', false);

  update public.profiles set active_household_id = hid where id = auth.uid();
  return hid;
end;
$$;

insert into public.household_modules (household_id, module_key, enabled)
select h.id, k, true
from public.households h, unnest(array['jars', 'library', 'chores']) as k
on conflict (household_id, module_key) do nothing;

-- ============================================================
-- 20261225000001_planner_reminders.sql
-- ============================================================
-- Reminders for the planner: steps due, chores due, an evening journal prompt.
alter table public.notification_prefs
  add column if not exists planner boolean not null default true;

-- ============================================================
-- 20261226000001_recurring_subtasks.sql
-- ============================================================
-- Tasks can repeat (daily, weekdays, weekly, monthly) and have one level of subtasks.
-- A repeating task, once ticked, gets its next copy made by the app; spawned_at
-- marks that it already did, so ticking and unticking never makes two.
alter table public.tasks
  add column if not exists repeat text check (repeat in ('daily', 'weekdays', 'weekly', 'monthly')),
  add column if not exists parent_id uuid references public.tasks (id) on delete cascade,
  add column if not exists spawned_at timestamptz;
create index if not exists tasks_parent_idx on public.tasks (parent_id);

-- Subtasks: one level deep, the same owner as the parent, and they never repeat.
create or replace function public.tasks_check_parent()
returns trigger
language plpgsql
as $$
declare p record;
begin
  if new.parent_id is null then
    return new;
  end if;
  select owner_id, parent_id into p from public.tasks where id = new.parent_id;
  if not found then
    raise exception 'The parent task was not found.';
  end if;
  if p.parent_id is not null then
    raise exception 'Subtasks can only go one level deep.';
  end if;
  if p.owner_id <> new.owner_id then
    raise exception 'A subtask must belong to the same person as its task.';
  end if;
  if new.repeat is not null then
    raise exception 'A subtask cannot repeat.';
  end if;
  if exists (select 1 from public.tasks c where c.parent_id = new.id) then
    raise exception 'A task that has subtasks cannot become a subtask.';
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_check_parent on public.tasks;
create trigger tasks_check_parent
  before insert or update of parent_id, repeat, owner_id on public.tasks
  for each row execute function public.tasks_check_parent();

-- ============================================================
-- 20261227000001_jar_reminders.sql
-- ============================================================
-- A jar can remind you to top it up on a day of the month (1 to 28), with an optional suggested amount.
alter table public.jars
  add column if not exists remind_day smallint check (remind_day between 1 and 28),
  add column if not exists remind_amount numeric(12, 2) check (remind_amount is null or remind_amount > 0);

-- ============================================================
-- 20261228000001_strength_sets.sql
-- ============================================================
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

-- ============================================================
-- 20261229000001_progress_photos.sql
-- ============================================================
-- Progress photos for body recomposition. These are the most private thing in
-- Hearth: only the person who took them can ever see them. They are not part of
-- module sharing, never shown to a partner and never sent to AI.
-- Files live in the private "body-photos" bucket at "<owner id>/<uuid>.jpg".
create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  taken_on date not null,
  pose text not null default 'front' check (pose in ('front', 'side', 'back')),
  path text not null check (char_length(path) <= 200),
  weight_kg numeric(5, 2) check (weight_kg between 20 and 350),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists progress_photos_owner_idx on public.progress_photos (owner_id, taken_on desc);

alter table public.progress_photos enable row level security;
drop policy if exists "progress_photos: own only" on public.progress_photos;
create policy "progress_photos: own only" on public.progress_photos for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.is_household_member(household_id) and split_part(path, '/', 1) = auth.uid()::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('body-photos', 'body-photos', false, 3145728, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "body photos: read your own" on storage.objects;
create policy "body photos: read your own" on storage.objects for select to authenticated using (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "body photos: upload your own" on storage.objects;
create policy "body photos: upload your own" on storage.objects for insert to authenticated with check (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "body photos: delete your own" on storage.objects;
create policy "body photos: delete your own" on storage.objects for delete to authenticated using (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

-- ============================================================
-- 20261230000001_body_reminders.sql
-- ============================================================
-- Reminders for the body habits: weigh in, a monthly progress photo, protein by the evening.
alter table public.notification_prefs
  add column if not exists body_habits boolean not null default true;

-- ============================================================
-- 20261231000001_quiet_mode.sql
-- ============================================================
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

-- ============================================================
-- 20270101000001_routines.sql
-- ============================================================
-- Routines: a morning or evening checklist you run through in one go (water, supplements, a
-- weigh-in, a stretch timer, habits…). Each step logs into its own feature; the run itself only
-- records which steps were done today. Private to the owner.
create table if not exists public.routines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  emoji text check (emoji is null or char_length(emoji) <= 8),
  part text not null default 'morning' check (part in ('morning', 'evening', 'any')),
  -- [{ "key": "w1", "kind": "water" | "supplements" | "weight" | "timer" | "habit" | "checkin" | "note" | "custom", "label": "…", "ml"?: 250, "minutes"?: 5, "habitId"?: "…" }]
  steps jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array' and jsonb_array_length(steps) <= 12),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists routines_owner_idx on public.routines (owner_id, sort);

create table if not exists public.routine_runs (
  routine_id uuid not null references public.routines (id) on delete cascade,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  run_date date not null,
  done text[] not null default '{}' check (cardinality(done) <= 12),
  updated_at timestamptz not null default now(),
  primary key (routine_id, run_date)
);

alter table public.routines enable row level security;
alter table public.routine_runs enable row level security;
drop policy if exists "routines: owner" on public.routines;
create policy "routines: owner" on public.routines for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "routine_runs: owner" on public.routine_runs;
create policy "routine_runs: owner" on public.routine_runs for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and exists (select 1 from public.routines r where r.id = routine_id and r.owner_id = auth.uid()));

-- ============================================================
-- 20270102000001_downloads.sql
-- ============================================================
-- Public downloads: the Android app (APK) and latest.json, which CI uploads with the service role
-- and anyone can read. Nothing personal is ever stored here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('downloads', 'downloads', true, 104857600, array['application/vnd.android.package-archive', 'application/json'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ============================================================
-- 20270103000001_admin.sql
-- ============================================================
-- Admin basics. last_seen_on: the day someone last opened the app (for "active users"; one write a
-- day at most). notification_prefs.news: opt out of announcements. announcements: short messages
-- from the app's admins, shown as a banner and (optionally) sent as a push. Written only with the
-- service role (the admin page checks ADMIN_EMAILS first); everyone signed in can read them.
alter table public.profiles add column if not exists last_seen_on date;
alter table public.notification_prefs add column if not exists news boolean not null default true;

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text check (char_length(body) <= 300),
  url text check (url is null or url ~ '^/[A-Za-z0-9/_?=&#.-]*$'),
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements (created_at desc);
alter table public.announcements enable row level security;
drop policy if exists "announcements: read" on public.announcements;
create policy "announcements: read" on public.announcements for select to authenticated using (true);

-- ============================================================
-- 20270104000001_plus.sql
-- ============================================================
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

-- ============================================================
-- 20270105000001_strangers.sql
-- ============================================================
-- Solo households ("just me for now": no partner prompts) and feedback from inside the app.
alter table public.households add column if not exists solo boolean not null default false;

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  kind text not null check (kind in ('idea', 'problem', 'question', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  path text check (char_length(path) <= 300),
  app_version text check (char_length(app_version) <= 40),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- Anyone signed in can send feedback as themselves; only the admins (service role) read it.
drop policy if exists "feedback: send" on public.feedback;
create policy "feedback: send" on public.feedback for insert to authenticated with check (user_id = auth.uid());
create index if not exists feedback_created on public.feedback (created_at desc);

-- ============================================================
-- 20270106000001_growth.sql
-- ============================================================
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

-- ============================================================
-- 20270107000001_smart_close.sql
-- ============================================================
-- The "close your day" nudge can learn your usual time (on by default; off = always the set time).
alter table public.notification_prefs add column if not exists close_day_smart boolean not null default true;

-- ============================================================
-- 20270108000001_cycle_modes.sql
-- ============================================================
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

-- ============================================================
-- 20270109000001_consent.sql
-- ============================================================
-- Consent (India's DPDP Act): when each person agreed to the terms and privacy policy, and to processing their
-- health data, and which version of the wording they saw. Set by the person themselves on the consent screen.
alter table public.profiles add column if not exists consent_at timestamptz;
alter table public.profiles add column if not exists consent_version text check (char_length(consent_version) <= 20);

-- ============================================================
-- 20270110000001_security.sql
-- ============================================================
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

-- ============================================================
-- 20270111000001_ai_models.sql
-- ============================================================
-- A Gemini model per AI tier (everyday logging, plans and ideas, health reasoning): "auto", "lite", "flash"
-- or "pro". Households on their own key pick for themselves; everyone on the app's key gets the admin's
-- defaults (app_settings.ai_models).
alter table public.households add column if not exists ai_models jsonb check (ai_models is null or jsonb_typeof(ai_models) = 'object');
insert into public.app_settings (key, value) values ('ai_models', '{"everyday": "auto", "planning": "auto", "health": "auto"}') on conflict (key) do nothing;

-- ============================================================
-- 20270112000001_food_catalog.sql
-- ============================================================
-- Daybeat's food list: Indian dishes, snacks, fast food, packaged foods and drinks, built once with AI and
-- cross-checked (ingredients vs a direct estimate, or two independent estimates; macros must add up to the
-- calories; values must be plausible for the category). Only verified or admin-approved items are used.
-- Written only by the server (the admin build); everyone signed in reads the usable ones.
create table if not exists public.food_catalog (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (key ~ '^[a-z0-9_]{2,60}$'),
  name text not null check (char_length(name) between 1 and 120),
  aliases text[] not null default '{}' check (cardinality(aliases) <= 20),
  category text not null check (char_length(category) <= 60),
  brand text check (char_length(brand) <= 60),
  veg boolean,
  serving_label text check (char_length(serving_label) <= 80),
  serving_g numeric(7, 1) check (serving_g > 0 and serving_g <= 2000),
  per100 jsonb check (per100 is null or jsonb_typeof(per100) = 'object'),
  ingredients jsonb check (ingredients is null or jsonb_typeof(ingredients) = 'array'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'flagged', 'approved', 'rejected')),
  checks jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists food_catalog_status on public.food_catalog (status);
alter table public.food_catalog enable row level security;
drop policy if exists "food_catalog: read usable" on public.food_catalog;
create policy "food_catalog: read usable" on public.food_catalog for select to authenticated using (status in ('verified', 'approved'));

-- ============================================================
-- 20270113000001_looks.sql
-- ============================================================
-- A look for the whole app (colours, header emblem, gentle motion), per person. A device can override it
-- (a cookie), so a shared tablet or a work laptop can look different from your phone.
alter table public.profiles
  add column if not exists look text not null default 'classic'
  check (look in ('classic', 'winter', 'strength', 'books', 'garden', 'ocean'));

-- ============================================================
-- 20270114000001_drinks.sql
-- ============================================================
-- Drinks in the private log: what exactly (brand or type), how much, how strong, and the empty calories.
alter table public.private_logs add column if not exists volume_ml numeric(6, 1) check (volume_ml > 0 and volume_ml <= 10000);
alter table public.private_logs add column if not exists abv numeric(4, 1) check (abv >= 0 and abv <= 96);
alter table public.private_logs add column if not exists alcohol_g numeric(6, 1) check (alcohol_g >= 0 and alcohol_g <= 2000);
alter table public.private_logs add column if not exists kcal integer check (kcal >= 0 and kcal <= 20000);
alter table public.private_logs add column if not exists mixer text check (char_length(mixer) <= 20);
-- The detail can now name a brand ("Kingfisher Ultra Witbier"): room for longer names.
alter table public.private_logs drop constraint if exists private_logs_detail_check;
alter table public.private_logs add constraint private_logs_detail_check check (char_length(detail) <= 60);
-- More than 100 standard drinks is a typo (a 3 L tower of strong beer is about 19).
alter table public.private_logs drop constraint if exists private_logs_amount_check;
alter table public.private_logs add constraint private_logs_amount_check check (amount > 0 and amount <= 100);

-- Food shows the private log's drink calories as one "Empty calories" line per day: just a number, no names,
-- kinds or amounts. Anyone who can read this person's food diary gets the number; the rows stay private.
create or replace function public.private_empty_kcal(p_owner uuid, p_from date, p_to date)
returns table (day date, kcal integer)
language sql stable security definer set search_path = public as $$
  select occurred_on, sum(kcal)::integer
  from public.private_logs
  where owner_id = p_owner and kind = 'alcohol' and kcal is not null and occurred_on between p_from and p_to
    and public.has_module_access(p_owner, 'food_diary', 'read')
  group by occurred_on;
$$;
revoke all on function public.private_empty_kcal(uuid, date, date) from public, anon;
grant execute on function public.private_empty_kcal(uuid, date, date) to authenticated;

-- ============================================================
-- 20270115000001_dose_cycles.sql
-- ============================================================
-- A dose that changes on a cycle ("2 tablets for 14 days, then 1 for 14, then again") or a taper that stays on
-- its last step. Steps count from start_date; an amount of 0 is a break. dose_amount stays the first step's.
alter table public.medicines add column if not exists dose_steps jsonb
  check (dose_steps is null or (jsonb_typeof(dose_steps) = 'array' and jsonb_array_length(dose_steps) between 2 and 12));
alter table public.medicines add column if not exists dose_steps_repeat boolean not null default true;

-- How much one dose is on a given day (the cycle's step, else the fixed dose).
create or replace function public.medicine_amount_on(p_med uuid, p_day date)
returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  m record;
  total integer := 0;
  n integer;
  s jsonb;
begin
  select dose_amount, dose_steps, dose_steps_repeat, start_date into m from public.medicines where id = p_med;
  if not found then return 0; end if;
  if m.dose_steps is null or jsonb_array_length(m.dose_steps) < 2 or p_day < m.start_date then return m.dose_amount; end if;
  select coalesce(sum((x->>'days')::integer), 0) into total from jsonb_array_elements(m.dose_steps) x;
  if total <= 0 then return m.dose_amount; end if;
  n := p_day - m.start_date;
  if not m.dose_steps_repeat and n >= total then
    return (m.dose_steps -> (jsonb_array_length(m.dose_steps) - 1) ->> 'amount')::numeric;
  end if;
  n := n % total;
  for s in select x from jsonb_array_elements(m.dose_steps) x loop
    if n < (s->>'days')::integer then return (s->>'amount')::numeric; end if;
    n := n - (s->>'days')::integer;
  end loop;
  return m.dose_amount;
end;
$$;
revoke all on function public.medicine_amount_on(uuid, date) from public, anon, authenticated;

-- Stock goes down by that day's dose (2 tablets in a 2-tablet week, 1 in a 1-tablet week).
create or replace function public.medicine_dose_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta numeric := 0;
  med uuid;
  day date;
begin
  if tg_op = 'INSERT' then
    med := new.medicine_id; day := new.scheduled_date;
    if new.status = 'taken' then delta := -1; end if;
  elsif tg_op = 'DELETE' then
    med := old.medicine_id; day := old.scheduled_date;
    if old.status = 'taken' then delta := 1; end if;
  else
    med := new.medicine_id; day := new.scheduled_date;
    if old.status = 'taken' and new.status <> 'taken' then delta := 1; end if;
    if old.status <> 'taken' and new.status = 'taken' then delta := -1; end if;
  end if;

  if delta <> 0 then
    update public.medicines m
    set stock_count = greatest(0, m.stock_count + delta * public.medicine_amount_on(med, day))
    where m.id = med and m.stock_count is not null;
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.medicine_dose_stock() from public, anon, authenticated;

-- ============================================================
-- 20270116000001_planned_tests.sql
-- ============================================================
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

-- ============================================================
-- 20270117000001_dose_family_alert.sql
-- ============================================================
-- Tell family when a dose is still unmarked an hour (or N minutes) after its time. Off by default; goes only to
-- household members the person already shares Medicines with, and never names the medicine.
alter table public.notification_prefs add column if not exists dose_alert_family boolean not null default false;
alter table public.notification_prefs add column if not exists dose_alert_after smallint not null default 60 check (dose_alert_after between 15 and 240);

-- ============================================================
-- 20270118000001_weekend_times.sql
-- ============================================================
-- Different dose times at weekends (Saturday and Sunday), e.g. 08:00 on weekdays and 09:30 at weekends.
-- Null or empty: the same times every day.
alter table public.medicines add column if not exists weekend_times text[]
  check (weekend_times is null or (cardinality(weekend_times) <= 8 and array_to_string(weekend_times, ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])(,([01][0-9]|2[0-3]):[0-5][0-9])*$'));

-- ============================================================
-- 20270119000001_alarm_handover.sql
-- ============================================================
-- Carer hand-over: while someone is unwell, their medicine alarms also ring on a family member's Android phone
-- (one they share Medicines with, with write access, so Taken logs it for them). Until a date, then it stops.
alter table public.notification_prefs add column if not exists alarm_handover_to uuid references auth.users (id) on delete set null;
alter table public.notification_prefs add column if not exists alarm_handover_until date;

-- ============================================================
-- 20270120000001_supplement_alarm.sql
-- ============================================================
-- Supplements can ring as alarms on Android (when the phone has "Supplements" ticked). On by default for each
-- supplement; turn one off from its ⋯ menu.
alter table public.supplements add column if not exists ring_alarm boolean not null default true;

-- ============================================================
-- 20270121000001_family_watch.sql
-- ============================================================
-- "Alert family" on one item: a medicine, supplement or planned test the owner marks as important also alerts a
-- chosen household member, either ringing with them ('ring_with') or only when it's still not marked `after_min`
-- minutes on ('if_late'). The watcher must share that section with the owner (checked when sending). Only the owner
-- sets these; the watcher can read the ones about them.
create table if not exists public.family_watches (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  watcher_id uuid not null references auth.users (id) on delete cascade,
  item_kind text not null check (item_kind in ('medicine', 'supplement', 'test')),
  item_id uuid not null,
  mode text not null default 'if_late' check (mode in ('ring_with', 'if_late')),
  after_min smallint not null default 30 check (after_min between 5 and 240),
  created_at timestamptz not null default now(),
  unique (item_kind, item_id, watcher_id),
  check (watcher_id <> owner_id)
);
create index if not exists family_watches_owner_idx on public.family_watches (owner_id);
create index if not exists family_watches_watcher_idx on public.family_watches (watcher_id);

alter table public.family_watches enable row level security;
drop policy if exists "family_watches: read" on public.family_watches;
create policy "family_watches: read" on public.family_watches for select to authenticated
  using (owner_id = auth.uid() or watcher_id = auth.uid());
drop policy if exists "family_watches: insert" on public.family_watches;
create policy "family_watches: insert" on public.family_watches for insert to authenticated
  with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "family_watches: update" on public.family_watches;
create policy "family_watches: update" on public.family_watches for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.is_household_member(household_id));
drop policy if exists "family_watches: delete" on public.family_watches;
create policy "family_watches: delete" on public.family_watches for delete to authenticated
  using (owner_id = auth.uid());

-- An item's alerts go when the item does.
create or replace function public.drop_family_watches() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.family_watches where item_id = old.id
    and item_kind = case tg_table_name when 'medicines' then 'medicine' when 'supplements' then 'supplement' else 'test' end;
  return old;
end $$;
drop trigger if exists medicines_drop_watches on public.medicines;
create trigger medicines_drop_watches after delete on public.medicines for each row execute function public.drop_family_watches();
drop trigger if exists supplements_drop_watches on public.supplements;
create trigger supplements_drop_watches after delete on public.supplements for each row execute function public.drop_family_watches();
-- (Planned tests may not exist yet on a database brought up to date with the update file.)
do $$ begin
  if to_regclass('public.planned_tests') is not null then
    drop trigger if exists planned_tests_drop_watches on public.planned_tests;
    create trigger planned_tests_drop_watches after delete on public.planned_tests for each row execute function public.drop_family_watches();
  end if;
end $$;

-- ============================================================
-- 20270122000001_family_watch_self.sql
-- ============================================================
-- "Alert me": someone the owner shares a section with, with edit access, can sign themselves up for the owner's
-- important items in it (a carer looking after a partner's medicines). They can only add or remove themselves;
-- the owner sees these too and can remove them.
create or replace function public.watch_module(kind text) returns text language sql immutable set search_path = '' as $$
  select case kind when 'medicine' then 'medicines' when 'supplement' then 'supplements' else 'medical_records' end
$$;

drop policy if exists "family_watches: insert" on public.family_watches;
create policy "family_watches: insert" on public.family_watches for insert to authenticated
  with check (
    public.is_household_member(household_id)
    and (owner_id = auth.uid() or (watcher_id = auth.uid() and public.has_module_access(owner_id, public.watch_module(item_kind), 'write')))
  );
drop policy if exists "family_watches: update" on public.family_watches;
create policy "family_watches: update" on public.family_watches for update to authenticated
  using (owner_id = auth.uid() or watcher_id = auth.uid())
  with check (
    public.is_household_member(household_id)
    and (owner_id = auth.uid() or (watcher_id = auth.uid() and public.has_module_access(owner_id, public.watch_module(item_kind), 'write')))
  );
drop policy if exists "family_watches: delete" on public.family_watches;
create policy "family_watches: delete" on public.family_watches for delete to authenticated
  using (owner_id = auth.uid() or watcher_id = auth.uid());

-- ============================================================
-- 20270123000001_body_plans.sql
-- ============================================================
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

-- ============================================================
-- 20270124000001_body_plan_meals.sql
-- ============================================================
-- The plan's meals: swaps the person chose, per day and meal ({"2027-01-04": {"lunch": "rajma_chawal"}}), kept a week.
alter table public.body_plans add column if not exists meal_picks jsonb not null default '{}' check (jsonb_typeof(meal_picks) = 'object');

-- ============================================================
-- 20270125000001_body_plan_checkins.sql
-- ============================================================
-- Weekly check-ins of the body plan: what each week's check-in proposed and whether it was applied (with the
-- numbers before, so it can be undone) or dismissed. [{"week": 3, "date": "2027-01-17", "applied": {"kcal": [2050, 2200]}}]
alter table public.body_plans add column if not exists checkins jsonb not null default '[]' check (jsonb_typeof(checkins) = 'array');

-- ============================================================
-- 20270126000001_health_connect_app.sql
-- ============================================================
-- Health Connect read straight from the Daybeat Android app (not only the Drive export): how the last sync came in,
-- which apps wrote the data (e.g. Zepp), and which kinds of data it could read.
alter table public.health_connect_syncs add column if not exists via text check (via in ('drive', 'app'));
alter table public.health_connect_syncs add column if not exists data_sources text[] not null default '{}';
alter table public.health_connect_syncs add column if not exists data_kinds text[] not null default '{}';

-- 20270127000001_steps_target.sql
-- A daily step target of your own (My targets), for when there's no body plan setting one.
alter table public.profiles add column if not exists steps_target integer check (steps_target between 1000 and 50000);

-- 20270128000001_naps.sql
-- Naps from the band, kept apart from the night's sleep (which readiness and "last night" use).
alter table public.wearable_daily add column if not exists nap_minutes smallint check (nap_minutes between 0 and 600);
alter table public.wearable_daily add column if not exists nap_at time;
-- 20270129000001_plan_moves.sql
-- A session moved for one date: { "2027-01-04": 3 } means on that date do the plan's Thursday (Monday = 0).
alter table public.body_plans add column if not exists day_moves jsonb not null default '{}' check (jsonb_typeof(day_moves) = 'object');

-- 20270130000001_body_day_reminders.sql
-- Reminders for the day's planned walks, gym session and bedtime (from the body plan).
alter table public.notification_prefs add column if not exists body_day boolean not null default true;

-- 20270131000001_strength_logged_by.sql
-- Who logged each set, so a partner who logs for you can also undo their own entry (and nothing else).
alter table public.strength_sets add column if not exists logged_by uuid;
alter table public.strength_sets alter column logged_by set default auth.uid();

-- Fixed once written: editing a set never changes who logged it.
create or replace function public.strength_sets_keep_logged_by() returns trigger language plpgsql set search_path = '' as $$
begin
  new.logged_by := old.logged_by;
  return new;
end $$;
drop trigger if exists strength_sets_keep_logged_by on public.strength_sets;
create trigger strength_sets_keep_logged_by before update on public.strength_sets for each row execute function public.strength_sets_keep_logged_by();

-- Added beside "owner delete": a partner may remove only what they themselves logged.
drop policy if exists "strength_sets: delete own entry" on public.strength_sets;
create policy "strength_sets: delete own entry" on public.strength_sets for delete to authenticated
  using (logged_by = auth.uid() and public.has_module_access(owner_id, 'fitness', 'write'));

-- ------------------------------------------------------------ 20270201000001_workout_started_at.sql
-- When a workout happened, so it sits at the right time in the day. Null: worked out from how it was logged.
alter table public.workout_logs add column if not exists started_at timestamptz;

-- ------------------------------------------------------------ 20270202000001_workout_treadmill.sql
-- A treadmill session's segments (minutes, speed, incline) and estimated calories.
alter table public.workout_logs add column if not exists treadmill jsonb check (pg_column_size(treadmill) <= 2000);

-- ------------------------------------------------------------ 20270203000001_food_library.sql
-- Foods imported from public databases, each tagged with where it came from so any one source can be removed.
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

create table if not exists public.food_library (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('indb', 'ifct', 'off')),
  source_id text not null check (char_length(source_id) <= 64),
  name text not null check (char_length(name) between 1 and 160),
  brand text check (char_length(brand) <= 80),
  aliases text not null default '' check (char_length(aliases) <= 500),
  serving_label text check (char_length(serving_label) <= 60),
  serving_g numeric(7, 1) check (serving_g > 0 and serving_g <= 5000),
  per100 jsonb not null check (jsonb_typeof(per100) = 'object'),
  search text generated always as (lower(name || ' ' || coalesce(brand, '') || ' ' || aliases)) stored,
  updated_at timestamptz not null default now(),
  unique (source, source_id)
);
create index if not exists food_library_search on public.food_library using gin (search extensions.gin_trgm_ops);
alter table public.food_library enable row level security;
drop policy if exists "food_library: read" on public.food_library;
create policy "food_library: read" on public.food_library for select to authenticated using (true);
revoke all on public.food_library from anon, authenticated;
grant select on public.food_library to authenticated;
grant all on public.food_library to service_role;

-- How a logged amount was measured ("1½ bhakri"), so it can be changed in the same measures.
alter table public.food_entries add column if not exists measure jsonb check (measure is null or pg_column_size(measure) <= 1500);

-- ------------------------------------------------------------ 20270204000001_diary_options.sql
-- Food diary options: what a person has chosen not to see there.
alter table public.profiles add column if not exists diary_hidden text[] not null default '{}'
  check (diary_hidden <@ array['plan', 'ideas', 'water']::text[]);

-- ------------------------------------------------------------ 20270205000001_day_swaps.sql
-- What someone chose to do on one date instead of their week's plan (another session, their own, cardio, walk, rest).
alter table public.body_plans add column if not exists day_swaps jsonb not null default '{}' check (jsonb_typeof(day_swaps) = 'object');

-- ------------------------------------------------------------ 20270206000001_motivation.sql
-- Motivation: the voice someone picked, why they started, a treat they're working towards, and the lines shown
-- lately (so they aren't repeated). Their own only.
create table if not exists public.motivation (
  owner_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  voice text not null default 'straight' check (voice in ('gentle', 'straight', 'funny', 'numbers')),
  why text check (char_length(why) between 1 and 200),
  why_on date,
  treat_name text check (char_length(treat_name) between 1 and 80),
  treat_goal integer check (treat_goal between 1 and 1000000),
  treat_per integer check (treat_per between 1 and 100000),
  treat_since date,
  seen jsonb not null default '[]' check (jsonb_typeof(seen) = 'array' and pg_column_size(seen) <= 16000)
);
alter table public.motivation enable row level security;
drop policy if exists "motivation: own" on public.motivation;
create policy "motivation: own" on public.motivation for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- One promise a week. A partner sees it (to cheer), only the owner changes it.
create table if not exists public.weekly_promises (
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  kind text not null check (kind in ('walk', 'gym', 'protein', 'custom')),
  title text not null check (char_length(title) between 1 and 80),
  target integer not null check (target between 1 and 7),
  ticks date[] not null default '{}' check (cardinality(ticks) <= 7),
  primary key (owner_id, week_start)
);
alter table public.weekly_promises enable row level security;
drop policy if exists "weekly_promises: read" on public.weekly_promises;
create policy "weekly_promises: read" on public.weekly_promises for select to authenticated
  using (owner_id = auth.uid() or public.shares_household(owner_id));
drop policy if exists "weekly_promises: insert" on public.weekly_promises;
create policy "weekly_promises: insert" on public.weekly_promises for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "weekly_promises: update" on public.weekly_promises;
create policy "weekly_promises: update" on public.weekly_promises for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "weekly_promises: delete" on public.weekly_promises;
create policy "weekly_promises: delete" on public.weekly_promises for delete to authenticated using (owner_id = auth.uid());
