-- Phase 2: Food database tables, indexes, RLS policies, generic_units seed, and search_foods RPC

-- Immutable wrapper around unaccent so generated stored columns (name_norm, alias_norm, search)
-- can be indexed with GIN.
create or replace function public.immutable_unaccent(input text)
returns text
language sql
immutable
parallel safe
strict
as $$
  select public.unaccent('public.unaccent'::regdictionary, input);
$$;

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  name_norm text generated always as (lower(public.immutable_unaccent(name))) stored,
  brand text,
  cuisine text,
  -- nutrition per 100 g (or per 100 ml for liquids when is_liquid = true)
  kcal_100 numeric(7,2) not null check (kcal_100 >= 0 and kcal_100 <= 950),
  protein_100 numeric(6,2) not null default 0 check (protein_100 >= 0),
  carbs_100 numeric(6,2) not null default 0 check (carbs_100 >= 0),
  fat_100 numeric(6,2) not null default 0 check (fat_100 >= 0),
  fiber_100 numeric(6,2) not null default 0 check (fiber_100 >= 0),
  sugar_100 numeric(6,2) check (sugar_100 is null or sugar_100 >= 0),
  sodium_mg_100 numeric(8,2) check (sodium_mg_100 is null or sodium_mg_100 >= 0),
  is_liquid boolean not null default false,
  default_serving_g numeric(7,2) not null default 100 check (default_serving_g > 0),
  default_serving_label text not null default '100 g',
  source food_source_t not null default 'user',
  source_ref text,
  verified boolean not null default false,
  confidence numeric(3,2) check (confidence is null or (confidence >= 0 and confidence <= 1)),
  created_by uuid references auth.users(id) on delete set null,
  merged_into uuid references public.foods(id) on delete set null,
  search tsvector generated always as (
    to_tsvector('simple', lower(public.immutable_unaccent(name || ' ' || coalesce(brand, ''))))
  ) stored,
  created_at timestamptz not null default now(),
  unique (name_norm, brand, source)
);

create index foods_trgm_idx on public.foods using gin (name_norm gin_trgm_ops);
create index foods_search_idx on public.foods using gin (search);
create index foods_verified_idx on public.foods (verified, source);
create index foods_created_by_idx on public.foods (created_by) where created_by is not null;
create unique index foods_source_ref_uidx on public.foods (source, source_ref) where source_ref is not null;

-- Alternate names: e.g. "chapati" = "roti" = "phulka"
create table public.food_aliases (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references public.foods(id) on delete cascade,
  alias text not null,
  alias_norm text generated always as (lower(public.immutable_unaccent(alias))) stored,
  unique (food_id, alias_norm)
);

create index food_alias_trgm_idx on public.food_aliases using gin (alias_norm gin_trgm_ops);
create index food_aliases_food_id_idx on public.food_aliases (food_id);

-- Household units: "1 piece = 40 g", "1 cup = 200 g", "1 tbsp = 15 g"
create table public.food_units (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references public.foods(id) on delete cascade,
  unit text not null,
  grams numeric(8,2) not null check (grams > 0),
  unique (food_id, unit)
);

create index food_units_food_id_idx on public.food_units (food_id);

-- Generic unit fallbacks when a food has no specific unit.
-- Intentionally excludes 'piece' and 'slice' (food-specific via food_units or default_serving_g).
create table public.generic_units (
  unit text primary key,
  grams numeric(8,2) not null check (grams > 0),
  note text
);

insert into public.generic_units (unit, grams, note) values
  ('g', 1, 'Gram'),
  ('ml', 1, 'Milliliter (water-equivalent fallback)'),
  ('tsp', 5, 'Teaspoon'),
  ('tbsp', 15, 'Tablespoon'),
  ('cup', 240, 'Standard cup'),
  ('glass', 250, 'Standard glass'),
  ('bowl', 250, 'Standard medium bowl')
on conflict (unit) do nothing;

-- User favorites
create table public.food_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  food_id uuid not null references public.foods(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, food_id)
);

create index food_favorites_user_idx on public.food_favorites (user_id, created_at desc);

-- Reports for incorrect nutrition values or community review requests
create table public.food_reports (
  id uuid primary key default gen_random_uuid(),
  food_id uuid not null references public.foods(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  suggested jsonb,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create index food_reports_food_idx on public.food_reports (food_id);
create index food_reports_user_idx on public.food_reports (user_id);

-- =====================================================================
-- Row Level Security
-- =====================================================================

alter table public.foods enable row level security;
alter table public.food_aliases enable row level security;
alter table public.food_units enable row level security;
alter table public.generic_units enable row level security;
alter table public.food_favorites enable row level security;
alter table public.food_reports enable row level security;

-- Helper check for admin role
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- foods:
-- Authenticated users can read all non-merged public/verified/seed/ai foods plus their own unverified custom foods.
-- Unverified user custom foods stay private to their creator (and admins) until verified.
create policy "read foods"
  on public.foods
  for select
  to authenticated
  using (
    (
      merged_into is null
      and (
        source <> 'user'
        or verified = true
        or created_by = auth.uid()
      )
    )
    or public.is_admin()
  );

create policy "insert own custom foods"
  on public.foods
  for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and source = 'user'
    and verified = false
    and merged_into is null
  );

create policy "update own unverified foods"
  on public.foods
  for update
  to authenticated
  using (
    (created_by = auth.uid() and verified = false)
    or public.is_admin()
  )
  with check (
    (created_by = auth.uid() and source = 'user' and verified = false)
    or public.is_admin()
  );

create policy "delete own unverified foods"
  on public.foods
  for delete
  to authenticated
  using (
    (created_by = auth.uid() and verified = false)
    or public.is_admin()
  );

-- food_aliases: mirror visibility and creator-edit rules of parent foods row
create policy "read food aliases"
  on public.food_aliases
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
    )
  );

create policy "insert own food aliases"
  on public.food_aliases
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

create policy "update own food aliases"
  on public.food_aliases
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

create policy "delete own food aliases"
  on public.food_aliases
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

-- food_units: mirror visibility and creator-edit rules of parent foods row
create policy "read food units"
  on public.food_units
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
    )
  );

create policy "insert own food units"
  on public.food_units
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

create policy "update own food units"
  on public.food_units
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  )
  with check (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

create policy "delete own food units"
  on public.food_units
  for delete
  to authenticated
  using (
    exists (
      select 1
      from public.foods f
      where f.id = food_id
        and ((f.created_by = auth.uid() and f.verified = false) or public.is_admin())
    )
  );

-- generic_units: read-only for authenticated users, admin write
create policy "read generic units"
  on public.generic_units
  for select
  to authenticated
  using (true);

create policy "admin manage generic units"
  on public.generic_units
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- food_favorites: private per user
create policy "own food favorites"
  on public.food_favorites
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- food_reports: user can insert and read own; admins can read/manage all
create policy "insert own food reports"
  on public.food_reports
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "read own food reports"
  on public.food_reports
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "admin update food reports"
  on public.food_reports
  for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "admin delete food reports"
  on public.food_reports
  for delete
  to authenticated
  using (public.is_admin());

-- =====================================================================
-- Deterministic fuzzy food search RPC
-- Rank: exact alias > exact name > prefix > substring > trigram similarity
-- =====================================================================

create or replace function public.search_foods(q text, lim int default 15)
returns table (
  id uuid,
  name text,
  brand text,
  cuisine text,
  kcal_100 numeric,
  protein_100 numeric,
  carbs_100 numeric,
  fat_100 numeric,
  fiber_100 numeric,
  is_liquid boolean,
  default_serving_g numeric,
  default_serving_label text,
  source food_source_t,
  verified boolean,
  score real
)
language sql
stable
set search_path = public, extensions
as $$
  with qn as (
    select
      norm,
      replace(replace(replace(norm, '\', '\\'), '%', '\%'), '_', '\_') as escaped
    from (
      select trim(regexp_replace(lower(public.immutable_unaccent(coalesce(q, ''))), '\s+', ' ', 'g')) as norm
    ) s
  ),
  matched_by_food as (
    select
      f.id as food_id,
      case
        when f.name_norm = qn.norm then 1.01::real
        when f.name_norm like qn.escaped || '%' escape '\' then 0.92::real
        when f.name_norm like '%' || qn.escaped || '%' escape '\' then 0.78::real
        else greatest(
          similarity(f.name_norm, qn.norm),
          word_similarity(qn.norm, f.name_norm) * 0.85::real
        )::real
      end as rank_score
    from public.foods f, qn
    where qn.norm <> ''
      and f.merged_into is null
      and (
        f.name_norm = qn.norm
        or f.name_norm ilike '%' || qn.escaped || '%' escape '\'
        or f.name_norm % qn.norm
        or f.search @@ plainto_tsquery('simple', qn.norm)
      )
  ),
  matched_by_alias as (
    select
      a.food_id,
      max(
        case
          when a.alias_norm = qn.norm then 1.05::real
          when a.alias_norm like qn.escaped || '%' escape '\' then 0.94::real
          when a.alias_norm like '%' || qn.escaped || '%' escape '\' then 0.80::real
          else similarity(a.alias_norm, qn.norm)::real
        end
      )::real as rank_score
    from public.food_aliases a, qn
    where qn.norm <> ''
      and (
        a.alias_norm = qn.norm
        or a.alias_norm ilike '%' || qn.escaped || '%' escape '\'
        or a.alias_norm % qn.norm
      )
    group by a.food_id
  ),
  combined as (
    select food_id, max(rank_score) as rank_score
    from (
      select food_id, rank_score from matched_by_food
      union all
      select food_id, rank_score from matched_by_alias
    ) u
    group by food_id
  )
  select
    f.id,
    f.name,
    f.brand,
    f.cuisine,
    f.kcal_100,
    f.protein_100,
    f.carbs_100,
    f.fat_100,
    f.fiber_100,
    f.is_liquid,
    f.default_serving_g,
    f.default_serving_label,
    f.source,
    f.verified,
    least(c.rank_score, 1.0::real)::real as score
  from combined c
  join public.foods f on f.id = c.food_id
  where f.merged_into is null
  order by
    (c.rank_score >= 1.0) desc,
    f.verified desc,
    c.rank_score desc,
    length(f.name) asc,
    f.name asc
  limit greatest(1, least(coalesce(lim, 15), 50));
$$;

revoke all on function public.search_foods(text, int) from public;
grant execute on function public.search_foods(text, int) to authenticated;
