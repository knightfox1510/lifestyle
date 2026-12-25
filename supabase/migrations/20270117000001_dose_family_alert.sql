-- Tell family when a dose is still unmarked an hour (or N minutes) after its time. Off by default; goes only to
-- household members the person already shares Medicines with, and never names the medicine.
alter table public.notification_prefs add column if not exists dose_alert_family boolean not null default false;
alter table public.notification_prefs add column if not exists dose_alert_after smallint not null default 60 check (dose_alert_after between 15 and 240);
