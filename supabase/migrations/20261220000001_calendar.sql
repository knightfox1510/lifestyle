-- Work calendar (Outlook "published calendar" ICS link). The link is a secret:
-- anyone holding it can read the calendar, so it is stored encrypted (AES-GCM,
-- APP_ENCRYPTION_KEY) and only the server reads it. Meetings themselves are
-- never stored; they are fetched on demand and cached in memory for minutes.

create table if not exists public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  url_enc text not null check (char_length(url_enc) between 20 and 4000),
  label text not null default 'Work calendar' check (char_length(label) between 1 and 60),
  last_synced_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);

alter table public.calendar_feeds enable row level security;
drop policy if exists "calendar feeds: own" on public.calendar_feeds;
create policy "calendar feeds: own" on public.calendar_feeds for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
