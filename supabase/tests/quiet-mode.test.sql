-- Quiet mode: the owner sets it; the partner can see the dates but not change them; outsiders see nothing.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-0000000000a1'''
\set f '''f2f2f2f2-0000-0000-0000-0000000000a2'''
\set g '''a3a3a3a3-0000-0000-0000-0000000000a3'''

insert into auth.users (id, email) values (:e, 'qe@example.com'), (:f, 'qf@example.com'), (:g, 'qg@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Quiet home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');
select set_config('request.jwt.claim.sub', :g, false);
select public.create_household('Elsewhere');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.quiet_periods (from_date, until_date) values (current_date, current_date + 5);

do $$ begin
  begin
    insert into public.quiet_periods (from_date, until_date) values (current_date, current_date + 90);
    raise exception 'SHOULD_FAIL: a pause over 60 days';
  exception when check_violation then null; end;
end $$;

select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.quiet_periods) = 1, 'partner sees the pause';
  update public.quiet_periods set until_date = from_date;
  assert (select until_date - from_date from public.quiet_periods) = 5, 'partner cannot change it';
  delete from public.quiet_periods;
  assert (select count(*) from public.quiet_periods) = 1, 'partner cannot delete it';
  begin
    insert into public.quiet_periods (owner_id, from_date, until_date) values ('e1e1e1e1-0000-0000-0000-0000000000a1', current_date, current_date);
    raise exception 'SHOULD_FAIL: a pause for someone else';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub', :g, false);
do $$ begin
  assert (select count(*) from public.quiet_periods) = 0, 'outsiders see nothing';
end $$;
\o
do $$ begin raise notice 'ALL QUIET MODE TESTS PASSED'; end $$;
