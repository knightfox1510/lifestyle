-- Growth: a trial on new households; referrals give both a month once, never to yourself; emails log is private.
\set ON_ERROR_STOP 1
\o /dev/null
\set a '''9a9a9a9a-0000-0000-0000-0000000000a1'''
\set b '''9a9a9a9a-0000-0000-0000-0000000000b1'''
insert into auth.users (id, email) values (:a, 'ga@example.com'), (:b, 'gb@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :a, false);
select public.create_household('Referrer home') as ha \gset
select set_config('t.ha', :'ha', false);
do $$ begin
  assert (select plus_source from public.households where id = current_setting('t.ha')::uuid) = 'trial', 'new households start a trial';
  assert (select plus_until from public.households where id = current_setting('t.ha')::uuid) > now() + interval '6 days', 'seven days';
  assert (select referral_code from public.households where id = current_setting('t.ha')::uuid) ~ '^[A-Z2-9]{7}$', 'has a code';
  assert public.apply_referral((select referral_code from public.households where id = current_setting('t.ha')::uuid)) = 'self', 'not your own code';
  begin
    update public.households set referral_code = 'MINE123' where id = current_setting('t.ha')::uuid;
    raise exception 'SHOULD_FAIL: owners cannot change their code';
  exception when insufficient_privilege then null; end;
end $$;
select referral_code as code, plus_until as before_a from public.households where id = :'ha' \gset
select set_config('t.code', :'code', false);
select set_config('t.before_a', :'before_a', false);
select set_config('request.jwt.claim.sub', :b, false);
select public.create_household('Friend home') as hb \gset
select set_config('t.hb', :'hb', false);
do $$ begin
  assert public.apply_referral('nope') = 'unknown', 'unknown code';
  assert public.apply_referral(lower(current_setting('t.code'))) = 'ok', 'friend applies the code (any case)';
  assert public.apply_referral(current_setting('t.code')) = 'already', 'only once';
  assert (select plus_until from public.households where id = current_setting('t.hb')::uuid) > now() + interval '36 days', 'friend: trial + 30 days';
  assert (select plus_source from public.households where id = current_setting('t.hb')::uuid) = 'referral', 'friend source';
end $$;
select set_config('request.jwt.claim.sub', '9a9a9a9a-0000-0000-0000-0000000000a1', false);
do $$ begin assert public.referral_count() = 1, 'referrer sees one friend'; end $$;
reset role;
do $$ begin
  assert (select plus_until from public.households where id = current_setting('t.ha')::uuid) >= current_setting('t.before_a')::timestamptz + interval '30 days', 'referrer gets 30 days too';
end $$;
set role authenticated;
do $$ begin
  assert (select count(*) from public.email_log) = 0, 'email log is not readable';
end $$;
reset role;
\o
do $$ begin raise notice 'ALL GROWTH TESTS PASSED'; end $$;
