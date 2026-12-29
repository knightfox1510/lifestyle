-- Food diary options: what a person has chosen not to see there.
alter table public.profiles add column if not exists diary_hidden text[] not null default '{}'
  check (diary_hidden <@ array['plan', 'ideas', 'water']::text[]);
