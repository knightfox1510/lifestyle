-- Jars, library and chores. E = owner, F = partner (same household), X = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000081'''
\set f '''f2f2f2f2-0000-0000-0000-000000000082'''
\set x '''a3a3a3a3-0000-0000-0000-000000000083'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:x, 'x@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Money home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');
select set_config('request.jwt.claim.sub', :x, false);
select public.create_household('Stranger home') as xhid \gset

-- ============================================================== jars ==
select set_config('request.jwt.claim.sub', :e, false);
insert into public.jars (household_id, scope, name, target) values (:'hid', 'personal', 'New laptop', 90000) returning id as pj \gset
insert into public.jars (household_id, scope, name, target, target_date) values (:'hid', 'household', 'Rainy-day fund', 300000, current_date + 365) returning id as hj \gset
insert into public.jar_entries (jar_id, amount, note) values (:'pj', 10000, 'first'), (:'pj', -2500, 'oops'), (:'hj', 50000, null);
select set_config('t.pj', :'pj', false), set_config('t.hid', :'hid', false);
do $$ begin
  assert (select sum(amount) from public.jar_entries where jar_id = (select id from public.jars where name = 'New laptop')) = 7500, 'ledger adds up';
end $$;

-- A partner sees the shared jar only, can top it up, can't take it over or delete it.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.jars) = 1 and (select name from public.jars) = 'Rainy-day fund', 'partner sees the shared jar only';
  assert (select count(*) from public.jar_entries) = 1, 'and only its entries';
end $$;
insert into public.jar_entries (jar_id, amount, note) select id, 20000, 'from F' from public.jars where scope = 'household';
update public.jars set owner_id = auth.uid(), name = 'Emergency fund' where scope = 'household';
delete from public.jars;
do $$ begin
  assert (select count(*) from public.jar_entries where jar_id = (select id from public.jars where scope = 'household')) = 2, 'partner can add to a shared jar';
  assert (select owner_id from public.jars) = 'e1e1e1e1-0000-0000-0000-000000000081', 'ownership never moves';
  assert (select name from public.jars) = 'Emergency fund', 'but a shared jar can be renamed by either';
  assert (select count(*) from public.jars where scope = 'personal') = 0, 'the personal jar is hidden';
  begin
    insert into public.jar_entries (jar_id, amount) values (current_setting('t.pj')::uuid, 5);
    raise exception 'SHOULD_FAIL: an entry in a jar F cannot see';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  begin insert into public.jar_entries (jar_id, amount) values ((select id from public.jars where name = 'New laptop'), 0); raise exception 'SHOULD_FAIL: zero amount';
  exception when check_violation then null; end;
  begin insert into public.jars (household_id, name, target) values ((select household_id from public.jars limit 1), 'Bad', 0); raise exception 'SHOULD_FAIL: zero target';
  exception when check_violation then null; end;
  begin insert into public.jars (household_id, name, target, currency) values ((select household_id from public.jars limit 1), 'Bad', 10, 'rupees'); raise exception 'SHOULD_FAIL: bad currency';
  exception when check_violation then null; end;
end $$;

-- A write share on the personal jar lets F add and remove entries, still not delete the jar.
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'jars', 'write');
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.jars) = 2, 'write share sees both jars';
end $$;
insert into public.jar_entries (jar_id, amount, note) select id, 1000, 'shared in' from public.jars where name = 'New laptop';
delete from public.jars;
do $$ begin
  assert (select count(*) from public.jars) = 2, 'a share never allows deleting the jar';
  assert (select count(*) from public.jar_entries where note = 'shared in') = 1, 'but allows adding entries';
end $$;

-- A stranger sees nothing and can't add to a jar they can't see.
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.jars) = 0 and (select count(*) from public.jar_entries) = 0, 'stranger sees nothing';
end $$;
do $$ begin
  begin
    insert into public.jar_entries (jar_id, amount) values (current_setting('t.pj')::uuid, 1);
    raise exception 'SHOULD_FAIL: a stranger adding to a jar';
  exception when insufficient_privilege then null; end;
end $$;

-- Deleting a jar removes its entries; deleting a goal only unlinks the jar.
select set_config('request.jwt.claim.sub', :e, false);
insert into public.goals (household_id, area, title) values (:'hid', 'money', 'Buy a laptop') returning id as g \gset
update public.jars set goal_id = :'g' where name = 'New laptop';
delete from public.goals where id = :'g';
do $$ begin
  assert (select goal_id from public.jars where name = 'New laptop') is null, 'goal delete unlinks the jar';
end $$;
delete from public.jars where name = 'New laptop';
do $$ begin
  assert (select count(*) from public.jar_entries where note in ('first', 'oops', 'shared in')) = 0, 'jar delete removes its entries';
end $$;

-- ============================================================ library ==
insert into public.library_items (household_id, title, author, status, total_pages, current_page, started_on) values (:'hid', 'Deep Work', 'Cal Newport', 'reading', 300, 120, current_date - 10) returning id as b \gset
do $$ begin
  begin insert into public.library_items (household_id, title, total_pages, current_page) values ((select household_id from public.library_items limit 1), 'Bad', 100, 101); raise exception 'SHOULD_FAIL: page beyond the end';
  exception when check_violation then null; end;
  begin insert into public.library_items (household_id, title, rating) values ((select household_id from public.library_items limit 1), 'Bad', 6); raise exception 'SHOULD_FAIL: rating 6';
  exception when check_violation then null; end;
  begin insert into public.library_items (household_id, title, kind) values ((select household_id from public.library_items limit 1), 'Bad', 'film'); raise exception 'SHOULD_FAIL: kind';
  exception when check_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.library_items) = 0, 'partner sees no library without a share';
end $$;
select set_config('request.jwt.claim.sub', :e, false);
delete from public.module_shares where module_key = 'jars';
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'library', 'read');
select set_config('request.jwt.claim.sub', :f, false);
update public.library_items set current_page = 200;
delete from public.library_items;
do $$ begin
  assert (select count(*) from public.library_items) = 1, 'read share sees it';
  assert (select current_page from public.library_items) = 120, 'but can neither edit nor delete';
end $$;
select set_config('request.jwt.claim.sub', :e, false);
update public.module_shares set level = 'write' where module_key = 'library';
select set_config('request.jwt.claim.sub', :f, false);
update public.library_items set current_page = 200;
delete from public.library_items;
do $$ begin
  assert (select current_page from public.library_items) = 200, 'write share can log progress';
  assert (select count(*) from public.library_items) = 1, 'but never delete';
end $$;
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.library_items) = 0, 'stranger sees nothing';
end $$;

-- ============================================================= chores ==
select set_config('request.jwt.claim.sub', :e, false);
insert into public.chores (household_id, name, every_days, points, assign, assigned_to) values (:'hid', 'Take out the bins', 3, 2, 'alternate', :e) returning id as c \gset
insert into public.chore_log (chore_id, household_id, points) values (:'c', :'hid', 2);
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.chores) = 1 and (select count(*) from public.chore_log) = 1, 'the partner sees chores and the log';
end $$;
insert into public.chore_log (chore_id, household_id, points) values (:'c', :'hid', 2);
update public.chores set assigned_to = auth.uid() where id = :'c';
do $$ begin
  assert (select count(*) from public.chore_log where done_by = 'f2f2f2f2-0000-0000-0000-000000000082') = 1, 'F can log their own';
  assert (select assigned_to from public.chores) = 'f2f2f2f2-0000-0000-0000-000000000082', 'and pass the turn';
  begin insert into public.chore_log (chore_id, household_id, done_by) values ((select id from public.chores), (select household_id from public.chores), 'e1e1e1e1-0000-0000-0000-000000000081'); raise exception 'SHOULD_FAIL: logging as E';
  exception when insufficient_privilege then null; end;
  begin update public.chores set assigned_to = 'a3a3a3a3-0000-0000-0000-000000000083'; raise exception 'SHOULD_FAIL: assigning a stranger';
  exception when others then if sqlerrm like 'SHOULD_FAIL%' then raise; end if; end;
end $$;
-- Undo is for your own entries only.
delete from public.chore_log;
do $$ begin
  assert (select count(*) from public.chore_log) = 1 and (select done_by from public.chore_log) = 'e1e1e1e1-0000-0000-0000-000000000081', 'F could only undo their own entry';
end $$;
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.chores) = 0 and (select count(*) from public.chore_log) = 0, 'stranger sees no chores';
  begin
    insert into public.chores (household_id, name) values (current_setting('t.hid')::uuid, 'planted');
    raise exception 'SHOULD_FAIL: chore in another household';
  exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  begin update public.chores set every_days = 0; raise exception 'SHOULD_FAIL: zero days';
  exception when check_violation then null; end;
end $$;
delete from public.chores;
do $$ begin
  assert (select count(*) from public.chore_log) = 0, 'chore delete removes its log';
  assert (select count(*) from public.household_modules where module_key in ('jars', 'library', 'chores') and enabled) = 3, 'jars, library and chores are on by default';
  raise notice 'ALL MONEY, LIBRARY & CHORES TESTS PASSED';
end $$;
