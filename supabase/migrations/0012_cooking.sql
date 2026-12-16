-- Phase 7: Pantry, recipes, recipe favorites, recipe cooks, shopping list, and RLS

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid references public.foods(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 140),
  quantity numeric(9,2) check (quantity is null or quantity >= 0),
  unit text not null default 'g' check (char_length(btrim(unit)) between 1 and 32),
  grams numeric(9,2) check (grams is null or grams >= 0),
  category text,
  expires_on date,
  is_staple boolean not null default false,
  updated_at timestamptz not null default now()
);

create index pantry_items_user_updated_idx
  on public.pantry_items (user_id, updated_at desc);

create index pantry_items_user_expires_idx
  on public.pantry_items (user_id, expires_on)
  where expires_on is not null;

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade, -- null = global/curated
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text,
  cuisine text,
  diet diet_t,
  servings int not null default 1 check (servings between 1 and 24),
  prep_min int check (prep_min is null or (prep_min >= 0 and prep_min <= 600)),
  cook_min int check (cook_min is null or (cook_min >= 0 and cook_min <= 600)),
  difficulty text check (difficulty in ('easy', 'medium', 'hard')),
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  kcal_per_serving numeric(7,2) check (kcal_per_serving is null or kcal_per_serving >= 0),
  protein_per_serving numeric(6,2) check (protein_per_serving is null or protein_per_serving >= 0),
  carbs_per_serving numeric(6,2) check (carbs_per_serving is null or carbs_per_serving >= 0),
  fat_per_serving numeric(6,2) check (fat_per_serving is null or fat_per_serving >= 0),
  source text not null default 'ai' check (source in ('ai', 'user', 'curated')),
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index recipes_curated_title_uidx
  on public.recipes (lower(title))
  where user_id is null and source = 'curated';

create index recipes_user_created_idx
  on public.recipes (user_id, created_at desc);

create index recipes_source_public_idx
  on public.recipes (source, is_public);

alter table public.meal_logs
  add constraint meal_logs_recipe_fk
  foreign key (recipe_id) references public.recipes(id) on delete set null;

create table public.recipe_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, recipe_id)
);

create table public.recipe_cooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  recipe_id uuid references public.recipes(id) on delete set null,
  cooked_on date not null,
  servings numeric(4,1) not null default 1 check (servings > 0 and servings <= 24),
  rating smallint check (rating is null or rating between 1 and 5),
  created_at timestamptz not null default now()
);

create index recipe_cooks_user_date_idx
  on public.recipe_cooks (user_id, cooked_on desc);

create table public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 140),
  quantity numeric(9,2) check (quantity is null or quantity >= 0),
  unit text,
  category text,
  recipe_id uuid references public.recipes(id) on delete set null,
  is_checked boolean not null default false,
  created_at timestamptz not null default now()
);

create index shopping_items_user_checked_idx
  on public.shopping_items (user_id, is_checked, created_at desc);

-- =====================================================================
-- Row Level Security (Default deny)
-- =====================================================================

alter table public.pantry_items enable row level security;
alter table public.recipes enable row level security;
alter table public.recipe_favorites enable row level security;
alter table public.recipe_cooks enable row level security;
alter table public.shopping_items enable row level security;

-- Pantry items: own rows only
create policy "own pantry items"
  on public.pantry_items
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Recipes: read own + is_public + global curated (user_id is null); write own only
create policy "read own public and curated recipes"
  on public.recipes
  for select
  to authenticated
  using (user_id = auth.uid() or is_public = true or user_id is null);

create policy "insert own recipes"
  on public.recipes
  for insert
  to authenticated
  with check (user_id = auth.uid() and source in ('ai', 'user'));

create policy "update own recipes"
  on public.recipes
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "delete own recipes"
  on public.recipes
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Recipe favorites: own rows only, and only for readable recipes
create policy "read own recipe favorites"
  on public.recipe_favorites
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "insert own recipe favorites"
  on public.recipe_favorites
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1
      from public.recipes r
      where r.id = recipe_id
        and (r.user_id = auth.uid() or r.is_public = true or r.user_id is null)
    )
  );

create policy "delete own recipe favorites"
  on public.recipe_favorites
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Recipe cooks: own rows only
create policy "own recipe cooks"
  on public.recipe_cooks
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      recipe_id is null
      or exists (
        select 1
        from public.recipes r
        where r.id = recipe_id
          and (r.user_id = auth.uid() or r.is_public = true or r.user_id is null)
      )
    )
  );

-- Shopping items: own rows only
create policy "own shopping items"
  on public.shopping_items
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (
      recipe_id is null
      or exists (
        select 1
        from public.recipes r
        where r.id = recipe_id
          and (r.user_id = auth.uid() or r.is_public = true or r.user_id is null)
      )
    )
  );
