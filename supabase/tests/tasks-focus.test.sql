-- Tasks and focus sessions. E = owner, F = partner (same household), X = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000061'''
\set f '''f2f2f2f2-0000-0000-0000-000000000062'''
\set x '''a3a3a3a3-0000-0000-0000-000000000063'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:x, 'x@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Tasks home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.goals (household_id, area, title) values (:'hid', 'work', 'Q1 launch') returning id as g \gset
insert into public.tasks (household_id, goal_id, title, est_minutes, planned_date, planned_start) values (:'hid', :'g', 'Proposal draft', 50, current_date, '10:00') returning id as t \gset
insert into public.focus_sessions (household_id, goal_id, task_id, theme, planned_minutes) values (:'hid', :'g', :'t', 'fire', 25) returning id as s \gset
update public.focus_sessions set ended_at = now(), completed = true where id = :'s';
do $$ begin
  assert (select count(*) from public.tasks) = 1 and (select count(*) from public.focus_sessions where completed) = 1, 'owner has them';
end $$;

-- A partner sees neither without a share, and can't write either.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'partner sees no tasks';
  assert (select count(*) from public.focus_sessions) = 0, 'or sessions';
end $$;
update public.tasks set title = 'hijacked';
delete from public.tasks;
delete from public.focus_sessions;
do $$ begin
  insert into public.tasks (owner_id, household_id, title) values ('e1e1e1e1-0000-0000-0000-000000000061', (select id from public.households limit 1), 'planted');
  raise exception 'SHOULD_FAIL: a task in E''s name';
exception when insufficient_privilege then null;
end $$;

-- Read share: partner sees, can't change. Write share: can change tasks, never sessions.
select set_config('request.jwt.claim.sub', :e, false);
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'goals', 'read');
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.tasks) = 1 and (select count(*) from public.focus_sessions) = 1, 'read share sees both';
end $$;
update public.tasks set done_at = now();
do $$ begin
  assert (select count(*) from public.tasks where done_at is not null) = 0, 'read share cannot tick';
end $$;
select set_config('request.jwt.claim.sub', :e, false);
update public.module_shares set level = 'write' where owner_id = :e and grantee_id = :f;
select set_config('request.jwt.claim.sub', :f, false);
update public.tasks set done_at = now();
update public.focus_sessions set completed = false;
delete from public.focus_sessions;
do $$ begin
  assert (select count(*) from public.tasks where done_at is not null) = 1, 'write share can tick a task';
  assert (select count(*) from public.focus_sessions where completed) = 1, 'but never edits or deletes sessions';
end $$;

-- A stranger sees nothing; nobody links a goal they cannot see.
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.tasks) = 0 and (select count(*) from public.focus_sessions) = 0, 'stranger sees nothing';
end $$;
select set_config('request.jwt.claim.sub', :f, false);
select set_config('request.jwt.claim.sub', :e, false);
delete from public.module_shares;
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  insert into public.tasks (household_id, goal_id, title) values ((select id from public.households limit 1), (select id from public.goals limit 1), 'x');
exception when others then null;
end $$;
do $$ begin
  assert (select count(*) from public.goals) = 0, 'partner cannot see the personal goal';
end $$;

-- Data rules.
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  insert into public.tasks (household_id, title, est_minutes) values ((select id from public.households limit 1), 'x', 2);
  raise exception 'SHOULD_FAIL: too short';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.tasks (household_id, title, planned_start) values ((select id from public.households limit 1), 'x', '09:00');
  raise exception 'SHOULD_FAIL: time without a day';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.focus_sessions (household_id, theme, planned_minutes) values ((select id from public.households limit 1), 'garden', 25);
  raise exception 'SHOULD_FAIL: unknown theme';
exception when check_violation then null;
end $$;

-- Deleting a goal keeps its tasks and sessions (unlinked); deleting a task keeps sessions.
delete from public.goals;
do $$ begin
  assert (select count(*) from public.tasks where goal_id is null) = 1, 'task survives its goal';
  assert (select count(*) from public.focus_sessions where goal_id is null) = 1, 'session survives its goal';
end $$;
delete from public.tasks;
do $$ begin
  assert (select count(*) from public.focus_sessions where task_id is null) = 1, 'session survives its task';
end $$;

do $$ begin raise notice 'ALL TASKS & FOCUS TESTS PASSED'; end $$;
