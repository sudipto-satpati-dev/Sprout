-- Phase 7 enhancement: recipe library verification & review queue (mirrors AI foods moderation)

alter table public.recipes
  add column if not exists verified boolean not null default false,
  add column if not exists review_status text not null default 'private'
    check (review_status in ('private', 'pending_review', 'approved', 'rejected'));

update public.recipes
set verified = true,
    review_status = 'approved',
    is_public = true
where source = 'curated'
  and user_id is null;

create index if not exists recipes_review_queue_idx
  on public.recipes (review_status, created_at desc);

-- Tighten RLS so unverified AI/user recipes stay private to creator until approved by admin
drop policy if exists "read own public and curated recipes" on public.recipes;
create policy "read own public and curated recipes"
  on public.recipes
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or (is_public = true and verified = true)
    or (user_id is null and source = 'curated')
    or public.is_admin()
  );

drop policy if exists "insert own recipes" on public.recipes;
create policy "insert own recipes"
  on public.recipes
  for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and source in ('ai', 'user')
    and verified = false
    and is_public = false
    and review_status in ('private', 'pending_review')
  );

drop policy if exists "update own recipes" on public.recipes;
create policy "update own recipes"
  on public.recipes
  for update
  to authenticated
  using (
    (user_id = auth.uid() and verified = false)
    or public.is_admin()
  )
  with check (
    (
      user_id = auth.uid()
      and verified = false
      and is_public = false
      and review_status in ('private', 'pending_review')
    )
    or public.is_admin()
  );

drop policy if exists "delete own recipes" on public.recipes;
create policy "delete own recipes"
  on public.recipes
  for delete
  to authenticated
  using (
    (user_id = auth.uid() and verified = false)
    or public.is_admin()
  );
