-- Admin basics. last_seen_on: the day someone last opened the app (for "active users"; one write a
-- day at most). notification_prefs.news: opt out of announcements. announcements: short messages
-- from the app's admins, shown as a banner and (optionally) sent as a push. Written only with the
-- service role (the admin page checks ADMIN_EMAILS first); everyone signed in can read them.
alter table public.profiles add column if not exists last_seen_on date;
alter table public.notification_prefs add column if not exists news boolean not null default true;

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 80),
  body text check (char_length(body) <= 300),
  url text check (url is null or url ~ '^/[A-Za-z0-9/_?=&#.-]*$'),
  pushed boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists announcements_created_idx on public.announcements (created_at desc);
alter table public.announcements enable row level security;
drop policy if exists "announcements: read" on public.announcements;
create policy "announcements: read" on public.announcements for select to authenticated using (true);
