-- Strength sets. E = owner, F = partner (same household), X = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000095'''
\set f '''f2f2f2f2-0000-0000-0000-000000000096'''
\set x '''a3a3a3a3-0000-0000-0000-000000000097'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:x, 'x@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Lift home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');
select set_config('request.jwt.claim.sub', :x, false);
select public.create_household('Other home');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.strength_sets (household_id, performed_on, exercise, muscle, weight_kg, reps) values (:'hid', current_date, 'Deadlift', 'hamstrings', 120, 5);
select set_config('t.hid', :'hid', false);

do $$ begin
  assert (select count(*) from public.strength_sets) = 1, 'owner sees the set';
  begin
    insert into public.strength_sets (household_id, performed_on, exercise, muscle, reps) values (current_setting('t.hid')::uuid, current_date, 'Curl', 'wings', 10);
    raise exception 'SHOULD_FAIL: an unknown muscle';
  exception when check_violation then null; end;
  begin
    insert into public.strength_sets (household_id, performed_on, exercise, muscle, reps) values (current_setting('t.hid')::uuid, current_date, 'Curl', 'biceps', 0);
    raise exception 'SHOULD_FAIL: zero reps';
  exception when check_violation then null; end;
end $$;

-- Fitness isn't shared with the partner yet: they see nothing.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin assert (select count(*) from public.strength_sets) = 0, 'partner sees nothing unshared'; end $$;

-- A stranger sees nothing and can't add to the household.
select set_config('request.jwt.claim.sub', :x, false);
do $$ begin
  assert (select count(*) from public.strength_sets) = 0, 'stranger sees nothing';
  begin
    insert into public.strength_sets (household_id, performed_on, exercise, muscle, reps) values (current_setting('t.hid')::uuid, current_date, 'Curl', 'biceps', 10);
    raise exception 'SHOULD_FAIL: stranger insert';
  exception when insufficient_privilege then null; end;
end $$;
\o
do $$ begin raise notice 'ALL STRENGTH SET TESTS PASSED'; end $$;
