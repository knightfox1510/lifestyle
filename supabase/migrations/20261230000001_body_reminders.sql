-- Reminders for the body habits: weigh in, a monthly progress photo, protein by the evening.
alter table public.notification_prefs
  add column if not exists body_habits boolean not null default true;
