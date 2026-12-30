-- Motivation: your why and voice are yours alone; a partner sees your promise but can't change it; outsiders see neither.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-00000000d071'''
\set f '''f2f2f2f2-0000-0000-0000-00000000d072'''
\set g '''a3a3a3a3-0000-0000-0000-00000000d073'''

insert into auth.users (id, email) values (:e, 'me@example.com'), (:f, 'mf@example.com'), (:g, 'mg@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Motivation home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');
select set_config('request.jwt.claim.sub', :g, false);
select public.create_household('Elsewhere again');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.motivation (why) values ('To keep up with the kids');
insert into public.weekly_promises (week_start, kind, title, target) values (current_date, 'walk', 'Walk after dinner', 4);

select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.motivation) = 0, 'a partner does not see your why';
  assert (select count(*) from public.weekly_promises) = 1, 'a partner sees your promise';
  update public.weekly_promises set target = 1;
  assert (select target from public.weekly_promises) = 4, 'but cannot change it';
  delete from public.weekly_promises;
  assert (select count(*) from public.weekly_promises) = 1, 'or delete it';
  begin
    insert into public.weekly_promises (owner_id, week_start, kind, title, target) values ('e1e1e1e1-0000-0000-0000-00000000d071', current_date + 7, 'gym', 'x', 1);
    raise exception 'SHOULD_FAIL: a promise made for someone else';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub', :g, false);
do $$ begin
  assert (select count(*) from public.weekly_promises) = 0 and (select count(*) from public.motivation) = 0, 'outsiders see nothing';
end $$;
\o
do $$ begin raise notice 'ALL MOTIVATION TESTS PASSED'; end $$;
