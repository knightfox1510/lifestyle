-- Public downloads: the Android app (APK) and latest.json, which CI uploads with the service role
-- and anyone can read. Nothing personal is ever stored here.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('downloads', 'downloads', true, 104857600, array['application/vnd.android.package-archive', 'application/json'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
