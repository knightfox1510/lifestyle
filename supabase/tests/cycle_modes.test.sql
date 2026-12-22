-- Cycle modes: only you set yours; a pregnant mode needs a due date; a partner without cycle access can't read it.
\set ON_ERROR_STOP 1
\o /dev/null
\set a '''c7c7c7c7-0000-0000-0000-0000000000a1'''
\set b '''c7c7c7c7-0000-0000-0000-0000000000b1'''
insert into auth.users (id, email) values (:a, 'ca@example.com'), (:b, 'cb@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :a, false);
select public.create_household('Cycle home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('t.a', :a, false);
do $$ begin
  begin
    insert into public.cycle_settings (mode) values ('pregnant');
    raise exception 'SHOULD_FAIL: pregnant needs a due date';
  exception when check_violation then null; end;
  insert into public.cycle_settings (mode, due_date) values ('pregnant', '2027-06-01');
  assert (select mode from public.cycle_settings) = 'pregnant', 'saved';
end $$;
select set_config('request.jwt.claim.sub', :b, false);
select public.accept_invite(:'code');
do $$ begin
  assert (select count(*) from public.cycle_settings) = 0, 'partner without sharing sees nothing';
  begin
    insert into public.cycle_settings (owner_id, mode) values (current_setting('t.a')::uuid, 'periods');
    raise exception 'SHOULD_FAIL: wrote someone else''s mode';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
\o
do $$ begin raise notice 'ALL CYCLE MODE TESTS PASSED'; end $$;
