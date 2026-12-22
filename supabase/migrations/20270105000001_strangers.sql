-- Solo households ("just me for now": no partner prompts) and feedback from inside the app.
alter table public.households add column if not exists solo boolean not null default false;

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null default auth.uid(),
  kind text not null check (kind in ('idea', 'problem', 'question', 'other')),
  message text not null check (char_length(message) between 1 and 2000),
  path text check (char_length(path) <= 300),
  app_version text check (char_length(app_version) <= 40),
  user_agent text check (char_length(user_agent) <= 300),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- Anyone signed in can send feedback as themselves; only the admins (service role) read it.
drop policy if exists "feedback: send" on public.feedback;
create policy "feedback: send" on public.feedback for insert to authenticated with check (user_id = auth.uid());
create index if not exists feedback_created on public.feedback (created_at desc);
