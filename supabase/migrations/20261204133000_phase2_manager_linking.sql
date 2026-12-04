-- Phase 2: commissioner / platform-admin manager linking.
-- RLS still gates writes; GRANT alone is not enough.
-- Ensure platform_admin helpers exist even if earlier cup migrations
-- were not applied to this remote yet.

alter type public.user_role add value if not exists 'platform_admin';

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role::text = 'platform_admin'
  );
$$;

grant update on table public.team_managers to authenticated;

-- Platform admins may change roles when linking managers / promoting.
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and not (public.is_commissioner() or public.is_platform_admin()) then
    raise exception 'Only commissioners or platform admins can change roles';
  end if;
  return new;
end;
$$;

drop policy if exists "profiles_commissioner_update" on public.profiles;
create policy "profiles_commissioner_update"
  on public.profiles for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "team_managers_commissioner_insert" on public.team_managers;
create policy "team_managers_commissioner_insert"
  on public.team_managers for insert
  to authenticated
  with check (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "team_managers_commissioner_update" on public.team_managers;
create policy "team_managers_commissioner_update"
  on public.team_managers for update
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin())
  with check (public.is_commissioner() or public.is_platform_admin());

drop policy if exists "team_managers_commissioner_delete" on public.team_managers;
create policy "team_managers_commissioner_delete"
  on public.team_managers for delete
  to authenticated
  using (public.is_commissioner() or public.is_platform_admin());

-- Resolve a signup email to a profile id (commissioner / platform admin only).
create or replace function public.profile_id_for_email(p_email text)
returns uuid
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  found_id uuid;
begin
  if not (public.is_commissioner() or public.is_platform_admin()) then
    raise exception 'Only commissioners or platform admins can look up profiles by email';
  end if;

  select u.id
  into found_id
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  limit 1;

  return found_id;
end;
$$;

revoke all on function public.profile_id_for_email(text) from public;
grant execute on function public.profile_id_for_email(text) to authenticated;

comment on function public.profile_id_for_email(text) is
  'Phase 2: commissioner/platform-admin helper to link team_managers by signup email.';
