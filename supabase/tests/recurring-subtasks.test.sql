-- Repeating tasks and subtasks. E = owner, F = partner (same household).
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000091'''
\set f '''f2f2f2f2-0000-0000-0000-000000000092'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Repeat home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.tasks (household_id, title, repeat) values (:'hid', 'Weekly review', 'weekly') returning id as p \gset
insert into public.tasks (household_id, title, parent_id) values (:'hid', 'Gather notes', :'p') returning id as c \gset
select set_config('t.p', :'p', false), set_config('t.c', :'c', false), set_config('t.hid', :'hid', false);

do $$ begin
  assert (select repeat from public.tasks where id = current_setting('t.p')::uuid) = 'weekly', 'repeat saved';
  assert (select parent_id from public.tasks where id = current_setting('t.c')::uuid) = current_setting('t.p')::uuid, 'subtask linked';
end $$;

-- A repeat value outside the list is refused.
do $$ begin
  insert into public.tasks (household_id, title, repeat) values (current_setting('t.hid')::uuid, 'bad', 'hourly');
  raise exception 'SHOULD_FAIL: an unknown repeat';
exception when check_violation then null;
end $$;

-- One level only: a subtask cannot have subtasks.
do $$ begin
  insert into public.tasks (household_id, title, parent_id) values (current_setting('t.hid')::uuid, 'too deep', current_setting('t.c')::uuid);
  raise exception 'SHOULD_FAIL: a grandchild';
exception when raise_exception then
  assert sqlerrm like '%one level%', 'one-level message: ' || sqlerrm;
end $$;

-- A task that has subtasks cannot become a subtask.
insert into public.tasks (household_id, title) values (:'hid', 'Other') returning id as o \gset
select set_config('t.o', :'o', false);
insert into public.tasks (household_id, title) values (:'hid', 'Plain parent') returning id as pp \gset
insert into public.tasks (household_id, title, parent_id) values (:'hid', 'Its child', :'pp');
select set_config('t.pp', :'pp', false);
do $$ begin
  update public.tasks set parent_id = current_setting('t.o')::uuid where id = current_setting('t.pp')::uuid;
  raise exception 'SHOULD_FAIL: a parent turned into a child';
exception when raise_exception then
  assert sqlerrm like '%cannot become a subtask%', 'parent-to-child message: ' || sqlerrm;
end $$;

-- A subtask cannot repeat.
do $$ begin
  update public.tasks set repeat = 'daily' where id = current_setting('t.c')::uuid;
  raise exception 'SHOULD_FAIL: a repeating subtask';
exception when raise_exception then
  assert sqlerrm like '%cannot repeat%', 'repeat message: ' || sqlerrm;
end $$;

-- Deleting a task deletes its subtasks.
delete from public.tasks where id = current_setting('t.p')::uuid;
do $$ begin
  assert not exists (select 1 from public.tasks where id = current_setting('t.c')::uuid), 'subtask goes with its task';
  assert exists (select 1 from public.tasks where id = current_setting('t.o')::uuid), 'other tasks stay';
end $$;

-- The partner, with no share, sees none of it and cannot hang a subtask on E's task.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'partner sees no tasks';
  insert into public.tasks (owner_id, household_id, title, parent_id) values (current_setting('t.o')::uuid, current_setting('t.hid')::uuid, 'planted', current_setting('t.o')::uuid);
  raise exception 'SHOULD_FAIL: a subtask on someone else''s task';
exception when insufficient_privilege or foreign_key_violation or raise_exception then
  assert sqlerrm not like 'SHOULD_FAIL%', sqlerrm;
end $$;

do $$ begin raise notice 'ALL RECURRING & SUBTASK TESTS PASSED'; end $$;
