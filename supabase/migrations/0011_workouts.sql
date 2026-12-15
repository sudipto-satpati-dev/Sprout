-- Phase 6: Exercises, workout templates, workout sessions, and workout sets with RLS

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  primary_muscle text not null check (char_length(btrim(primary_muscle)) between 1 and 40),
  secondary_muscles text[] not null default '{}',
  equipment text,
  is_cardio boolean not null default false,
  met numeric(4,1) check (met is null or (met > 0 and met <= 25)),
  instructions text,
  created_by uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index exercises_global_name_uidx
  on public.exercises (lower(name))
  where created_by is null;

create index exercises_name_fts_idx
  on public.exercises using gin (to_tsvector('simple', name));

create index exercises_muscle_equip_idx
  on public.exercises (primary_muscle, equipment);

create index exercises_created_by_idx
  on public.exercises (created_by)
  where created_by is not null;

create table public.workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  notes text,
  created_at timestamptz not null default now()
);

create index workout_templates_user_idx
  on public.workout_templates (user_id, created_at desc);

create table public.workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.workout_templates(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  position int not null check (position >= 0),
  target_sets int not null default 3 check (target_sets between 1 and 30),
  target_reps_min int not null default 8 check (target_reps_min between 1 and 200),
  target_reps_max int not null default 12 check (target_reps_max between 1 and 200),
  rest_seconds int not null default 90 check (rest_seconds between 0 and 600)
);

create index workout_template_exercises_tpl_pos_idx
  on public.workout_template_exercises (template_id, position);

create table public.workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references public.workout_templates(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 100),
  log_date date not null,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  notes text,
  est_kcal_burned int check (est_kcal_burned is null or (est_kcal_burned >= 0 and est_kcal_burned <= 10000)),
  created_at timestamptz not null default now()
);

create index workout_sessions_user_date_idx
  on public.workout_sessions (user_id, log_date desc, started_at desc);

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.workout_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id),
  exercise_position int not null check (exercise_position >= 0),
  set_index int not null check (set_index >= 0),
  reps int check (reps is null or (reps >= 0 and reps <= 10000)),
  weight_kg numeric(6,2) check (weight_kg is null or (weight_kg >= 0 and weight_kg <= 2000)),
  duration_sec int check (duration_sec is null or (duration_sec >= 0 and duration_sec <= 86400)),
  distance_m int check (distance_m is null or (distance_m >= 0 and distance_m <= 500000)),
  rpe numeric(3,1) check (rpe is null or (rpe >= 1 and rpe <= 10)),
  is_warmup boolean not null default false,
  is_pr boolean not null default false,
  est_1rm numeric(6,2) check (est_1rm is null or est_1rm >= 0),
  created_at timestamptz not null default now()
);

create index workout_sets_user_exercise_idx
  on public.workout_sets (user_id, exercise_id, created_at desc);

create index workout_sets_session_order_idx
  on public.workout_sets (session_id, exercise_position, set_index);

-- =====================================================================
-- Row Level Security (Default deny)
-- =====================================================================

alter table public.exercises enable row level security;
alter table public.workout_templates enable row level security;
alter table public.workout_template_exercises enable row level security;
alter table public.workout_sessions enable row level security;
alter table public.workout_sets enable row level security;

-- Exercises: read global (created_by is null) + own; write own only
create policy "read global and own exercises"
  on public.exercises
  for select
  to authenticated
  using (created_by is null or created_by = auth.uid());

create policy "insert own exercises"
  on public.exercises
  for insert
  to authenticated
  with check (created_by = auth.uid());

create policy "update own exercises"
  on public.exercises
  for update
  to authenticated
  using (created_by = auth.uid())
  with check (created_by = auth.uid());

create policy "delete own exercises"
  on public.exercises
  for delete
  to authenticated
  using (created_by = auth.uid());

-- Workout templates
create policy "own workout templates"
  on public.workout_templates
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Workout template exercises
create policy "own workout template exercises"
  on public.workout_template_exercises
  for all
  to authenticated
  using (
    exists (
      select 1
      from public.workout_templates t
      where t.id = template_id
        and t.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1
      from public.workout_templates t
      where t.id = template_id
        and t.user_id = auth.uid()
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and (e.created_by is null or e.created_by = auth.uid())
    )
  );

-- Workout sessions
create policy "own workout sessions"
  on public.workout_sessions
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Workout sets
create policy "own workout sets"
  on public.workout_sets
  for all
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.workout_sessions s
      where s.id = session_id
        and s.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.workout_sessions s
      where s.id = session_id
        and s.user_id = auth.uid()
    )
    and exists (
      select 1
      from public.exercises e
      where e.id = exercise_id
        and (e.created_by is null or e.created_by = auth.uid())
    )
  );
