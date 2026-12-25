-- A dose that changes on a cycle ("2 tablets for 14 days, then 1 for 14, then again") or a taper that stays on
-- its last step. Steps count from start_date; an amount of 0 is a break. dose_amount stays the first step's.
alter table public.medicines add column if not exists dose_steps jsonb
  check (dose_steps is null or (jsonb_typeof(dose_steps) = 'array' and jsonb_array_length(dose_steps) between 2 and 12));
alter table public.medicines add column if not exists dose_steps_repeat boolean not null default true;

-- How much one dose is on a given day (the cycle's step, else the fixed dose).
create or replace function public.medicine_amount_on(p_med uuid, p_day date)
returns numeric
language plpgsql stable security definer set search_path = '' as $$
declare
  m record;
  total integer := 0;
  n integer;
  s jsonb;
begin
  select dose_amount, dose_steps, dose_steps_repeat, start_date into m from public.medicines where id = p_med;
  if not found then return 0; end if;
  if m.dose_steps is null or jsonb_array_length(m.dose_steps) < 2 or p_day < m.start_date then return m.dose_amount; end if;
  select coalesce(sum((x->>'days')::integer), 0) into total from jsonb_array_elements(m.dose_steps) x;
  if total <= 0 then return m.dose_amount; end if;
  n := p_day - m.start_date;
  if not m.dose_steps_repeat and n >= total then
    return (m.dose_steps -> (jsonb_array_length(m.dose_steps) - 1) ->> 'amount')::numeric;
  end if;
  n := n % total;
  for s in select x from jsonb_array_elements(m.dose_steps) x loop
    if n < (s->>'days')::integer then return (s->>'amount')::numeric; end if;
    n := n - (s->>'days')::integer;
  end loop;
  return m.dose_amount;
end;
$$;
revoke all on function public.medicine_amount_on(uuid, date) from public, anon, authenticated;

-- Stock goes down by that day's dose (2 tablets in a 2-tablet week, 1 in a 1-tablet week).
create or replace function public.medicine_dose_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  delta numeric := 0;
  med uuid;
  day date;
begin
  if tg_op = 'INSERT' then
    med := new.medicine_id; day := new.scheduled_date;
    if new.status = 'taken' then delta := -1; end if;
  elsif tg_op = 'DELETE' then
    med := old.medicine_id; day := old.scheduled_date;
    if old.status = 'taken' then delta := 1; end if;
  else
    med := new.medicine_id; day := new.scheduled_date;
    if old.status = 'taken' and new.status <> 'taken' then delta := 1; end if;
    if old.status <> 'taken' and new.status = 'taken' then delta := -1; end if;
  end if;

  if delta <> 0 then
    update public.medicines m
    set stock_count = greatest(0, m.stock_count + delta * public.medicine_amount_on(med, day))
    where m.id = med and m.stock_count is not null;
  end if;
  return coalesce(new, old);
end;
$$;
revoke all on function public.medicine_dose_stock() from public, anon, authenticated;
