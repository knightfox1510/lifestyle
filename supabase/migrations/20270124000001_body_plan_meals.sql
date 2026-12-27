-- The plan's meals: swaps the person chose, per day and meal ({"2027-01-04": {"lunch": "rajma_chawal"}}), kept a week.
alter table public.body_plans add column if not exists meal_picks jsonb not null default '{}' check (jsonb_typeof(meal_picks) = 'object');
