-- Phase 1: Profiles RLS, public_profiles view, and username availability RPC
-- Note: Split from 0010 so later migrations can add remaining tables cleanly.

alter table public.profiles enable row level security;

create policy "own profile"
  on public.profiles
  for all
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Prevent authenticated users from elevating their own app role.
create or replace function public.prevent_profile_role_change()
returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role and auth.role() = 'authenticated' then
    raise exception 'Cannot modify role';
  end if;
  return new;
end;
$$;

create trigger profiles_prevent_role_change
  before update on public.profiles
  for each row execute function public.prevent_profile_role_change();

-- Public lookup view: security_invoker = false (view owner) intentionally allows
-- authenticated users to look up other users by username while projecting ONLY
-- the four non-sensitive columns. Direct access to profiles remains locked down by RLS.
create view public.public_profiles
  with (security_invoker = false)
as
  select id, username, display_name, avatar_url
  from public.profiles;

revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated;

-- Privacy-preserving username availability check for signup (anon) and profile edit (authenticated).
create or replace function public.is_username_available(p_username text)
returns boolean
language sql
security definer
set search_path = public, extensions
stable
as $$
  select
    lower(trim(coalesce(p_username, ''))) ~ '^[a-z0-9_]{3,20}$'
    and not exists (
      select 1
      from public.profiles p
      where p.username = lower(trim(p_username))
    );
$$;

revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;
