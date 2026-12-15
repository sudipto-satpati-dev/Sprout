-- Phase 3: Daily logs (meal_logs, meal_log_items, water_logs, weight_logs), RLS, and daily_nutrition view

create table public.meal_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  meal meal_t not null,
  eaten_at timestamptz not null default now(),
  is_home_cooked boolean not null default true,
  recipe_id uuid, -- FK to recipes added in Phase 7
  note text,
  photo_path text,
  created_at timestamptz not null default now()
);

create index meal_logs_user_date_idx on public.meal_logs (user_id, log_date);

create table public.meal_log_items (
  id uuid primary key default gen_random_uuid(),
  meal_log_id uuid not null references public.meal_logs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  name text not null, -- snapshot so later food DB edits never rewrite history
  quantity numeric(8,2) not null check (quantity > 0),
  unit text not null default 'g',
  grams numeric(8,2) not null check (grams >= 0),
  kcal numeric(7,2) not null check (kcal >= 0),
  protein_g numeric(6,2) not null default 0 check (protein_g >= 0),
  carbs_g numeric(6,2) not null default 0 check (carbs_g >= 0),
  fat_g numeric(6,2) not null default 0 check (fat_g >= 0),
  fiber_g numeric(6,2) not null default 0 check (fiber_g >= 0),
  source item_source_t not null default 'db',
  match_confidence numeric(3,2) check (match_confidence is null or (match_confidence >= 0 and match_confidence <= 1)),
  created_at timestamptz not null default now()
);

create index meal_log_items_user_meal_idx on public.meal_log_items (user_id, meal_log_id);

create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  amount_ml int not null check (amount_ml > 0 and amount_ml <= 3000),
  created_at timestamptz not null default now()
);

create index water_logs_user_date_idx on public.water_logs (user_id, log_date);

create table public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  weight_kg numeric(5,2) not null check (weight_kg between 20 and 500),
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index weight_logs_user_date_desc_idx on public.weight_logs (user_id, log_date desc);

-- =====================================================================
-- Row Level Security (Default deny, private user-owned rows)
-- =====================================================================

alter table public.meal_logs enable row level security;
alter table public.meal_log_items enable row level security;
alter table public.water_logs enable row level security;
alter table public.weight_logs enable row level security;

create policy "own meal logs"
  on public.meal_logs
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own meal log items"
  on public.meal_log_items
  for all
  to authenticated
  using (
    user_id = auth.uid()
    and exists (
      select 1
      from public.meal_logs ml
      where ml.id = meal_log_id
        and ml.user_id = auth.uid()
    )
  )
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.meal_logs ml
      where ml.id = meal_log_id
        and ml.user_id = auth.uid()
    )
  );

create policy "own water logs"
  on public.water_logs
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own weight logs"
  on public.weight_logs
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- =====================================================================
-- Daily nutrition totals view (security_invoker = true so RLS applies)
-- =====================================================================

create or replace view public.daily_nutrition
  with (security_invoker = true)
as
  select
    m.user_id,
    m.log_date,
    coalesce(sum(i.kcal), 0)::numeric(9,1) as kcal,
    coalesce(sum(i.protein_g), 0)::numeric(8,1) as protein_g,
    coalesce(sum(i.carbs_g), 0)::numeric(8,1) as carbs_g,
    coalesce(sum(i.fat_g), 0)::numeric(8,1) as fat_g,
    coalesce(sum(i.fiber_g), 0)::numeric(8,1) as fiber_g
  from public.meal_logs m
  left join public.meal_log_items i on i.meal_log_id = m.id
  group by m.user_id, m.log_date;

revoke all on public.daily_nutrition from public, anon;
grant select on public.daily_nutrition to authenticated;
