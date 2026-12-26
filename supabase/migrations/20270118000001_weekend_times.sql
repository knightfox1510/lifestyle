-- Different dose times at weekends (Saturday and Sunday), e.g. 08:00 on weekdays and 09:30 at weekends.
-- Null or empty: the same times every day.
alter table public.medicines add column if not exists weekend_times text[]
  check (weekend_times is null or (cardinality(weekend_times) <= 8 and array_to_string(weekend_times, ',') ~ '^(([01][0-9]|2[0-3]):[0-5][0-9])(,([01][0-9]|2[0-3]):[0-5][0-9])*$'));
