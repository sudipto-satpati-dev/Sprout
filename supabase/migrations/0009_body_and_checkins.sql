-- Phase 5: Body measurements, progress photos (+ private storage bucket), and daily check-ins

create table public.body_measurements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  waist_cm numeric(5,1) check (waist_cm is null or (waist_cm >= 20 and waist_cm <= 300)),
  chest_cm numeric(5,1) check (chest_cm is null or (chest_cm >= 20 and chest_cm <= 300)),
  hips_cm numeric(5,1) check (hips_cm is null or (hips_cm >= 20 and hips_cm <= 300)),
  arm_cm numeric(5,1) check (arm_cm is null or (arm_cm >= 10 and arm_cm <= 150)),
  thigh_cm numeric(5,1) check (thigh_cm is null or (thigh_cm >= 15 and thigh_cm <= 200)),
  body_fat_pct numeric(4,1) check (body_fat_pct is null or (body_fat_pct >= 2 and body_fat_pct <= 75)),
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index body_measurements_user_date_desc_idx
  on public.body_measurements (user_id, log_date desc);

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  storage_path text not null,
  angle text check (angle in ('front', 'side', 'back')),
  created_at timestamptz not null default now()
);

create index progress_photos_user_date_desc_idx
  on public.progress_photos (user_id, log_date desc, created_at desc);

create table public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  log_date date not null,
  sleep_hours numeric(3,1) check (sleep_hours is null or (sleep_hours >= 0 and sleep_hours <= 24)),
  bed_time time,
  wake_time time,
  mood smallint check (mood is null or (mood >= 1 and mood <= 5)),
  energy smallint check (energy is null or (energy >= 1 and energy <= 5)),
  stress smallint check (stress is null or (stress >= 1 and stress <= 5)),
  steps int check (steps is null or (steps >= 0 and steps <= 200000)),
  note text,
  is_rest_day boolean not null default false,
  is_sick_day boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create index daily_checkins_user_date_desc_idx
  on public.daily_checkins (user_id, log_date desc);

-- =====================================================================
-- Row Level Security (Default deny, private user-owned rows)
-- =====================================================================

alter table public.body_measurements enable row level security;
alter table public.progress_photos enable row level security;
alter table public.daily_checkins enable row level security;

create policy "own body measurements"
  on public.body_measurements
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own progress photos"
  on public.progress_photos
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "own daily checkins"
  on public.daily_checkins
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- =====================================================================
-- Private Storage Bucket: progress-photos
-- Path convention: <user_id>/<filename>
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "own progress photos read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "own progress photos insert"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "own progress photos update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "own progress photos delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
