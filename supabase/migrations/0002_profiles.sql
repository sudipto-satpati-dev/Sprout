-- Phase 1: Profiles table and auth.users auto-provisioning trigger

create table public.profiles (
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
  unit_system text default 'metric' check (unit_system in ('metric', 'imperial')),
  timezone text not null default 'UTC',
  theme text default 'system' check (theme in ('light', 'dark', 'system')),
  hide_calories boolean default false,
  onboarded boolean default false,
  created_at timestamptz default now()
);

create or replace function public.sanitize_username_base(raw_text text)
returns text
language sql
immutable
as $$
  select coalesce(
    nullif(
      left(
        trim(both '_' from regexp_replace(
          regexp_replace(lower(coalesce(raw_text, '')), '[^a-z0-9_]+', '_', 'g'),
          '_+', '_', 'g'
        )),
        15
      ),
      ''
    ),
    'sprout'
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  requested_username text;
  email_local text;
  base_name text;
  candidate text;
  attempt int := 0;
  resolved_display_name text;
  resolved_avatar_url text;
begin
  requested_username := lower(trim(coalesce(new.raw_user_meta_data ->> 'username', '')));

  if requested_username ~ '^[a-z0-9_]{3,20}$'
     and not exists (select 1 from public.profiles p where p.username = requested_username) then
    candidate := requested_username;
  else
    email_local := split_part(coalesce(new.email, 'sprout'), '@', 1);
    base_name := public.sanitize_username_base(email_local);

    if char_length(base_name) < 3 then
      base_name := rpad(base_name, 3, '0');
    end if;

    candidate := base_name;

    while exists (select 1 from public.profiles p where p.username = candidate) loop
      attempt := attempt + 1;
      if attempt > 15 then
        candidate := 'u_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
        exit;
      end if;
      candidate := left(base_name, 15) || '_' || lpad(floor(random() * 10000)::int::text, 4, '0');
    end loop;
  end if;

  resolved_display_name := nullif(
    trim(
      coalesce(
        new.raw_user_meta_data ->> 'display_name',
        new.raw_user_meta_data ->> 'full_name',
        new.raw_user_meta_data ->> 'name',
        ''
      )
    ),
    ''
  );

  resolved_avatar_url := nullif(trim(coalesce(new.raw_user_meta_data ->> 'avatar_url', '')), '');

  insert into public.profiles (id, username, display_name, avatar_url)
  values (new.id, candidate, resolved_display_name, resolved_avatar_url);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
