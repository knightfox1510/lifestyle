-- Food list: signed-in people read only verified or approved items, and nobody writes from the app.
\set ON_ERROR_STOP 1
\o /dev/null
insert into public.food_catalog (key, name, category, serving_g, per100, status) values
  ('ok_item', 'Verified chips', 'chips', 26, '{"calories": 536}', 'verified'),
  ('ok_item2', 'Approved pizza', 'fast_food', 360, '{"calories": 230}', 'approved'),
  ('flag_item', 'Flagged thing', 'dish', 200, '{"calories": 90}', 'flagged'),
  ('pend_item', 'Pending thing', 'dish', 200, null, 'pending');
\set u '''fc0fc0fc-0000-0000-0000-0000000000a1'''
insert into auth.users (id, email) values (:u, 'fc@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :u, false);
do $$ begin
  assert (select count(*) from public.food_catalog) = 2, 'only verified and approved are visible';
  insert into public.food_catalog (key, name, category, status) values ('sneaky', 'Sneaky', 'dish', 'verified');
  raise exception 'SHOULD_FAIL: wrote to the food list';
exception when insufficient_privilege then null;
end $$;
reset role;
set role anon;
do $$ begin
  assert (select count(*) from public.food_catalog) = 0, 'signed-out visitors see nothing';
exception when insufficient_privilege then null;
end $$;
reset role;
\o
do $$ begin raise notice 'ALL FOOD CATALOG TESTS PASSED'; end $$;
