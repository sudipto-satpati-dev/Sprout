-- Phase 8 fix: In PostgreSQL, LEAST(NULL, cap) returns cap instead of NULL.
-- Wrap nullable unshared metrics in COALESCE(..., 0) inside LEAST(...) so private
-- categories always contribute 0 points to group_leaderboard.score.

create or replace function public.group_leaderboard(p_group uuid, p_week_start date)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  role group_role_t,
  share_settings jsonb,
  score numeric,
  workouts int,
  habit_pct numeric,
  water_days int,
  logging_days int,
  streak int,
  home_meals int
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_week_end date := p_week_start + 6;
begin
  if v_uid is null or not public.is_group_member(p_group) then
    raise exception 'Not a member of this group';
  end if;

  return query
  with members as (
    select
      gm.user_id,
      p.username::text as username,
      p.display_name,
      p.avatar_url,
      gm.role,
      gm.share_settings,
      coalesce(p.water_target_ml, 2500) as water_target_ml,
      (now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::date as local_today,
      coalesce((gm.share_settings ->> 'workouts')::boolean, false) as share_workouts,
      coalesce((gm.share_settings ->> 'habits')::boolean, false) as share_habits,
      coalesce((gm.share_settings ->> 'water')::boolean, false) as share_water,
      coalesce((gm.share_settings ->> 'calories')::boolean, false) as share_calories,
      coalesce((gm.share_settings ->> 'streaks')::boolean, false) as share_streaks,
      coalesce((gm.share_settings ->> 'home_cooking')::boolean, false) as share_home_cooking
    from public.group_members gm
    join public.profiles p on p.id = gm.user_id
    where gm.group_id = p_group
  ),
  raw_metrics as (
    select
      m.user_id,
      m.username,
      m.display_name,
      m.avatar_url,
      m.role,
      m.share_settings,
      m.local_today,
      m.share_workouts,
      m.share_habits,
      m.share_water,
      m.share_calories,
      m.share_streaks,
      m.share_home_cooking,
      case
        when m.share_workouts then (
          select count(*)::int
          from public.workout_sessions ws
          where ws.user_id = m.user_id
            and ws.log_date between p_week_start and v_week_end
        )
        else null
      end as workouts_val,
      case
        when m.share_habits then (
          with active_habits as (
            select h.id
            from public.habits h
            where h.user_id = m.user_id and h.is_active = true
          ),
          habit_count as (
            select count(*)::int as cnt from active_habits
          ),
          done_count as (
            select count(*)::int as cnt
            from public.habit_logs hl
            join active_habits ah on ah.id = hl.habit_id
            where hl.user_id = m.user_id
              and hl.log_date between p_week_start and v_week_end
              and hl.status in ('done', 'skipped_protected')
          )
          select
            case
              when (select cnt from habit_count) = 0 then 0::numeric
              else round(
                least(
                  100.0,
                  ((select cnt from done_count)::numeric * 100.0)
                  / ((select cnt from habit_count) * greatest(1, least(7, (m.local_today - p_week_start + 1))))
                ),
                1
              )
            end
        )
        else null
      end as habit_pct_val,
      case
        when m.share_water then (
          select count(*)::int
          from (
            select wl.log_date
            from public.water_logs wl
            where wl.user_id = m.user_id
              and wl.log_date between p_week_start and v_week_end
            group by wl.log_date
            having sum(wl.amount_ml) >= m.water_target_ml
          ) wd
        )
        else null
      end as water_days_val,
      case
        when m.share_calories then (
          select count(distinct ml.log_date)::int
          from public.meal_logs ml
          where ml.user_id = m.user_id
            and ml.log_date between p_week_start and v_week_end
        )
        else null
      end as logging_days_val,
      case
        when m.share_streaks then (
          with active_days as (
            select distinct hl.log_date as d
            from public.habit_logs hl
            where hl.user_id = m.user_id
              and hl.status in ('done', 'skipped_protected')
              and hl.log_date <= v_week_end
            union
            select distinct dc.log_date as d
            from public.daily_checkins dc
            where dc.user_id = m.user_id
              and (dc.is_rest_day = true or dc.is_sick_day = true)
              and dc.log_date <= v_week_end
          ),
          ordered_desc as (
            select d, row_number() over (order by d desc) as rn
            from active_days
          ),
          anchor as (
            select max(d) as latest_d from active_days
          )
          select
            case
              when (select latest_d from anchor) is null then 0
              when (select latest_d from anchor) < (least(v_week_end, m.local_today) - 1) then 0
              else (
                select count(*)::int
                from ordered_desc od, anchor a
                where od.d = a.latest_d - (od.rn::int - 1)
              )
            end
        )
        else null
      end as streak_val,
      case
        when m.share_home_cooking then (
          select count(*)::int
          from public.meal_logs ml
          where ml.user_id = m.user_id
            and ml.log_date between p_week_start and v_week_end
            and ml.is_home_cooked = true
        )
        else null
      end as home_meals_val
    from members m
  )
  select
    rm.user_id,
    rm.username,
    rm.display_name,
    rm.avatar_url,
    rm.role,
    rm.share_settings,
    round(
      least(coalesce(rm.workouts_val, 0), 7) * 10.0
      + coalesce(rm.habit_pct_val, 0) * 0.5
      + least(coalesce(rm.water_days_val, 0), 7) * 3.0
      + least(coalesce(rm.logging_days_val, 0), 7) * 2.0
      + least(coalesce(rm.home_meals_val, 0), 21) * 1.0,
      1
    ) as score,
    rm.workouts_val as workouts,
    rm.habit_pct_val as habit_pct,
    rm.water_days_val as water_days,
    rm.logging_days_val as logging_days,
    rm.streak_val as streak,
    rm.home_meals_val as home_meals
  from raw_metrics rm
  order by score desc, rm.username asc;
end;
$$;
