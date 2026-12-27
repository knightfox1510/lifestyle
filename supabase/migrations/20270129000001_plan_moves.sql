-- A session moved for one date: { "2027-01-04": 3 } means on that date do the plan's Thursday (Monday = 0).
alter table public.body_plans add column if not exists day_moves jsonb not null default '{}' check (jsonb_typeof(day_moves) = 'object');
