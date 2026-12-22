-- Feedback: you can send it as yourself, never read anyone's (yours included); solo is a household setting.
\set ON_ERROR_STOP 1
\o /dev/null
\set a '''f1f1f1f1-0000-0000-0000-0000000000a1'''
\set b '''f1f1f1f1-0000-0000-0000-0000000000b1'''
insert into auth.users (id, email) values (:a, 'fa@example.com'), (:b, 'fb@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :a, false);
select public.create_household('Solo home') as hid \gset
select set_config('t.hid', :'hid', false);
select set_config('t.b', :b, false);
do $$ begin
  insert into public.feedback (kind, message, path) values ('idea', 'Dark mode please', '/');
  assert (select count(*) from public.feedback) = 0, 'feedback is write-only from the app';
  begin
    insert into public.feedback (user_id, kind, message) values (current_setting('t.b')::uuid, 'idea', 'pretending');
    raise exception 'SHOULD_FAIL: sent feedback as someone else';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.feedback (kind, message) values ('spam', 'x');
    raise exception 'SHOULD_FAIL: bad kind';
  exception when check_violation then null; end;
  update public.households set solo = true where id = current_setting('t.hid')::uuid;
  assert (select solo from public.households where id = current_setting('t.hid')::uuid), 'owner sets solo';
end $$;
reset role;
do $$ begin assert (select count(*) from public.feedback) = 1, 'one feedback stored'; end $$;
\o
do $$ begin raise notice 'ALL STRANGERS TESTS PASSED'; end $$;
