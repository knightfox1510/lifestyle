-- Journal entries and weekly reflections. E = owner, F = partner, X = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000071'''
\set f '''f2f2f2f2-0000-0000-0000-000000000072'''
\set x '''a3a3a3a3-0000-0000-0000-000000000073'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:x, 'x@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Journal home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.journal_entries (entry_date, body, mood) values (current_date, 'A good, slow day.', 4);
insert into public.journal_entries (entry_date, mood) values (current_date - 1, 2);
insert into public.weekly_reflections (week_start, win, next_focus) values (date_trunc('week', current_date)::date, 'Finished the draft', 'Start the launch plan');
do $$ begin
  assert (select count(*) from public.journal_entries) = 2, 'owner has both entries';
  assert (select count(*) from public.module_shares) = 0, 'nothing is shared by default';
end $$;

-- One entry per day; an entry needs words or a mood; weeks start on a Monday.
do $$ begin
  begin insert into public.journal_entries (entry_date, body) values (current_date, 'again'); raise exception 'SHOULD_FAIL: second entry for the day';
  exception when unique_violation then null; end;
  begin insert into public.journal_entries (entry_date) values (current_date - 5); raise exception 'SHOULD_FAIL: empty entry';
  exception when check_violation then null; end;
  begin insert into public.journal_entries (entry_date, mood) values (current_date - 6, 6); raise exception 'SHOULD_FAIL: mood 6';
  exception when check_violation then null; end;
  begin insert into public.weekly_reflections (week_start) values (date_trunc('week', current_date)::date + 2); raise exception 'SHOULD_FAIL: not a Monday';
  exception when check_violation then null; end;
end $$;

-- The partner sees nothing, and can't change or plant anything.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.journal_entries) = 0, 'partner sees no journal';
  assert (select count(*) from public.weekly_reflections) = 0, 'or reflections';
end $$;
update public.journal_entries set body = 'hijacked';
delete from public.journal_entries;
delete from public.weekly_reflections;
do $$ begin
  begin
    insert into public.journal_entries (owner_id, entry_date, body) values ('e1e1e1e1-0000-0000-0000-000000000071', current_date - 9, 'planted');
    raise exception 'SHOULD_FAIL: an entry in E''s name';
  exception when insufficient_privilege then null; end;
end $$;

-- A share lets the partner read, even at write level they can't change anything.
select set_config('request.jwt.claim.sub', :e, false);
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'journal', 'write'), (:e, :f, 'goals', 'write');
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.journal_entries) = 2, 'shared journal is readable';
  assert (select count(*) from public.weekly_reflections) = 1, 'shared reflections are readable';
end $$;
update public.journal_entries set body = 'hijacked';
update public.weekly_reflections set win = 'hijacked';
delete from public.journal_entries;
do $$ begin
  assert (select count(*) from public.journal_entries where body = 'hijacked') = 0, 'a write share still cannot edit the journal';
  assert (select count(*) from public.weekly_reflections where win = 'hijacked') = 0, 'or the reflection';
  assert (select count(*) from public.journal_entries) = 2, 'or delete';
  begin insert into public.journal_entries (owner_id, entry_date, body) values ('e1e1e1e1-0000-0000-0000-000000000071', current_date - 9, 'x'); raise exception 'SHOULD_FAIL: write share inserts';
  exception when insufficient_privilege then null; end;
end $$;

-- A stranger sees nothing.
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.journal_entries) = 0 and (select count(*) from public.weekly_reflections) = 0, 'stranger sees nothing';
end $$;

-- The owner can edit and delete their own.
select set_config('request.jwt.claim.sub', :e, false);
update public.journal_entries set body = 'Edited' where entry_date = current_date;
delete from public.journal_entries where entry_date = current_date - 1;
do $$ begin
  assert (select body from public.journal_entries) = 'Edited', 'owner edits';
  assert (select count(*) from public.journal_entries) = 1, 'owner deletes';
end $$;

-- Switched on by default for new households.
do $$ begin
  assert (select count(*) from public.household_modules where module_key = 'journal' and enabled) = 1, 'journal is on for the new household';
  raise notice 'ALL JOURNAL & REVIEW TESTS PASSED';
end $$;
