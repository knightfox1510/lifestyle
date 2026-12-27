-- Weekly check-ins of the body plan: what each week's check-in proposed and whether it was applied (with the
-- numbers before, so it can be undone) or dismissed. [{"week": 3, "date": "2027-01-17", "applied": {"kcal": [2050, 2200]}}]
alter table public.body_plans add column if not exists checkins jsonb not null default '[]' check (jsonb_typeof(checkins) = 'array');
