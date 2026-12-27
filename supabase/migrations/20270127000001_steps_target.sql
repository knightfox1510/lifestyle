-- A daily step target of your own (My targets), for when there's no body plan setting one.
alter table public.profiles add column if not exists steps_target integer check (steps_target between 1000 and 50000);
