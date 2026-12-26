-- Carer hand-over: while someone is unwell, their medicine alarms also ring on a family member's Android phone
-- (one they share Medicines with, with write access, so Taken logs it for them). Until a date, then it stops.
alter table public.notification_prefs add column if not exists alarm_handover_to uuid references auth.users (id) on delete set null;
alter table public.notification_prefs add column if not exists alarm_handover_until date;
