-- Phase 9: System tables (push_subscriptions, reminder_settings, notifications, weekly_reviews),
-- RLS policies, reaction-to-notification trigger, weekly review stats RPC, and admin moderation RPCs.

-- 1. Web Push Subscriptions
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text unique not null,
  keys jsonb not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id, created_at desc);

alter table public.push_subscriptions enable row level security;

create policy "own push subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 2. Reminder Settings
create table public.reminder_settings (
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (
    type in ('water', 'breakfast', 'lunch', 'dinner', 'gym', 'bedtime', 'weigh_in', 'streak_risk')
  ),
  enabled boolean not null default true,
  time_local time not null default '09:00',
  end_time_local time,
  interval_minutes int check (
    interval_minutes is null or (interval_minutes >= 30 and interval_minutes <= 720)
  ),
  days smallint[] not null default '{1,2,3,4,5,6,7}',
  last_sent_slot text,
  updated_at timestamptz not null default now(),
  primary key (user_id, type)
);

create index reminder_settings_enabled_idx on public.reminder_settings (enabled, type);

alter table public.reminder_settings enable row level security;

create policy "own reminder settings"
  on public.reminder_settings
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 3. In-App Notification Center
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (char_length(btrim(type)) between 1 and 40),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text,
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index notifications_user_unread_idx
  on public.notifications (user_id, read_at)
  where read_at is null;

alter table public.notifications enable row level security;

create policy "own notifications"
  on public.notifications
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Automatically notify recipients when a group member sends a cheer/reaction
create or replace function public.notify_on_reaction()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_group_name text;
  v_title text;
  v_body text;
begin
  if new.from_user = new.to_user then
    return new;
  end if;

  select coalesce(nullif(btrim(p.display_name), ''), '@' || p.username::text, 'A friend')
    into v_sender_name
  from public.profiles p
  where p.id = new.from_user;

  if new.group_id is not null then
    select g.name into v_group_name
    from public.groups g
    where g.id = new.group_id;
  end if;

  v_title := coalesce(v_sender_name, 'A friend') || ' cheered your progress';
  v_body := trim(
    coalesce(new.emoji || ' ', '') ||
    coalesce(nullif(btrim(new.message), ''), 'Keep going!') ||
    case when v_group_name is not null then ' in ' || v_group_name else '' end
  );

  insert into public.notifications (user_id, type, title, body, data)
  values (
    new.to_user,
    'reaction',
    left(v_title, 160),
    left(v_body, 280),
    jsonb_build_object(
      'group_id', new.group_id,
      'from_user', new.from_user,
      'event_type', new.event_type,
      'event_ref', new.event_ref,
      'href', case when new.group_id is not null then '/groups/' || new.group_id::text else '/groups' end
    )
  );

  return new;
end;
$$;

drop trigger if exists reactions_create_notification on public.reactions;
create trigger reactions_create_notification
  after insert on public.reactions
  for each row
  execute function public.notify_on_reaction();

-- 4. Weekly Reviews
create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  stats jsonb not null,
  ai_insights jsonb,
  challenge_created_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index weekly_reviews_user_week_idx
  on public.weekly_reviews (user_id, week_start desc);

alter table public.weekly_reviews enable row level security;

create policy "own weekly reviews"
  on public.weekly_reviews
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- 5. SQL Weekly Review Stats RPC (runs strictly for auth.uid())
create or replace function public.get_weekly_review_stats(p_week_start date)
returns jsonb
language plpgsql
security invoker
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_week_end date := p_week_start + 6;
  v_calorie_target int := 2000;
  v_water_target int := 2500;
  v_daily_calories jsonb;
  v_avg_kcal numeric := 0;
  v_avg_protein numeric := 0;
  v_avg_carbs numeric := 0;
  v_avg_fat numeric := 0;
  v_avg_fiber numeric := 0;
  v_logging_days int := 0;
  v_days_on_target int := 0;
  v_total_meals int := 0;
  v_home_meals int := 0;
  v_workouts_count int := 0;
  v_workout_minutes int := 0;
  v_water_days int := 0;
  v_avg_sleep_hours numeric;
  v_avg_mood numeric;
  v_avg_energy numeric;
  v_weight_start numeric;
  v_weight_end numeric;
  v_habit_done int := 0;
  v_habit_scheduled int := 0;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select
    coalesce(p.calorie_target, 2000),
    coalesce(p.water_target_ml, 2500)
  into v_calorie_target, v_water_target
  from public.profiles p
  where p.id = v_uid;

  with days as (
    select generate_series(p_week_start, v_week_end, interval '1 day')::date as d
  ),
  daily_meal as (
    select
      ml.log_date,
      coalesce(sum(i.kcal), 0) as kcal,
      coalesce(sum(i.protein_g), 0) as protein_g,
      coalesce(sum(i.carbs_g), 0) as carbs_g,
      coalesce(sum(i.fat_g), 0) as fat_g,
      coalesce(sum(i.fiber_g), 0) as fiber_g,
      count(distinct ml.id) as meal_count
    from public.meal_logs ml
    left join public.meal_log_items i on i.meal_log_id = ml.id
    where ml.user_id = v_uid
      and ml.log_date between p_week_start and v_week_end
    group by ml.log_date
  )
  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'date', to_char(days.d, 'YYYY-MM-DD'),
          'kcal', round(coalesce(dm.kcal, 0)::numeric, 0),
          'protein_g', round(coalesce(dm.protein_g, 0)::numeric, 1),
          'carbs_g', round(coalesce(dm.carbs_g, 0)::numeric, 1),
          'fat_g', round(coalesce(dm.fat_g, 0)::numeric, 1),
          'fiber_g', round(coalesce(dm.fiber_g, 0)::numeric, 1),
          'logged', coalesce(dm.meal_count, 0) > 0
        )
        order by days.d
      ),
      '[]'::jsonb
    ),
    coalesce(round(avg(dm.kcal) filter (where coalesce(dm.meal_count, 0) > 0), 0), 0),
    coalesce(round(avg(dm.protein_g) filter (where coalesce(dm.meal_count, 0) > 0), 1), 0),
    coalesce(round(avg(dm.carbs_g) filter (where coalesce(dm.meal_count, 0) > 0), 1), 0),
    coalesce(round(avg(dm.fat_g) filter (where coalesce(dm.meal_count, 0) > 0), 1), 0),
    coalesce(round(avg(dm.fiber_g) filter (where coalesce(dm.meal_count, 0) > 0), 1), 0),
    count(*) filter (where coalesce(dm.meal_count, 0) > 0)::int,
    count(*) filter (
      where coalesce(dm.meal_count, 0) > 0
        and dm.kcal between v_calorie_target * 0.85 and v_calorie_target * 1.15
    )::int
  into
    v_daily_calories,
    v_avg_kcal,
    v_avg_protein,
    v_avg_carbs,
    v_avg_fat,
    v_avg_fiber,
    v_logging_days,
    v_days_on_target
  from days
  left join daily_meal dm on dm.log_date = days.d;

  select
    count(*)::int,
    count(*) filter (where ml.is_home_cooked)::int
  into v_total_meals, v_home_meals
  from public.meal_logs ml
  where ml.user_id = v_uid
    and ml.log_date between p_week_start and v_week_end;

  select
    count(*)::int,
    coalesce(
      sum(
        case
          when ws.ended_at is not null and ws.ended_at > ws.started_at
            then greatest(1, round(extract(epoch from (ws.ended_at - ws.started_at)) / 60.0))::int
          else 0
        end
      ),
      0
    )::int
  into v_workouts_count, v_workout_minutes
  from public.workout_sessions ws
  where ws.user_id = v_uid
    and ws.log_date between p_week_start and v_week_end;

  select count(*)::int
  into v_water_days
  from (
    select wl.log_date
    from public.water_logs wl
    where wl.user_id = v_uid
      and wl.log_date between p_week_start and v_week_end
    group by wl.log_date
    having sum(wl.amount_ml) >= v_water_target
  ) w;

  select
    round(avg(dc.sleep_hours) filter (where dc.sleep_hours is not null), 2),
    round(avg(dc.mood) filter (where dc.mood is not null), 2),
    round(avg(dc.energy) filter (where dc.energy is not null), 2)
  into v_avg_sleep_hours, v_avg_mood, v_avg_energy
  from public.daily_checkins dc
  where dc.user_id = v_uid
    and dc.log_date between p_week_start and v_week_end;

  select wl.weight_kg
  into v_weight_start
  from public.weight_logs wl
  where wl.user_id = v_uid
    and wl.log_date between p_week_start - 7 and v_week_end
  order by wl.log_date asc
  limit 1;

  select wl.weight_kg
  into v_weight_end
  from public.weight_logs wl
  where wl.user_id = v_uid
    and wl.log_date between p_week_start and v_week_end
  order by wl.log_date desc
  limit 1;

  select
    count(*) filter (where hl.status = 'done')::int,
    greatest(count(*)::int, (select count(*) * 7 from public.habits h where h.user_id = v_uid and h.is_active))
  into v_habit_done, v_habit_scheduled
  from public.habit_logs hl
  where hl.user_id = v_uid
    and hl.log_date between p_week_start and v_week_end
    and hl.status <> 'skipped_protected';

  return jsonb_build_object(
    'week_start', to_char(p_week_start, 'YYYY-MM-DD'),
    'week_end', to_char(v_week_end, 'YYYY-MM-DD'),
    'calorie_target', v_calorie_target,
    'water_target_ml', v_water_target,
    'avg_kcal', v_avg_kcal,
    'avg_protein_g', v_avg_protein,
    'avg_carbs_g', v_avg_carbs,
    'avg_fat_g', v_avg_fat,
    'avg_fiber_g', v_avg_fiber,
    'logging_days', v_logging_days,
    'days_on_target', v_days_on_target,
    'total_meals', v_total_meals,
    'home_meals', v_home_meals,
    'workouts_count', v_workouts_count,
    'workout_minutes', v_workout_minutes,
    'water_days', v_water_days,
    'avg_sleep_hours', v_avg_sleep_hours,
    'avg_mood', v_avg_mood,
    'avg_energy', v_avg_energy,
    'weight_delta_kg', case
      when v_weight_start is not null and v_weight_end is not null
        then round((v_weight_end - v_weight_start)::numeric, 2)
      else null
    end,
    'habit_done_count', v_habit_done,
    'habit_scheduled_count', v_habit_scheduled,
    'daily_calories', v_daily_calories
  );
end;
$$;

revoke all on function public.get_weekly_review_stats(date) from public;
grant execute on function public.get_weekly_review_stats(date) to authenticated;

-- 6. Admin Moderation RPCs (strictly gated by public.is_admin())
create or replace function public.admin_list_moderation_foods(p_limit int default 100)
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
  confidence numeric,
  created_at timestamptz,
  usage_count bigint,
  open_report_count bigint
)
language plpgsql
security definer
set search_path = public
stable
as $$
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  return query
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
    f.confidence,
    f.created_at,
    coalesce(u.cnt, 0)::bigint as usage_count,
    coalesce(r.cnt, 0)::bigint as open_report_count
  from public.foods f
  left join (
    select mli.food_id, count(*) as cnt
    from public.meal_log_items mli
    where mli.food_id is not null
    group by mli.food_id
  ) u on u.food_id = f.id
  left join (
    select fr.food_id, count(*) as cnt
    from public.food_reports fr
    where fr.status = 'open'
    group by fr.food_id
  ) r on r.food_id = f.id
  where f.merged_into is null
    and (
      (f.source = 'ai' and f.verified = false)
      or coalesce(r.cnt, 0) > 0
    )
  order by coalesce(r.cnt, 0) desc, coalesce(u.cnt, 0) desc, f.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 250));
end;
$$;

revoke all on function public.admin_list_moderation_foods(int) from public;
grant execute on function public.admin_list_moderation_foods(int) to authenticated;

create or replace function public.admin_merge_food(p_source_id uuid, p_target_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source_name text;
begin
  if not public.is_admin() then
    raise exception 'Admin access required';
  end if;

  if p_source_id is null or p_target_id is null or p_source_id = p_target_id then
    raise exception 'Source and target food must be distinct';
  end if;

  select f.name into v_source_name
  from public.foods f
  where f.id = p_source_id;

  if v_source_name is null then
    raise exception 'Source food not found';
  end if;

  if not exists (
    select 1 from public.foods f where f.id = p_target_id and f.merged_into is null
  ) then
    raise exception 'Target food not found or already merged';
  end if;

  -- Move aliases safely without hitting unique (food_id, alias_norm)
  insert into public.food_aliases (food_id, alias)
  select p_target_id, a.alias
  from public.food_aliases a
  where a.food_id = p_source_id
  on conflict (food_id, alias_norm) do nothing;

  -- Also preserve source food name as an alias on the target
  insert into public.food_aliases (food_id, alias)
  values (p_target_id, v_source_name)
  on conflict (food_id, alias_norm) do nothing;

  -- Move household units where target doesn't already define the unit
  insert into public.food_units (food_id, unit, grams)
  select p_target_id, u.unit, u.grams
  from public.food_units u
  where u.food_id = p_source_id
  on conflict (food_id, unit) do nothing;

  -- Mark source as merged and close open reports
  update public.foods
  set merged_into = p_target_id
  where id = p_source_id;

  update public.food_reports
  set status = 'resolved'
  where food_id = p_source_id
    and status = 'open';
end;
$$;

revoke all on function public.admin_merge_food(uuid, uuid) from public;
grant execute on function public.admin_merge_food(uuid, uuid) to authenticated;
