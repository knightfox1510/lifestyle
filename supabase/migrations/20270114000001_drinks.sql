-- Drinks in the private log: what exactly (brand or type), how much, how strong, and the empty calories.
alter table public.private_logs add column if not exists volume_ml numeric(6, 1) check (volume_ml > 0 and volume_ml <= 10000);
alter table public.private_logs add column if not exists abv numeric(4, 1) check (abv >= 0 and abv <= 96);
alter table public.private_logs add column if not exists alcohol_g numeric(6, 1) check (alcohol_g >= 0 and alcohol_g <= 2000);
alter table public.private_logs add column if not exists kcal integer check (kcal >= 0 and kcal <= 20000);
alter table public.private_logs add column if not exists mixer text check (char_length(mixer) <= 20);
-- The detail can now name a brand ("Kingfisher Ultra Witbier"): room for longer names.
alter table public.private_logs drop constraint if exists private_logs_detail_check;
alter table public.private_logs add constraint private_logs_detail_check check (char_length(detail) <= 60);
-- More than 100 standard drinks is a typo (a 3 L tower of strong beer is about 19).
alter table public.private_logs drop constraint if exists private_logs_amount_check;
alter table public.private_logs add constraint private_logs_amount_check check (amount > 0 and amount <= 100);

-- Food shows the private log's drink calories as one "Empty calories" line per day: just a number, no names,
-- kinds or amounts. Anyone who can read this person's food diary gets the number; the rows stay private.
create or replace function public.private_empty_kcal(p_owner uuid, p_from date, p_to date)
returns table (day date, kcal integer)
language sql stable security definer set search_path = public as $$
  select occurred_on, sum(kcal)::integer
  from public.private_logs
  where owner_id = p_owner and kind = 'alcohol' and kcal is not null and occurred_on between p_from and p_to
    and public.has_module_access(p_owner, 'food_diary', 'read')
  group by occurred_on;
$$;
revoke all on function public.private_empty_kcal(uuid, date, date) from public, anon;
grant execute on function public.private_empty_kcal(uuid, date, date) to authenticated;
