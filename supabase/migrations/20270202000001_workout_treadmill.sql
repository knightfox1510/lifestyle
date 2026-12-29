-- A treadmill session's segments (minutes, speed, incline) and estimated calories.
alter table public.workout_logs add column if not exists treadmill jsonb check (pg_column_size(treadmill) <= 2000);
