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
