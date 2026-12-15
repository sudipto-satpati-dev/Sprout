# 04. Database Schema (Supabase / Postgres)

Split into migration files in order: `0001_extensions_enums`, `0002_profiles`, `0003_food`, `0004_logs`, `0005_workouts`, `0006_habits`, `0007_cooking`, `0008_social`, `0009_system`, `0010_rls`, `0011_functions_views`.

Conventions:

- Primary keys are `uuid default gen_random_uuid()`.
- Every user-owned table has `user_id uuid not null references auth.users(id) on delete cascade`.
- `log_date` is the **user-local date**. `created_at timestamptz default now()`.
- Weights in kg, lengths in cm, volumes in ml, energy in kcal. Convert units only in the UI.

## 0001: Extensions and enums

```sql
create extension if not exists pg_trgm;
create extension if not exists unaccent;

create type sex_t            as enum ('male','female','other');
create type goal_t           as enum ('lose','maintain','gain');
create type activity_t       as enum ('sedentary','light','moderate','active','very_active');
create type diet_t           as enum ('omnivore','vegetarian','eggetarian','vegan','pescatarian','keto','other');
create type meal_t           as enum ('breakfast','lunch','dinner','snack');
create type food_source_t    as enum ('seed','user','ai','off','usda');
create type item_source_t    as enum ('db','ai','manual');
create type group_role_t     as enum ('owner','admin','member');
create type habit_status_t   as enum ('done','skipped_protected','missed');
create type app_role_t       as enum ('user','admin');
```

## 0002: Profiles

```sql
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username citext unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text,
  avatar_url text,
  role app_role_t not null default 'user',
  sex sex_t,
  birth_date date,
  height_cm numeric(5,1),
  activity_level activity_t default 'light',
  goal goal_t default 'maintain',
  start_weight_kg numeric(5,2),
  target_weight_kg numeric(5,2),
  weekly_pace_kg numeric(3,2) default 0.5,
  diet diet_t default 'omnivore',
  allergies text[] default '{}',
  cuisines text[] default '{}',
  calorie_target int,
  protein_target_g int,
  carb_target_g int,
  fat_target_g int,
  water_target_ml int default 2500,
  eating_out_avg_cost numeric(8,2),
  unit_system text default 'metric' check (unit_system in ('metric','imperial')),
  timezone text not null default 'UTC',
  theme text default 'system',
  hide_calories boolean default false,
  onboarded boolean default false,
  created_at timestamptz default now()
);
-- requires: create extension if not exists citext;
```

(Add `create extension if not exists citext;` in 0001.)

Trigger: on `auth.users` insert, create a `profiles` row with a temporary username derived from the email local part (suffix random digits if taken).

## 0003: Food database

```sql
create table foods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_norm text generated always as (lower(unaccent(name))) stored,
  brand text,
  cuisine text,
  -- nutrition per 100 g (or per 100 ml for liquids, set is_liquid)
  kcal_100 numeric(7,2) not null check (kcal_100 >= 0 and kcal_100 <= 950),
  protein_100 numeric(6,2) default 0,
  carbs_100 numeric(6,2) default 0,
  fat_100 numeric(6,2) default 0,
  fiber_100 numeric(6,2) default 0,
  sugar_100 numeric(6,2),
  sodium_mg_100 numeric(8,2),
  is_liquid boolean default false,
  default_serving_g numeric(7,2) default 100,
  default_serving_label text default '100 g',
  source food_source_t not null default 'user',
  source_ref text,                       -- external id, barcode, etc.
  verified boolean not null default false,
  confidence numeric(3,2),               -- for ai rows (0..1)
  created_by uuid references auth.users(id) on delete set null,
  merged_into uuid references foods(id),
  search tsvector generated always as (to_tsvector('simple', lower(unaccent(name || ' ' || coalesce(brand,'')))))stored,
  created_at timestamptz default now(),
  unique (name_norm, brand, source)
);
create index foods_trgm_idx   on foods using gin (name_norm gin_trgm_ops);
create index foods_search_idx on foods using gin (search);
create index foods_verified_idx on foods (verified, source);

-- alternate names: "chapati" = "roti" = "phulka"
create table food_aliases (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references foods(id) on delete cascade,
  alias text not null,
  alias_norm text generated always as (lower(unaccent(alias))) stored,
  unique (food_id, alias_norm)
);
create index food_alias_trgm_idx on food_aliases using gin (alias_norm gin_trgm_ops);

-- household units: "1 piece = 40 g", "1 cup = 200 g", "1 tbsp = 15 g"
create table food_units (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references foods(id) on delete cascade,
  unit text not null,                    -- piece, cup, bowl, tbsp, tsp, slice, glass ...
  grams numeric(8,2) not null check (grams > 0),
  unique (food_id, unit)
);

-- generic unit fallbacks when a food has no specific unit (e.g. tbsp=15g for water-like)
create table generic_units (
  unit text primary key,
  grams numeric(8,2) not null,
  note text
);

-- user favorites and recents
create table food_favorites (
  user_id uuid references auth.users(id) on delete cascade,
  food_id uuid references foods(id) on delete cascade,
  primary key (user_id, food_id)
);

-- reports for wrong values
create table food_reports (
  id uuid primary key default gen_random_uuid(),
  food_id uuid references foods(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  reason text, suggested jsonb,
  status text default 'open', created_at timestamptz default now()
);
```

## 0004: Daily logs (food, water, body, check-ins)

```sql
create table meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  meal meal_t not null,
  eaten_at timestamptz default now(),
  is_home_cooked boolean default true,
  recipe_id uuid,                         -- fk added after recipes table
  note text,
  photo_path text,
  created_at timestamptz default now()
);
create index on meal_logs (user_id, log_date);

create table meal_log_items (
  id uuid primary key default gen_random_uuid(),
  meal_log_id uuid not null references meal_logs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid references foods(id) on delete set null,
  name text not null,                     -- snapshot
  quantity numeric(8,2) not null,
  unit text not null default 'g',
  grams numeric(8,2) not null,
  kcal numeric(7,2) not null,
  protein_g numeric(6,2) default 0,
  carbs_g numeric(6,2) default 0,
  fat_g numeric(6,2) default 0,
  fiber_g numeric(6,2) default 0,
  source item_source_t not null default 'db',
  match_confidence numeric(3,2)
);
create index on meal_log_items (user_id, meal_log_id);

create table water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  amount_ml int not null check (amount_ml > 0 and amount_ml <= 3000),
  created_at timestamptz default now()
);
create index on water_logs (user_id, log_date);

create table weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 20 and 500),
  note text,
  unique (user_id, log_date)
);

create table body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  waist_cm numeric(5,1), chest_cm numeric(5,1), hips_cm numeric(5,1),
  arm_cm numeric(5,1), thigh_cm numeric(5,1), body_fat_pct numeric(4,1),
  unique (user_id, log_date)
);

create table progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  storage_path text not null,
  angle text check (angle in ('front','side','back')),
  created_at timestamptz default now()
);

create table daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  sleep_hours numeric(3,1) check (sleep_hours between 0 and 24),
  bed_time time, wake_time time,
  mood smallint check (mood between 1 and 5),
  energy smallint check (energy between 1 and 5),
  stress smallint check (stress between 1 and 5),
  steps int,
  note text,
  is_rest_day boolean default false,
  is_sick_day boolean default false,
  unique (user_id, log_date)
);
```

## 0005: Workouts

```sql
create table exercises (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  primary_muscle text not null,           -- chest, back, legs, shoulders, biceps, triceps, core, glutes, cardio...
  secondary_muscles text[] default '{}',
  equipment text,                         -- barbell, dumbbell, machine, bodyweight, cable, band...
  is_cardio boolean default false,
  met numeric(4,1),
  instructions text,
  created_by uuid references auth.users(id) on delete cascade, -- null = global
  created_at timestamptz default now()
);
create index on exercises using gin (to_tsvector('simple', name));

create table workout_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  notes text,
  created_at timestamptz default now()
);
create table workout_template_exercises (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references workout_templates(id) on delete cascade,
  exercise_id uuid not null references exercises(id),
  position int not null,
  target_sets int default 3,
  target_reps_min int default 8,
  target_reps_max int default 12,
  rest_seconds int default 90
);

create table workout_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  template_id uuid references workout_templates(id) on delete set null,
  name text not null,
  log_date date not null,
  started_at timestamptz default now(),
  ended_at timestamptz,
  notes text,
  est_kcal_burned int
);
create index on workout_sessions (user_id, log_date);

create table workout_sets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references workout_sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references exercises(id),
  exercise_position int not null,
  set_index int not null,
  reps int,
  weight_kg numeric(6,2),
  duration_sec int,
  distance_m int,
  rpe numeric(3,1),
  is_warmup boolean default false,
  is_pr boolean default false,
  est_1rm numeric(6,2),
  created_at timestamptz default now()
);
create index on workout_sets (user_id, exercise_id, created_at desc);
```

## 0006: Habits

```sql
create table habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  icon text default 'check',
  color text default 'green',
  kind text not null default 'boolean' check (kind in ('boolean','numeric')),
  target_value numeric(8,2),              -- for numeric habits, e.g. 10000 steps
  unit text,
  schedule jsonb not null default '{"type":"daily"}',   -- {"type":"daily"} | {"type":"weekdays","days":[1,3,5]} | {"type":"weekly_count","count":4}
  reminder_time time,
  is_active boolean default true,
  position int default 0,
  created_at timestamptz default now()
);
create table habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references habits(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  value numeric(8,2) default 1,
  status habit_status_t not null default 'done',
  unique (habit_id, log_date)
);
create index on habit_logs (user_id, log_date);
```

## 0007: Cooking (pantry, recipes, shopping)

```sql
create table pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid references foods(id) on delete set null,
  name text not null,
  quantity numeric(9,2),
  unit text default 'g',
  grams numeric(9,2),
  expires_on date,
  is_staple boolean default false,        -- salt, oil, spices: assumed always available
  updated_at timestamptz default now()
);
create index on pantry_items (user_id);

create table recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,   -- null = global/curated
  title text not null,
  description text,
  cuisine text,
  diet diet_t,
  servings int not null default 1,
  prep_min int, cook_min int,
  difficulty text check (difficulty in ('easy','medium','hard')),
  ingredients jsonb not null,   -- [{name, food_id, quantity, unit, grams, optional}]
  steps jsonb not null,         -- [{n, text, timer_seconds?}]
  kcal_per_serving numeric(7,2),
  protein_per_serving numeric(6,2),
  carbs_per_serving numeric(6,2),
  fat_per_serving numeric(6,2),
  source text default 'ai' check (source in ('ai','user','curated')),
  is_public boolean default false,
  created_at timestamptz default now()
);
alter table meal_logs add constraint meal_logs_recipe_fk foreign key (recipe_id) references recipes(id) on delete set null;

create table recipe_favorites (
  user_id uuid references auth.users(id) on delete cascade,
  recipe_id uuid references recipes(id) on delete cascade,
  primary key (user_id, recipe_id)
);

create table recipe_cooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id uuid references recipes(id) on delete set null,
  cooked_on date not null,
  servings numeric(4,1) default 1,
  rating smallint check (rating between 1 and 5)
);

create table shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  quantity numeric(9,2), unit text,
  recipe_id uuid references recipes(id) on delete set null,
  is_checked boolean default false,
  created_at timestamptz default now()
);
```

## 0008: Social

```sql
create table friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','blocked')),
  created_at timestamptz default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text unique not null default substr(md5(random()::text),1,8),
  created_at timestamptz default now()
);
create table group_members (
  group_id uuid references groups(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role group_role_t not null default 'member',
  share_settings jsonb not null default
    '{"habits":true,"workouts":true,"water":true,"streaks":true,"calories":false,"weight":false,"photos":false,"home_cooking":true}',
  joined_at timestamptz default now(),
  primary key (group_id, user_id)
);

create table challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  title text not null,
  metric text not null check (metric in ('workouts','water_days','habit_completion','logging_days','home_meals','steps','sleep_days')),
  target numeric(8,2) not null,
  starts_on date not null,
  ends_on date not null,
  created_by uuid references auth.users(id)
);

create table reactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references groups(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  event_type text not null,               -- 'workout','pr','streak','weekly_goal'
  event_ref uuid,
  emoji text,
  message text check (char_length(message) <= 140),
  created_at timestamptz default now()
);

create table activity_events (            -- what appears in the group feed
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null,                     -- 'workout_done','pr','streak_milestone','challenge_joined', ...
  payload jsonb not null default '{}',
  visibility_key text not null,           -- must match a key in share_settings
  created_at timestamptz default now()
);
```

## 0009: System tables

```sql
create table ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  feature text not null,                  -- 'food_resolve','recipes','insights','food_parse'
  status text not null,                   -- 'ok','error','quota','cache_hit'
  latency_ms int,
  created_at timestamptz default now()
);
create index on ai_usage (user_id, created_at desc);

create table ai_cache (
  key text primary key,                   -- hash of normalized input + feature + version
  feature text not null,
  response jsonb not null,
  created_at timestamptz default now()
);

create table push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text unique not null,
  keys jsonb not null,
  created_at timestamptz default now()
);

create table reminder_settings (
  user_id uuid references auth.users(id) on delete cascade,
  type text not null,                     -- water, breakfast, lunch, dinner, gym, bedtime, weigh_in, streak_risk
  enabled boolean default true,
  time_local time,
  days smallint[] default '{1,2,3,4,5,6,7}',
  primary key (user_id, type)
);

create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null, title text not null, body text,
  data jsonb default '{}', read_at timestamptz,
  created_at timestamptz default now()
);

create table weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  stats jsonb not null,
  ai_insights jsonb,
  created_at timestamptz default now(),
  unique (user_id, week_start)
);
```

## 0010: Row Level Security

Enable RLS on **every** table. Core policy patterns:

```sql
-- Pattern A: private user-owned tables (apply to meal_logs, meal_log_items, water_logs,
-- weight_logs, body_measurements, progress_photos, daily_checkins, workout_*, habits,
-- habit_logs, pantry_items, recipe_cooks, shopping_items, push_subscriptions,
-- reminder_settings, notifications, weekly_reviews, food_favorites, recipe_favorites)
alter table meal_logs enable row level security;
create policy "own rows" on meal_logs for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Pattern B: profiles — owner full access; others see only public fields via a view
alter table profiles enable row level security;
create policy "own profile" on profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create view public_profiles as
  select id, username, display_name, avatar_url from profiles;   -- grant select to authenticated

-- Pattern C: foods — readable by all authenticated users; insert by users (source 'user' or 'ai' via server);
-- update/delete only by creator while unverified, or admin
alter table foods enable row level security;
create policy "read foods" on foods for select to authenticated using (merged_into is null);
create policy "insert foods" on foods for insert to authenticated
  with check (created_by = auth.uid() and source = 'user' and verified = false);
create policy "edit own unverified" on foods for update to authenticated
  using (created_by = auth.uid() and verified = false);
-- admin: policy using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin'))
-- food_aliases / food_units: same read-all, creator-edit logic via parent food.

-- Pattern D: exercises — read global (created_by is null) + own; write own only
-- Pattern E: recipes — read own + is_public + global (user_id is null); write own only

-- Pattern F: groups — visible only to members
create function is_group_member(gid uuid) returns boolean
language sql security definer stable as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;
create policy "members read group" on groups for select using (is_group_member(id));
create policy "owner manage group" on groups for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "members read members" on group_members for select using (is_group_member(group_id));
create policy "update own membership" on group_members for update using (user_id = auth.uid());
-- join happens through the RPC join_group(invite_code) (security definer), not a direct insert.

-- Pattern G: reactions and activity_events — visible to members of a shared group,
-- and activity_events additionally filtered by the author's share_settings[visibility_key] = true.

-- ai_usage / ai_cache: no client access (service role only).
-- Storage: buckets 'progress-photos', 'meal-photos' private; policy: (storage.foldername(name))[1] = auth.uid()::text
-- bucket 'avatars': public read, owner write.
```

## 0011: Functions, views, RPC

```sql
-- join a group with an invite code (security definer)
create function join_group(p_code text) returns uuid ...;

-- fuzzy food search (deterministic): rank = exact alias > exact name > trigram similarity
create function search_foods(q text, lim int default 15)
returns table (id uuid, name text, brand text, kcal_100 numeric, score real, verified boolean)
language sql stable as $$
  with qn as (select lower(unaccent(q)) as t)
  select f.id, f.name, f.brand, f.kcal_100,
         greatest(
           similarity(f.name_norm, qn.t),
           coalesce((select max(similarity(a.alias_norm, qn.t)) from food_aliases a where a.food_id = f.id), 0)
         ) as score,
         f.verified
  from foods f, qn
  where f.merged_into is null
    and (f.name_norm % qn.t
         or exists (select 1 from food_aliases a where a.food_id = f.id and a.alias_norm % qn.t))
  order by (f.verified) desc, score desc
  limit lim;
$$;

-- daily totals
create view daily_nutrition as
  select user_id, log_date,
         sum(kcal) kcal, sum(protein_g) protein_g, sum(carbs_g) carbs_g, sum(fat_g) fat_g, sum(fiber_g) fiber_g
  from meal_log_items i join meal_logs m on m.id = i.meal_log_id
  group by user_id, log_date;
-- (use security_invoker = true so RLS applies)

-- weekly leaderboard: SECURITY DEFINER function, returns only metrics each member allows.
create function group_leaderboard(p_group uuid, p_week_start date)
returns table (user_id uuid, username text, score numeric, workouts int, habit_pct numeric, water_days int, streak int, home_meals int)
...;
```

Note: the agent should implement the `...` bodies, with unit tests, per the rules in `03_ARCHITECTURE.md`. Scoring formula (transparent and shown in UI): workouts x 10, habit completion % x 0.5, water days x 3, logging days x 2, home-cooked meals x 1, capped weekly. Only categories a member shares count toward their visible score.

## Seeding

- `supabase/seed/foods.csv` (columns: name, brand, cuisine, kcal_100, protein_100, carbs_100, fat_100, fiber_100, default_serving_g, source, aliases (pipe-separated), units (`piece:40|cup:200`)). Write an importer script that upserts into `foods`, `food_aliases`, `food_units`.
- Include `generic_units` rows: `g=1, ml=1, tsp=5, tbsp=15, cup=240, glass=250, bowl=250`. Do not add `piece` or `slice` here; they are food-specific and come from `food_units`, falling back to `default_serving_g` with an "assumed" flag.
- In migration 0001 also add `create extension if not exists citext;` (needed for `profiles.username`).
- `supabase/seed/exercises.json` with about 200 exercises.
