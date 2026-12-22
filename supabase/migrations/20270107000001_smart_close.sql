-- The "close your day" nudge can learn your usual time (on by default; off = always the set time).
alter table public.notification_prefs add column if not exists close_day_smart boolean not null default true;
