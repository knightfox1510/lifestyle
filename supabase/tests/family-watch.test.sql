-- Family alerts on chosen items. E = owner, F = family (same household), G = stranger (another household).
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000741'''
\set f '''f2f2f2f2-0000-0000-0000-000000000742'''
\set g '''a3a3a3a3-0000-0000-0000-000000000743'''

insert into auth.users (id, email) values (:e, 'e41@example.com'), (:f, 'f42@example.com'), (:g, 'g43@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Watch home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');
select set_config('request.jwt.claim.sub', :g, false);
select public.create_household('Other home') as gid \gset

-- The owner alerts F about one of their medicines.
select set_config('request.jwt.claim.sub', :e, false);
insert into public.family_watches (household_id, watcher_id, item_kind, item_id, mode, after_min)
  values (:'hid', 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', gen_random_uuid(), 'if_late', 30);
do $$ begin
  assert (select count(*) from public.family_watches) = 1, 'the owner sees the alert they set';
end $$;

-- The family member sees it, but can't change or remove it, or set one in the owner's name.
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  assert (select count(*) from public.family_watches) = 1, 'the watcher sees alerts about them';
end $$;
-- Without edit access to the owner's medicines, the watcher can't change the alert.
do $$ begin
  update public.family_watches set after_min = 60;
  raise exception 'SHOULD_FAIL: changing it without edit access';
exception when insufficient_privilege then null;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  insert into public.family_watches (owner_id, household_id, watcher_id, item_kind, item_id)
    values ('e1e1e1e1-0000-0000-0000-000000000741', (select household_id from public.household_members limit 1), 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: an alert in someone else''s name';
exception when insufficient_privilege then null;
end $$;

-- "Alert me": F signs up for E's medicine only with edit access to E's medicines.
do $$ begin
  insert into public.family_watches (owner_id, household_id, watcher_id, item_kind, item_id)
    values ('e1e1e1e1-0000-0000-0000-000000000741', (select household_id from public.household_members limit 1), 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: alert me without a share';
exception when insufficient_privilege then null;
end $$;
reset role;
insert into public.module_shares (owner_id, grantee_id, module_key, level) values ('e1e1e1e1-0000-0000-0000-000000000741', 'f2f2f2f2-0000-0000-0000-000000000742', 'medicines', 'read');
set role authenticated;
select set_config('request.jwt.claim.sub', :f, false);
do $$ begin
  insert into public.family_watches (owner_id, household_id, watcher_id, item_kind, item_id)
    values ('e1e1e1e1-0000-0000-0000-000000000741', (select household_id from public.household_members limit 1), 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: alert me with view-only access';
exception when insufficient_privilege then null;
end $$;
reset role;
update public.module_shares set level = 'write' where owner_id = 'e1e1e1e1-0000-0000-0000-000000000741' and grantee_id = 'f2f2f2f2-0000-0000-0000-000000000742';
set role authenticated;
select set_config('request.jwt.claim.sub', :f, false);
insert into public.family_watches (owner_id, household_id, watcher_id, item_kind, item_id)
  values ('e1e1e1e1-0000-0000-0000-000000000741', (select household_id from public.household_members limit 1), 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', 'abababab-0000-0000-0000-000000000745');
do $$ begin
  -- but never for someone else
  insert into public.family_watches (owner_id, household_id, watcher_id, item_kind, item_id)
    values ('e1e1e1e1-0000-0000-0000-000000000741', (select household_id from public.household_members limit 1), 'a3a3a3a3-0000-0000-0000-000000000743', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: alert someone else in the owner''s name';
exception when insufficient_privilege then null;
end $$;
delete from public.family_watches where item_id = 'abababab-0000-0000-0000-000000000745';
reset role;
do $$ begin
  assert not exists (select 1 from public.family_watches where item_id = 'abababab-0000-0000-0000-000000000745'), 'the watcher can take themselves off';
end $$;
set role authenticated;

-- A stranger sees nothing and can't attach an alert to a household they're not in.
select set_config('request.jwt.claim.sub', :g, false);
do $$ begin
  assert (select count(*) from public.family_watches) = 0, 'a stranger sees nothing';
end $$;
do $$ begin
  insert into public.family_watches (household_id, watcher_id, item_kind, item_id)
    values ((select id from public.households where name = 'Watch home'), 'e1e1e1e1-0000-0000-0000-000000000741', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: an alert in another household';
exception when insufficient_privilege then null;
end $$;

-- Not yourself, and only known kinds and modes.
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  insert into public.family_watches (household_id, watcher_id, item_kind, item_id) values ((select id from public.households where name = 'Watch home'), 'e1e1e1e1-0000-0000-0000-000000000741', 'medicine', gen_random_uuid());
  raise exception 'SHOULD_FAIL: alerting yourself';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.family_watches (household_id, watcher_id, item_kind, item_id, mode) values ((select id from public.households where name = 'Watch home'), 'f2f2f2f2-0000-0000-0000-000000000742', 'medicine', gen_random_uuid(), 'shout');
  raise exception 'SHOULD_FAIL: unknown mode';
exception when check_violation then null;
end $$;
-- Deleting the item removes its alerts.
insert into public.supplements (id, household_id, name) values ('5a5a5a5a-0000-0000-0000-000000000744', (select id from public.households where name = 'Watch home'), 'D3');
insert into public.family_watches (household_id, watcher_id, item_kind, item_id) values ((select id from public.households where name = 'Watch home'), 'f2f2f2f2-0000-0000-0000-000000000742', 'supplement', '5a5a5a5a-0000-0000-0000-000000000744');
delete from public.supplements where id = '5a5a5a5a-0000-0000-0000-000000000744';
do $$ begin
  assert (select count(*) from public.family_watches where item_kind = 'supplement') = 0, 'a deleted item takes its alerts with it';
end $$;
reset role;
\o
select 'family-watch.test.sql ok' as result;
