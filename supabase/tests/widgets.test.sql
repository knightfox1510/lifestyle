-- Widget tokens. E = owner, F = partner (same household), G = stranger.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000031'''
\set f '''f2f2f2f2-0000-0000-0000-000000000032'''
\set g '''a3a3a3a3-0000-0000-0000-000000000033'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com'), (:g, 'g@example.com');
set role authenticated;

select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Widget home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

-- Each person creates their own token; the hash is the only thing stored.
select set_config('request.jwt.claim.sub', :e, false);
insert into public.widget_tokens (token_hash, label, platform) values (repeat('a', 64), 'S24 Ultra', 'android');
select set_config('request.jwt.claim.sub', :f, false);
insert into public.widget_tokens (token_hash, label, platform, privacy) values (repeat('b', 64), 'iPhone 15 Pro', 'ios', 'full');

do $$ begin
  assert (select count(*) from public.widget_tokens) = 1, 'a person sees only their own tokens, even a partner in the same household';
  assert (select label from public.widget_tokens) = 'iPhone 15 Pro', 'own token visible';
end $$;

-- Cannot create a token for someone else, with a short hash, or with a bad platform/privacy.
do $$ begin
  insert into public.widget_tokens (user_id, token_hash) values ('e1e1e1e1-0000-0000-0000-000000000031', repeat('c', 64));
  raise exception 'SHOULD_FAIL: token for someone else';
exception when insufficient_privilege then null;
end $$;
do $$ begin
  insert into public.widget_tokens (token_hash) values ('short');
  raise exception 'SHOULD_FAIL: short hash';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.widget_tokens (token_hash, platform) values (repeat('d', 64), 'blackberry');
  raise exception 'SHOULD_FAIL: bad platform';
exception when check_violation then null;
end $$;
do $$ begin
  insert into public.widget_tokens (token_hash, privacy) values (repeat('e', 64), 'everything');
  raise exception 'SHOULD_FAIL: bad privacy';
exception when check_violation then null;
end $$;

-- The partner cannot revoke or edit the owner's token.
delete from public.widget_tokens where token_hash = repeat('a', 64);
update public.widget_tokens set privacy = 'full' where token_hash = repeat('a', 64);
select set_config('request.jwt.claim.sub', :e, false);
do $$ begin
  assert (select count(*) from public.widget_tokens where token_hash = repeat('a', 64) and privacy = 'private') = 1, 'partner could not touch it';
end $$;
delete from public.widget_tokens where token_hash = repeat('a', 64);
do $$ begin
  assert (select count(*) from public.widget_tokens) = 0, 'owner revokes their own token';
end $$;

-- The streak scan: signed-in people keep the old rules; the core is service-role only.
insert into public.fluid_intake (household_id, drink, volume_ml) values (:'hid', 'water', 250);
do $$ begin
  assert (select count(*) from public.activity_days(auth.uid(), current_date - 7)) >= 1, 'own activity days still work';
end $$;
do $$ begin
  perform * from public.activity_days_core('e1e1e1e1-0000-0000-0000-000000000031', current_date - 7);
  raise exception 'SHOULD_FAIL: signed-in users cannot call the core directly';
exception when insufficient_privilege then null;
end $$;
select set_config('request.jwt.claim.sub', :g, false);
do $$ begin
  assert (select count(*) from public.activity_days('e1e1e1e1-0000-0000-0000-000000000031', current_date - 7)) = 0, 'a stranger still sees nothing';
end $$;
reset role;
do $$ begin
  assert (select count(*) from public.activity_days_core('e1e1e1e1-0000-0000-0000-000000000031', current_date - 7)) >= 1, 'service role can read the core';
end $$;
\o
select 'widgets.test.sql ok' as result;
