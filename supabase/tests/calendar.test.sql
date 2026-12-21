-- Work calendar feed. E = owner, F = partner (same household).
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000041'''
\set f '''f2f2f2f2-0000-0000-0000-000000000042'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Cal home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
insert into public.calendar_feeds (url_enc) values ('v1.aaaaaaaaaaaa.bbbbbbbbbbbb.cccccccccccccccc');
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.calendar_feeds) = 0, 'a partner never sees my calendar link';
end $$;
-- A partner can't read, replace or delete it, nor plant one for me.
update public.calendar_feeds set url_enc = 'v1.hijacked.hijacked.hijacked-hijacked';
delete from public.calendar_feeds;
do $$ begin
  insert into public.calendar_feeds (user_id, url_enc) values ('e1e1e1e1-0000-0000-0000-000000000041', 'v1.aaaaaaaaaaaa.bbbbbbbbbbbb.cccccccccccccccc');
  raise exception 'SHOULD_FAIL: feed for someone else';
exception when insufficient_privilege or unique_violation then null;
end $$;
do $$ begin
  insert into public.calendar_feeds (url_enc) values ('short');
  raise exception 'SHOULD_FAIL: too short';
exception when check_violation then null;
end $$;
-- One feed per person.
insert into public.calendar_feeds (url_enc) values ('v1.ffffffffffff.gggggggggggg.hhhhhhhhhhhhhhhh');
do $$ begin
  insert into public.calendar_feeds (url_enc) values ('v1.ffffffffffff.gggggggggggg.hhhhhhhhhhhhhhhh');
  raise exception 'SHOULD_FAIL: second feed';
exception when unique_violation then null;
end $$;

select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  assert (select url_enc from public.calendar_feeds) like 'v1.aaaa%', 'owner row untouched by the partner';
end $$;
delete from public.calendar_feeds;
do $$ begin
  assert (select count(*) from public.calendar_feeds) = 0, 'owner can disconnect';
end $$;
