-- Phase 4 enhancement: keep unverified AI foods private to creator ("My foods")
-- and editable by creator until approved/verified for the shared database.

drop policy if exists "read foods" on public.foods;
create policy "read foods"
  on public.foods
  for select
  to authenticated
  using (
    (
      merged_into is null
      and (
        source not in ('user', 'ai')
        or verified = true
        or created_by = auth.uid()
      )
    )
    or public.is_admin()
  );

drop policy if exists "update own unverified foods" on public.foods;
create policy "update own unverified foods"
  on public.foods
  for update
  to authenticated
  using (
    (created_by = auth.uid() and source in ('user', 'ai') and verified = false)
    or public.is_admin()
  )
  with check (
    (created_by = auth.uid() and source in ('user', 'ai') and verified = false)
    or public.is_admin()
  );
