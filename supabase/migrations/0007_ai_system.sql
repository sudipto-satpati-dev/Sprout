-- Phase 4: AI usage quota tracking and response cache tables with strict RLS

create table public.ai_usage (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  feature text not null check (feature in ('food_resolve', 'food_parse', 'food_estimate', 'recipes', 'insights')),
  status text not null check (status in ('ok', 'error', 'quota', 'cache_hit')),
  latency_ms int check (latency_ms is null or latency_ms >= 0),
  created_at timestamptz not null default now()
);

create index ai_usage_user_created_idx on public.ai_usage (user_id, created_at desc);

create table public.ai_cache (
  key text primary key,
  feature text not null check (feature in ('food_resolve', 'food_parse', 'food_estimate', 'recipes', 'insights')),
  response jsonb not null,
  created_at timestamptz not null default now()
);

create index ai_cache_feature_created_idx on public.ai_cache (feature, created_at desc);

-- =====================================================================
-- Row Level Security (Default deny; server writes via service role)
-- =====================================================================

alter table public.ai_usage enable row level security;
alter table public.ai_cache enable row level security;

create policy "read own ai usage"
  on public.ai_usage
  for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

create policy "admin read ai cache"
  on public.ai_cache
  for select
  to authenticated
  using (public.is_admin());
