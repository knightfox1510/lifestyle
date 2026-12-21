-- A jar can remind you to top it up on a day of the month (1 to 28), with an optional suggested amount.
alter table public.jars
  add column if not exists remind_day smallint check (remind_day between 1 and 28),
  add column if not exists remind_amount numeric(12, 2) check (remind_amount is null or remind_amount > 0);
