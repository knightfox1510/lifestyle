-- Reminders for the planner: steps due, chores due, an evening journal prompt.
alter table public.notification_prefs
  add column if not exists planner boolean not null default true;
