-- Goals and milestones. E = owner, F = partner (same household), X = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000051'''
\set f '''f2f2f2f2-0000-0000-0000-000000000052'''
\set x '''a3a3a3a3-0000-0000-0000-000000000053'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:x, 'x@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Goals home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

-- New households have the module on.
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  assert exists (select 1 from public.household_modules where module_key = 'goals' and enabled), 'goals is on by default';
end $$;

-- E makes a personal goal with steps, and a shared one.
insert into public.goals (household_id, area, title, due_date) values (:'hid', 'work', 'Lead the Q1 launch', current_date + 90) returning id as pg \gset
select set_config('goals.pg', :'pg', false);
insert into public.goal_milestones (goal_id, title, position) values (:'pg', 'Draft the plan', 0), (:'pg', 'Share it', 1);
insert into public.goals (household_id, area, title, scope) values (:'hid', 'money', 'Rainy-day fund', 'household') returning id as hg \gset
insert into public.goal_milestones (goal_id, title, position) values (:'hg', 'First 50,000', 0);

-- F sees the shared goal but not E's personal one.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.goals) = 1, 'partner sees only the shared goal';
  assert (select title from public.goals) = 'Rainy-day fund', 'it is the shared one';
  assert (select count(*) from public.goal_milestones) = 1, 'and only its steps';
end $$;

-- F can tick the shared goal's step and edit the goal, but can't take it over or delete it.
update public.goal_milestones set done_at = now();
update public.goals set title = 'Rainy-day fund 2027', owner_id = :f where scope = 'household';
do $$ begin
  assert (select count(*) from public.goal_milestones where done_at is not null) = 1, 'partner ticked the shared step';
  assert (select title from public.goals) = 'Rainy-day fund 2027', 'partner edited the shared goal';
  assert (select owner_id from public.goals) = 'e1e1e1e1-0000-0000-0000-000000000051', 'owner never changes';
end $$;
delete from public.goals;
do $$ begin
  assert (select count(*) from public.goals) = 1, 'partner cannot delete a goal they did not make';
end $$;

-- F can't touch E's personal goal: not read, not write, not plant steps on it, not make one as E.
update public.goals set title = 'hijacked';
insert into public.goal_milestones (goal_id, title) select id, 'x' from public.goals where scope = 'household';
do $$ begin
  insert into public.goal_milestones (goal_id, title) values ('00000000-0000-0000-0000-000000000000', 'x');
  raise exception 'SHOULD_FAIL: step on a goal that is not there';
exception when foreign_key_violation or insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.goal_milestones (goal_id, title) values (current_setting('goals.pg')::uuid, 'sneaky');
  raise exception 'SHOULD_FAIL: a step on a goal I cannot see';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.goals (owner_id, household_id, area, title) values ('e1e1e1e1-0000-0000-0000-000000000051', (select id from public.households limit 1), 'joy', 'as E');
  raise exception 'SHOULD_FAIL: a goal in someone else''s name';
exception when insufficient_privilege then null;
end $$;

-- E shares the module read-only with F: F now sees the personal goal, still can't change it.
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  assert (select title from public.goals where scope = 'personal') = 'Lead the Q1 launch', 'personal goal untouched';
  assert (select count(*) from public.goal_milestones where goal_id = (select id from public.goals where scope = 'personal')) = 2, 'steps untouched';
end $$;
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'goals', 'read');
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.goals) = 2, 'with a read share the partner sees both';
end $$;
update public.goal_milestones set done_at = now() where goal_id = (select id from public.goals where scope = 'personal');
do $$ begin
  assert (select count(*) from public.goal_milestones where done_at is not null) = 1, 'read share cannot tick the personal goal steps';
end $$;
-- Write share: can.
select set_config('request.jwt.claim.sub', :e, false);
update public.module_shares set level = 'write' where owner_id = :e and grantee_id = :f;
select set_config('request.jwt.claim.sub', :f, false);
update public.goal_milestones set done_at = now() where goal_id = (select id from public.goals where scope = 'personal');
do $$ begin
  assert (select count(*) from public.goal_milestones where done_at is not null) = 3, 'write share can tick';
end $$;

-- A stranger sees nothing and can't add to anyone's goal.
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.goals) = 0, 'a stranger sees no goals';
  assert (select count(*) from public.goal_milestones) = 0, 'or steps';
end $$;
update public.goals set title = 'nope';
delete from public.goal_milestones;

-- Rules on the data itself.
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  insert into public.goals (household_id, area, title) values ((select id from public.households limit 1), 'hobby', 'x');
  raise exception 'SHOULD_FAIL: unknown area';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.goals (household_id, area, title, start_date, due_date) values ((select id from public.households limit 1), 'work', 'x', '2027-02-01', '2027-01-01');
  raise exception 'SHOULD_FAIL: finish before start';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.goals (household_id, area, title) values ((select id from public.households limit 1), 'work', '');
  raise exception 'SHOULD_FAIL: empty title';
exception when check_violation then null;
end $$;

-- Deleting a goal removes its steps; only the owner can.
delete from public.goals where scope = 'personal';
do $$ begin
  assert (select count(*) from public.goals) = 1, 'owner deleted their goal';
  assert (select count(*) from public.goal_milestones) = 2, 'its steps went with it (the shared goal keeps its two)';
end $$;
