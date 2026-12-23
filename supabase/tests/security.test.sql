-- Security review: signed-out callers can't use helper functions; invite guesses are capped; codes avoid look-alikes;
-- meal photos follow food-diary sharing.
\set ON_ERROR_STOP 1
\o /dev/null
\set a '''5e5e5e5e-0000-0000-0000-0000000000a1'''
\set b '''5e5e5e5e-0000-0000-0000-0000000000b1'''
\set c '''5e5e5e5e-0000-0000-0000-0000000000c1'''
insert into auth.users (id, email) values (:a, 'sa@example.com'), (:b, 'sb@example.com'), (:c, 'sc@example.com');
set role anon;
do $$ begin
  begin
    perform public.is_household_member('5e5e5e5e-0000-0000-0000-0000000000a1');
    raise exception 'SHOULD_FAIL: anon called a helper';
  exception when insufficient_privilege then null; end;
  begin
    perform public.accept_invite('ABCDEFGH');
    raise exception 'SHOULD_FAIL: anon accepted an invite';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :a, false);
select public.create_household('Secure home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('t.code', :'code', false);
insert into storage.objects (bucket_id, name, owner) values ('food-photos', :a || '/meal.jpg', :a);
do $$ begin
  assert current_setting('t.code') ~ '^[A-HJ-NP-Z2-9]{8}$', 'codes avoid 0, O, 1 and I';
end $$;
-- B guesses wrong ten times, then even the right code is refused for the hour.
select set_config('request.jwt.claim.sub', :b, false);
do $$ begin
  for i in 1..10 loop
    assert public.accept_invite('WRONG' || i) is null, 'unknown code returns null';
  end loop;
  begin
    perform public.accept_invite(current_setting('t.code'));
    raise exception 'SHOULD_FAIL: guessed past the limit';
  exception when raise_exception then
    if sqlerrm not like '%too many%' then raise; end if;
  end;
end $$;
-- C joins with the right code, but without food-diary sharing can't see A's meal photos.
select set_config('request.jwt.claim.sub', :c, false);
do $$ begin
  assert public.accept_invite(current_setting('t.code')) is not null, 'right code joins';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.invite_attempts) = 10, 'wrong guesses were recorded';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :c, false);
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'food-photos') = 0, 'household member without sharing sees no meal photos';
end $$;
select set_config('request.jwt.claim.sub', :a, false);
do $$ begin
  assert (select count(*) from storage.objects where bucket_id = 'food-photos') = 1, 'owner sees their own';
end $$;
reset role;
\o
do $$ begin raise notice 'ALL SECURITY TESTS PASSED'; end $$;
