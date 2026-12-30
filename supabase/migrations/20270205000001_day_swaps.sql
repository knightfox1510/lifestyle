-- What someone chose to do on one date instead of their week's plan (another session, their own, cardio, walk, rest).
alter table public.body_plans add column if not exists day_swaps jsonb not null default '{}' check (jsonb_typeof(day_swaps) = 'object');
