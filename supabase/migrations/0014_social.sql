-- Phase 8: Social (friendships, groups, group_members, challenges, reactions, activity_events)
-- Includes strict RLS policies, join_group, group_leaderboard, group_feed, group_challenges_progress, and friends_summary.

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  check (requester_id <> addressee_id),
  unique (requester_id, addressee_id)
);

-- Prevent inverse duplicate rows (A->B and B->A)
create unique index friendships_pair_uidx
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index friendships_requester_idx on public.friendships (requester_id, status);
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  icon text not null default 'run' check (icon in ('run', 'dumbbell', 'utensils', 'flame', 'sprout')),
  owner_id uuid not null references auth.users(id) on delete cascade,
  invite_code text unique not null default upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8)),
  created_at timestamptz not null default now()
);

create index groups_owner_idx on public.groups (owner_id, created_at desc);

create table public.group_members (
  group_id uuid not null references public.groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role group_role_t not null default 'member',
  share_settings jsonb not null default
    '{"habits":true,"workouts":true,"water":true,"streaks":true,"calories":false,"weight":false,"photos":false,"home_cooking":true}'::jsonb,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create index group_members_user_idx on public.group_members (user_id, joined_at desc);

create table public.challenges (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  metric text not null check (metric in ('workouts', 'water_days', 'habit_completion', 'logging_days', 'home_meals', 'steps', 'sleep_days')),
  target numeric(8,2) not null check (target > 0),
  starts_on date not null,
  ends_on date not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

create index challenges_group_dates_idx on public.challenges (group_id, ends_on desc, starts_on desc);

create table public.activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (char_length(btrim(type)) between 1 and 60),
  payload jsonb not null default '{}'::jsonb,
  visibility_key text not null check (visibility_key in ('habits', 'workouts', 'water', 'streaks', 'calories', 'weight', 'photos', 'home_cooking')),
  created_at timestamptz not null default now()
);

create index activity_events_user_created_idx on public.activity_events (user_id, created_at desc);

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  group_id uuid references public.groups(id) on delete cascade,
  from_user uuid not null references auth.users(id) on delete cascade,
  to_user uuid not null references auth.users(id) on delete cascade,
  event_type text not null check (char_length(btrim(event_type)) between 1 and 60),
  event_ref uuid references public.activity_events(id) on delete cascade,
  emoji text check (emoji is null or char_length(emoji) <= 16),
  message text check (message is null or char_length(message) <= 140),
  created_at timestamptz not null default now()
);

create index reactions_group_created_idx on public.reactions (group_id, created_at desc);
create index reactions_event_ref_idx on public.reactions (event_ref) where event_ref is not null;

-- =====================================================================
-- Helper functions & Triggers
-- =====================================================================

create or replace function public.is_group_member(gid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1
    from public.group_members gm
    where gm.group_id = gid
      and gm.user_id = auth.uid()
  );
$$;

revoke all on function public.is_group_member(uuid) from public;
grant execute on function public.is_group_member(uuid) to authenticated;

-- Auto-insert the group owner as an 'owner' member upon group creation.
create or replace function public.add_group_owner_member()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.group_members (group_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict (group_id, user_id) do nothing;
  return new;
end;
$$;

create trigger groups_add_owner_member
  after insert on public.groups
  for each row execute function public.add_group_owner_member();

-- Prevent members from escalating their own role or reassigning membership keys.
create or replace function public.guard_group_member_update()
returns trigger
language plpgsql
as $$
begin
  if auth.role() = 'authenticated' then
    if new.group_id is distinct from old.group_id or new.user_id is distinct from old.user_id then
      raise exception 'Cannot change group membership identity';
    end if;
    if new.role is distinct from old.role then
      if not exists (
        select 1
        from public.groups g
        where g.id = old.group_id
          and g.owner_id = auth.uid()
      ) then
        raise exception 'Only the group owner can change member roles';
      end if;
    end if;
  end if;
  return new;
end;
$$;

create trigger group_members_guard_update
  before update on public.group_members
  for each row execute function public.guard_group_member_update();

-- =====================================================================
-- Row Level Security (Default deny)
-- =====================================================================

alter table public.friendships enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.challenges enable row level security;
alter table public.activity_events enable row level security;
alter table public.reactions enable row level security;

-- Friendships
create policy "read own friendships"
  on public.friendships
  for select
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

create policy "create pending friendship"
  on public.friendships
  for insert
  to authenticated
  with check (requester_id = auth.uid() and status = 'pending');

create policy "addressee respond friendship"
  on public.friendships
  for update
  to authenticated
  using (addressee_id = auth.uid())
  with check (addressee_id = auth.uid() and status in ('accepted', 'blocked'));

create policy "requester block friendship"
  on public.friendships
  for update
  to authenticated
  using (requester_id = auth.uid())
  with check (requester_id = auth.uid() and status = 'blocked');

create policy "delete own friendship"
  on public.friendships
  for delete
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- Groups
create policy "members or owner read group"
  on public.groups
  for select
  to authenticated
  using (owner_id = auth.uid() or public.is_group_member(id));

create policy "create own group"
  on public.groups
  for insert
  to authenticated
  with check (owner_id = auth.uid());

create policy "owner update group"
  on public.groups
  for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

create policy "owner delete group"
  on public.groups
  for delete
  to authenticated
  using (owner_id = auth.uid());

-- Group members (no direct INSERT for authenticated; use join_group RPC or group creation trigger)
create policy "members read group members"
  on public.group_members
  for select
  to authenticated
  using (public.is_group_member(group_id));

create policy "update own membership share settings"
  on public.group_members
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "leave group or admin remove member"
  on public.group_members
  for delete
  to authenticated
  using (
    (user_id = auth.uid() and role <> 'owner')
    or (
      role <> 'owner'
      and exists (
        select 1
        from public.group_members gm
        where gm.group_id = group_members.group_id
          and gm.user_id = auth.uid()
          and gm.role in ('owner', 'admin')
      )
    )
  );

-- Challenges
create policy "members read group challenges"
  on public.challenges
  for select
  to authenticated
  using (public.is_group_member(group_id));

create policy "members create group challenges"
  on public.challenges
  for insert
  to authenticated
  with check (public.is_group_member(group_id) and created_by = auth.uid());

create policy "creator or owner update group challenges"
  on public.challenges
  for update
  to authenticated
  using (
    created_by = auth.uid()
    or exists (
      select 1 from public.groups g
      where g.id = challenges.group_id and g.owner_id = auth.uid()
    )
  )
  with check (
    created_by = auth.uid()
    or exists (
      select 1 from public.groups g
      where g.id = challenges.group_id and g.owner_id = auth.uid()
    )
  );

create policy "creator or owner delete group challenges"
  on public.challenges
  for delete
  to authenticated
  using (
    created_by = auth.uid()
    or exists (
      select 1 from public.groups g
      where g.id = challenges.group_id and g.owner_id = auth.uid()
    )
  );

-- Activity events: visible to self OR shared-group members ONLY when author's share_settings[visibility_key] = true
create policy "read own or shared activity events"
  on public.activity_events
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1
      from public.group_members gm_author
      join public.group_members gm_viewer
        on gm_viewer.group_id = gm_author.group_id
      where gm_author.user_id = activity_events.user_id
        and gm_viewer.user_id = auth.uid()
        and coalesce((gm_author.share_settings ->> activity_events.visibility_key)::boolean, false) = true
    )
  );

create policy "insert own activity events"
  on public.activity_events
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "delete own activity events"
  on public.activity_events
  for delete
  to authenticated
  using (user_id = auth.uid());

-- Reactions: readable by participants or group members; insertable by group members or accepted friends
create policy "read reactions"
  on public.reactions
  for select
  to authenticated
  using (
    from_user = auth.uid()
    or to_user = auth.uid()
    or (group_id is not null and public.is_group_member(group_id))
  );

create policy "insert reactions"
  on public.reactions
  for insert
  to authenticated
  with check (
    from_user = auth.uid()
    and (
      (
        group_id is not null
        and public.is_group_member(group_id)
        and exists (
          select 1
          from public.group_members gm
          where gm.group_id = reactions.group_id
            and gm.user_id = reactions.to_user
        )
      )
      or (
        group_id is null
        and exists (
          select 1
          from public.friendships f
          where f.status = 'accepted'
            and (
              (f.requester_id = auth.uid() and f.addressee_id = reactions.to_user)
              or (f.addressee_id = auth.uid() and f.requester_id = reactions.to_user)
            )
        )
      )
    )
  );

create policy "delete own reactions"
  on public.reactions
  for delete
  to authenticated
  using (from_user = auth.uid());

-- =====================================================================
-- RPCs
-- =====================================================================

-- Join a group using an 8-character invite code (case-insensitive)
create or replace function public.join_group(p_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_group_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if char_length(v_code) < 4 then
    raise exception 'Invalid invite code';
  end if;

  select g.id
  into v_group_id
  from public.groups g
  where upper(g.invite_code) = v_code
  limit 1;

  if v_group_id is null then
    raise exception 'Invalid invite code';
  end if;

  insert into public.group_members (group_id, user_id, role)
  values (v_group_id, v_uid, 'member')
  on conflict (group_id, user_id) do nothing;

  return v_group_id;
end;
$$;

revoke all on function public.join_group(text) from public;
grant execute on function public.join_group(text) to authenticated;

-- Privacy-safe invite preview (only returns id, name, icon, member_count for a valid code)
create or replace function public.preview_group_invite(p_code text)
returns table (
  id uuid,
  name text,
  description text,
  icon text,
  member_count int,
  already_member boolean
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(btrim(coalesce(p_code, '')));
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    g.id,
    g.name,
    g.description,
    g.icon,
    (select count(*)::int from public.group_members gm where gm.group_id = g.id) as member_count,
    exists(select 1 from public.group_members gm where gm.group_id = g.id and gm.user_id = v_uid) as already_member
  from public.groups g
  where upper(g.invite_code) = v_code
  limit 1;
end;
$$;

revoke all on function public.preview_group_invite(text) from public;
grant execute on function public.preview_group_invite(text) to authenticated;

-- Weekly group leaderboard: strictly respects each member's share_settings.
-- Any category with share_settings[key] != true is returned as NULL and excluded from score.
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
          -- Count consecutive active days ending today or yesterday (any habit done/protected or meal/workout logged)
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
      coalesce(least(rm.workouts_val, 7) * 10.0, 0)
      + coalesce(rm.habit_pct_val * 0.5, 0)
      + coalesce(least(rm.water_days_val, 7) * 3.0, 0)
      + coalesce(least(rm.logging_days_val, 7) * 2.0, 0)
      + coalesce(least(rm.home_meals_val, 21) * 1.0, 0),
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

revoke all on function public.group_leaderboard(uuid, date) from public;
grant execute on function public.group_leaderboard(uuid, date) to authenticated;

-- Group challenges progress: aggregates only across sharing members + caller's own progress
create or replace function public.group_challenges_progress(p_group uuid)
returns table (
  id uuid,
  group_id uuid,
  title text,
  metric text,
  target numeric,
  starts_on date,
  ends_on date,
  created_by uuid,
  my_progress numeric,
  group_total numeric,
  sharing_member_count int
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null or not public.is_group_member(p_group) then
    raise exception 'Not a member of this group';
  end if;

  return query
  with group_chal as (
    select c.*
    from public.challenges c
    where c.group_id = p_group
  ),
  member_chal_progress as (
    select
      c.id as challenge_id,
      gm.user_id,
      case c.metric
        when 'workouts' then coalesce((gm.share_settings ->> 'workouts')::boolean, false)
        when 'water_days' then coalesce((gm.share_settings ->> 'water')::boolean, false)
        when 'habit_completion' then coalesce((gm.share_settings ->> 'habits')::boolean, false)
        when 'logging_days' then coalesce((gm.share_settings ->> 'calories')::boolean, false)
        when 'home_meals' then coalesce((gm.share_settings ->> 'home_cooking')::boolean, false)
        when 'steps' then coalesce((gm.share_settings ->> 'habits')::boolean, false)
        when 'sleep_days' then coalesce((gm.share_settings ->> 'habits')::boolean, false)
        else false
      end as is_shared,
      case c.metric
        when 'workouts' then (
          select count(*)::numeric
          from public.workout_sessions ws
          where ws.user_id = gm.user_id
            and ws.log_date between c.starts_on and c.ends_on
        )
        when 'water_days' then (
          select count(*)::numeric
          from (
            select wl.log_date
            from public.water_logs wl
            where wl.user_id = gm.user_id
              and wl.log_date between c.starts_on and c.ends_on
            group by wl.log_date
            having sum(wl.amount_ml) >= coalesce(p.water_target_ml, 2500)
          ) wd
        )
        when 'habit_completion' then (
          select count(*)::numeric
          from public.habit_logs hl
          where hl.user_id = gm.user_id
            and hl.log_date between c.starts_on and c.ends_on
            and hl.status in ('done', 'skipped_protected')
        )
        when 'logging_days' then (
          select count(distinct ml.log_date)::numeric
          from public.meal_logs ml
          where ml.user_id = gm.user_id
            and ml.log_date between c.starts_on and c.ends_on
        )
        when 'home_meals' then (
          select count(*)::numeric
          from public.meal_logs ml
          where ml.user_id = gm.user_id
            and ml.log_date between c.starts_on and c.ends_on
            and ml.is_home_cooked = true
        )
        when 'steps' then (
          select coalesce(sum(dc.steps), 0)::numeric
          from public.daily_checkins dc
          where dc.user_id = gm.user_id
            and dc.log_date between c.starts_on and c.ends_on
        )
        when 'sleep_days' then (
          select count(*)::numeric
          from public.daily_checkins dc
          where dc.user_id = gm.user_id
            and dc.log_date between c.starts_on and c.ends_on
            and dc.sleep_hours >= 7
        )
        else 0::numeric
      end as val
    from group_chal c
    join public.group_members gm on gm.group_id = c.group_id
    join public.profiles p on p.id = gm.user_id
  )
  select
    c.id,
    c.group_id,
    c.title,
    c.metric,
    c.target,
    c.starts_on,
    c.ends_on,
    c.created_by,
    coalesce(max(case when mcp.user_id = v_uid then mcp.val end), 0)::numeric as my_progress,
    coalesce(sum(case when mcp.is_shared then mcp.val else 0 end), 0)::numeric as group_total,
    count(case when mcp.is_shared then 1 end)::int as sharing_member_count
  from group_chal c
  left join member_chal_progress mcp on mcp.challenge_id = c.id
  group by c.id, c.group_id, c.title, c.metric, c.target, c.starts_on, c.ends_on, c.created_by, c.created_at
  order by c.ends_on desc, c.created_at desc;
end;
$$;

revoke all on function public.group_challenges_progress(uuid) from public;
grant execute on function public.group_challenges_progress(uuid) to authenticated;

-- Group feed: returns activity events strictly filtered by each author's share_settings in p_group
create or replace function public.group_feed(p_group uuid, p_limit int default 30)
returns table (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  type text,
  payload jsonb,
  visibility_key text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_lim int := least(greatest(coalesce(p_limit, 30), 1), 100);
begin
  if v_uid is null or not public.is_group_member(p_group) then
    raise exception 'Not a member of this group';
  end if;

  return query
  select
    ae.id,
    ae.user_id,
    p.username::text as username,
    p.display_name,
    p.avatar_url,
    ae.type,
    ae.payload,
    ae.visibility_key,
    ae.created_at
  from public.activity_events ae
  join public.group_members gm
    on gm.group_id = p_group
   and gm.user_id = ae.user_id
  join public.profiles p on p.id = ae.user_id
  where coalesce((gm.share_settings ->> ae.visibility_key)::boolean, false) = true
  order by ae.created_at desc
  limit v_lim;
end;
$$;

revoke all on function public.group_feed(uuid, int) from public;
grant execute on function public.group_feed(uuid, int) to authenticated;

-- Friends summary: returns friendships + public profile info + streak only if shared in a mutual group
create or replace function public.friends_summary()
returns table (
  friendship_id uuid,
  friend_id uuid,
  username text,
  display_name text,
  avatar_url text,
  status text,
  direction text,
  streak int,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    f.id as friendship_id,
    case when f.requester_id = v_uid then f.addressee_id else f.requester_id end as friend_id,
    p.username::text as username,
    p.display_name,
    p.avatar_url,
    f.status,
    case when f.requester_id = v_uid then 'outgoing' else 'incoming' end as direction,
    case
      when f.status = 'accepted' and exists (
        select 1
        from public.group_members gm_friend
        join public.group_members gm_me on gm_me.group_id = gm_friend.group_id
        where gm_friend.user_id = (case when f.requester_id = v_uid then f.addressee_id else f.requester_id end)
          and gm_me.user_id = v_uid
          and coalesce((gm_friend.share_settings ->> 'streaks')::boolean, false) = true
      ) then (
        with active_days as (
          select distinct hl.log_date as d
          from public.habit_logs hl
          where hl.user_id = (case when f.requester_id = v_uid then f.addressee_id else f.requester_id end)
            and hl.status in ('done', 'skipped_protected')
          union
          select distinct dc.log_date as d
          from public.daily_checkins dc
          where dc.user_id = (case when f.requester_id = v_uid then f.addressee_id else f.requester_id end)
            and (dc.is_rest_day = true or dc.is_sick_day = true)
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
            when (select latest_d from anchor) < ((now() at time zone coalesce(nullif(p.timezone, ''), 'UTC'))::date - 1) then 0
            else (
              select count(*)::int
              from ordered_desc od, anchor a
              where od.d = a.latest_d - (od.rn::int - 1)
            )
          end
      )
      else null
    end as streak,
    f.created_at
  from public.friendships f
  join public.profiles p
    on p.id = (case when f.requester_id = v_uid then f.addressee_id else f.requester_id end)
  where (f.requester_id = v_uid or f.addressee_id = v_uid)
    and f.status in ('pending', 'accepted')
  order by f.created_at desc;
end;
$$;

revoke all on function public.friends_summary() from public;
grant execute on function public.friends_summary() to authenticated;

-- Enable Supabase Realtime on social tables (safe if publication does not exist)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.reactions;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.activity_events;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.challenges;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.group_members;
    exception when duplicate_object then null;
    end;
  end if;
end;
$$;
