-- When a workout happened, so it sits at the right time in the day. Null: worked out from how it was logged.
alter table public.workout_logs add column if not exists started_at timestamptz;
