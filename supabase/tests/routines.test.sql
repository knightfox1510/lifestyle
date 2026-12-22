-- Routines: owner only, even for a partner with everything shared.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-0000000000b1'''
\set f '''f2f2f2f2-0000-0000-0000-0000000000b2'''

insert into auth.users (id, email) values (:e, 're@example.com'), (:f, 'rf@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Routine home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.routines (household_id, name, part, steps) values (:'hid', 'Morning', 'morning', '[{"key":"w","kind":"water","label":"Water","ml":500}]') returning id as rid \gset
insert into public.routine_runs (routine_id, run_date, done) values (:'rid', current_date, '{w}');
select set_config('t.rid', :'rid', false);
select set_config('t.hid', :'hid', false);

do $$ begin
  assert (select count(*) from public.routines) = 1, 'owner sees the routine';
  assert (select done from public.routine_runs) = '{w}', 'owner sees the run';
  begin
    insert into public.routines (household_id, name, steps) values (current_setting('t.hid')::uuid, 'Big', (select jsonb_agg(jsonb_build_object('key', g::text)) from generate_series(1, 13) g));
    raise exception 'SHOULD_FAIL: more than 12 steps';
  exception when check_violation then null; end;
end $$;

select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.routines) = 0, 'partner cannot see it';
  assert (select count(*) from public.routine_runs) = 0, 'partner cannot see runs';
  begin
    insert into public.routine_runs (routine_id, run_date, done) values (current_setting('t.rid')::uuid, current_date - 1, '{w}');
    raise exception 'SHOULD_FAIL: a run on someone else''s routine';
  exception when insufficient_privilege then null; end;
end $$;
\o
do $$ begin raise notice 'ALL ROUTINES TESTS PASSED'; end $$;
