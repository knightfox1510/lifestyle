-- Naps from the band, kept apart from the night's sleep (which readiness and "last night" use).
alter table public.wearable_daily add column if not exists nap_minutes smallint check (nap_minutes between 0 and 600);
alter table public.wearable_daily add column if not exists nap_at time;
