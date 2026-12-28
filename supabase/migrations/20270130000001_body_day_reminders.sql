-- Reminders for the day's planned walks, gym session and bedtime (from the body plan).
alter table public.notification_prefs add column if not exists body_day boolean not null default true;
