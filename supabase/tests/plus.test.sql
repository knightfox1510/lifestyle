-- Plus: an owner can't give their household Plus; app settings are read-only from the app.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-0000000000d1'''
insert into auth.users (id, email) values (:e, 'pe@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Plus home') as hid \gset
select set_config('t.hid', :'hid', false);
do $$ begin
  begin
    update public.households set plus_until = now() + interval '1 year' where id = current_setting('t.hid')::uuid;
    raise exception 'SHOULD_FAIL: owners cannot grant themselves Plus';
  exception when insufficient_privilege then null; end;
  update public.households set name = 'Renamed' where id = current_setting('t.hid')::uuid;
  assert (select name from public.households where id = current_setting('t.hid')::uuid) = 'Renamed', 'other changes still work';
  assert (select value from public.app_settings where key = 'ai_access') = '"everyone"'::jsonb, 'everyone reads the setting';
  begin
    update public.app_settings set value = '"plus"' where key = 'ai_access';
    if (select value from public.app_settings where key = 'ai_access') <> '"everyone"'::jsonb then raise exception 'SHOULD_FAIL: users changed app settings'; end if;
  exception when insufficient_privilege then null; end;
end $$;
\o
do $$ begin raise notice 'ALL PLUS TESTS PASSED'; end $$;
