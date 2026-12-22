-- Announcements: anyone signed in reads them, nobody writes them from the app (service role only).
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-0000000000c1'''
insert into auth.users (id, email) values (:e, 'ae@example.com');
insert into public.announcements (title, body, url) values ('Hello', 'Welcome', '/');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  assert (select count(*) from public.announcements) = 1, 'signed in users read announcements';
  begin
    insert into public.announcements (title) values ('Spam');
    raise exception 'SHOULD_FAIL: users cannot post announcements';
  exception when insufficient_privilege then null; end;
  update public.announcements set title = 'Hacked';
  assert (select title from public.announcements) = 'Hello', 'users cannot change them';
end $$;
\o
do $$ begin raise notice 'ALL ADMIN TESTS PASSED'; end $$;
