-- Health Connect read straight from the Daybeat Android app (not only the Drive export): how the last sync came in,
-- which apps wrote the data (e.g. Zepp), and which kinds of data it could read.
alter table public.health_connect_syncs add column if not exists via text check (via in ('drive', 'app'));
alter table public.health_connect_syncs add column if not exists data_sources text[] not null default '{}';
alter table public.health_connect_syncs add column if not exists data_kinds text[] not null default '{}';
