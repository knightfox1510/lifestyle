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
