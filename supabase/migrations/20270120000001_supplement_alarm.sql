-- Supplements can ring as alarms on Android (when the phone has "Supplements" ticked). On by default for each
-- supplement; turn one off from its ⋯ menu.
alter table public.supplements add column if not exists ring_alarm boolean not null default true;
