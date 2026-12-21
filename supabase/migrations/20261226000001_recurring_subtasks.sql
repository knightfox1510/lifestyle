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
