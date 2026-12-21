-- Progress photos: only the owner, ever. E = owner, F = partner with every module shared.
\set ON_ERROR_STOP 1
\o /dev/null
\set e '''e1e1e1e1-0000-0000-0000-000000000098'''
\set f '''f2f2f2f2-0000-0000-0000-000000000099'''

insert into auth.users (id, email) values (:e, 'e@example.com'), (:f, 'f@example.com');
set role authenticated;
select set_config('request.jwt.claim.sub', :e, false);
select public.create_household('Photo home') as hid \gset
select public.create_invite(:'hid') as code \gset
select set_config('request.jwt.claim.sub', :f, false);
select public.accept_invite(:'code');

select set_config('request.jwt.claim.sub', :e, false);
-- Share Body with the partner for writing: photos must still stay private.
insert into public.module_shares (owner_id, grantee_id, module_key, level) values (:e, :f, 'body_recomp', 'write') on conflict do nothing;
insert into public.progress_photos (household_id, taken_on, pose, path) values (:'hid', current_date, 'front', 'e1e1e1e1-0000-0000-0000-000000000098/a.jpg');
insert into storage.objects (bucket_id, name) values ('body-photos', 'e1e1e1e1-0000-0000-0000-000000000098/a.jpg');
select set_config('t.hid', :'hid', false);

do $$ begin
  assert (select count(*) from public.progress_photos) = 1, 'owner sees the photo';
  assert (select count(*) from storage.objects where bucket_id = 'body-photos') = 1, 'owner sees the file';
  begin
    insert into public.progress_photos (household_id, taken_on, path) values (current_setting('t.hid')::uuid, current_date, 'someone-else/a.jpg');
    raise exception 'SHOULD_FAIL: a path outside your folder';
  exception when insufficient_privilege then null; end;
  begin
    insert into public.progress_photos (household_id, taken_on, pose, path) values (current_setting('t.hid')::uuid, current_date, 'top', 'e1e1e1e1-0000-0000-0000-000000000098/b.jpg');
    raise exception 'SHOULD_FAIL: an unknown pose';
  exception when check_violation then null; end;
end $$;

-- The partner sees nothing, even with Body shared for writing, and can't add or delete.
select set_config('request.jwt.claim.sub', :f, false);
do $$
declare n int;
begin
  assert (select count(*) from public.progress_photos) = 0, 'partner sees no photos';
  assert (select count(*) from storage.objects where bucket_id = 'body-photos') = 0, 'partner sees no files';
  delete from public.progress_photos;
  get diagnostics n = row_count;
  assert n = 0, 'partner cannot delete';
  begin
    insert into public.progress_photos (owner_id, household_id, taken_on, path) values ('e1e1e1e1-0000-0000-0000-000000000098', current_setting('t.hid')::uuid, current_date, 'e1e1e1e1-0000-0000-0000-000000000098/c.jpg');
    raise exception 'SHOULD_FAIL: partner adds to owner';
  exception when insufficient_privilege then null; end;
  begin
    insert into storage.objects (bucket_id, name) values ('body-photos', 'e1e1e1e1-0000-0000-0000-000000000098/d.jpg');
    raise exception 'SHOULD_FAIL: partner uploads into owner folder';
  exception when insufficient_privilege then null; end;
end $$;
\o
do $$ begin raise notice 'ALL PROGRESS PHOTO TESTS PASSED'; end $$;
