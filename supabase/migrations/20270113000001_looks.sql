-- A look for the whole app (colours, header emblem, gentle motion), per person. A device can override it
-- (a cookie), so a shared tablet or a work laptop can look different from your phone.
alter table public.profiles
  add column if not exists look text not null default 'classic'
  check (look in ('classic', 'winter', 'strength', 'books', 'garden', 'ocean'));
