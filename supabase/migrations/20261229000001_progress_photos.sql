-- Progress photos for body recomposition. These are the most private thing in
-- Hearth: only the person who took them can ever see them. They are not part of
-- module sharing, never shown to a partner and never sent to AI.
-- Files live in the private "body-photos" bucket at "<owner id>/<uuid>.jpg".
create table if not exists public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  taken_on date not null,
  pose text not null default 'front' check (pose in ('front', 'side', 'back')),
  path text not null check (char_length(path) <= 200),
  weight_kg numeric(5, 2) check (weight_kg between 20 and 350),
  note text check (char_length(note) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists progress_photos_owner_idx on public.progress_photos (owner_id, taken_on desc);

alter table public.progress_photos enable row level security;
drop policy if exists "progress_photos: own only" on public.progress_photos;
create policy "progress_photos: own only" on public.progress_photos for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid() and public.is_household_member(household_id) and split_part(path, '/', 1) = auth.uid()::text);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('body-photos', 'body-photos', false, 3145728, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "body photos: read your own" on storage.objects;
create policy "body photos: read your own" on storage.objects for select to authenticated using (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "body photos: upload your own" on storage.objects;
create policy "body photos: upload your own" on storage.objects for insert to authenticated with check (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
drop policy if exists "body photos: delete your own" on storage.objects;
create policy "body photos: delete your own" on storage.objects for delete to authenticated using (
  bucket_id = 'body-photos' and (storage.foldername(name))[1] = auth.uid()::text
);
