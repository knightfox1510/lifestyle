-- Jar reminders: a day from 1 to 28 and an amount above zero.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e5e5e5e5-0000-0000-0000-000000000093'''

insert into auth.users (id, email) values (:e, 'jr@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Jar home') as hid \gset
insert into public.jars (household_id, scope, name, target, remind_day, remind_amount) values (:'hid', 'personal', 'Trip', 1000, 5, 250);
do $$ begin
  if (select remind_day from public.jars where name = 'Trip') <> 5 then raise exception 'reminder day not saved'; end if;
  begin
    update public.jars set remind_day = 0 where name = 'Trip';
    raise exception 'day 0 was accepted';
  exception when check_violation then null; end;
  begin
    update public.jars set remind_day = 29 where name = 'Trip';
    raise exception 'day 29 was accepted';
  exception when check_violation then null; end;
  begin
    update public.jars set remind_amount = 0 where name = 'Trip';
    raise exception 'amount 0 was accepted';
  exception when check_violation then null; end;
  update public.jars set remind_day = null, remind_amount = null where name = 'Trip';
end $$;
\o
do $$ begin raise notice 'ALL JAR REMINDER TESTS PASSED'; end $$;
