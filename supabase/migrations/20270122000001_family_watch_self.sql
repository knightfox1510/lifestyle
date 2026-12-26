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
