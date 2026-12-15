-- Phase 5: Habits and habit_logs with RLS

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  icon text not null default 'check',
  color text not null default 'green',
  kind text not null default 'boolean' check (kind in ('boolean', 'numeric')),
  target_value numeric(8,2) check (target_value is null or target_value > 0),
  unit text,
  schedule jsonb not null default '{"type":"daily"}'::jsonb,
  reminder_time time,
  is_active boolean not null default true,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create index habits_user_active_pos_idx
  on public.habits (user_id, is_active, position, created_at);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  value numeric(8,2) not null default 1 check (value >= 0),
  status habit_status_t not null default 'done',
  created_at timestamptz not null default now(),
  unique (habit_id, log_date)
);

create index habit_logs_user_date_idx
  on public.habit_logs (user_id, log_date);

create index habit_logs_habit_date_idx
  on public.habit_logs (habit_id, log_date desc);

-- =====================================================================
-- Row Level Security (Default deny, private user-owned rows)
-- =====================================================================

alter table public.habits enable row level security;
alter table public.habit_logs enable row level security;

create policy "own habits"
  on public.habits
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own habit logs"
  on public.habit_logs
  for all
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.habits h
      where h.id = habit_id
        and h.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.habits h
      where h.id = habit_id
        and h.user_id = auth.uid()
    )
  );
