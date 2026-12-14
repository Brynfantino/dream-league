-- Scope team_managers writes to the franchise team's league owners.
-- Also stop non–platform-admins from assigning the commissioner role via
-- profiles updates (manager link still allows visitor ↔ manager only).

create or replace function public.can_manage_team_ops(p_team_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.teams t
    join public.seasons s on s.id = t.season_id
    where t.id = p_team_id
      and public.is_league_owner(s.league_id)
  );
$$;

comment on function public.can_manage_team_ops(uuid) is
  'True when auth.uid() is platform admin or a league_owners row for the team''s season league.';

grant execute on function public.can_manage_team_ops(uuid) to authenticated;

drop policy if exists "team_managers_commissioner_insert" on public.team_managers;
drop policy if exists "team_managers_commissioner_update" on public.team_managers;
drop policy if exists "team_managers_commissioner_delete" on public.team_managers;

create policy "team_managers_league_ops_insert"
  on public.team_managers for insert
  to authenticated
  with check (public.can_manage_team_ops(team_id));

create policy "team_managers_league_ops_update"
  on public.team_managers for update
  to authenticated
  using (public.can_manage_team_ops(team_id))
  with check (public.can_manage_team_ops(team_id));

create policy "team_managers_league_ops_delete"
  on public.team_managers for delete
  to authenticated
  using (public.can_manage_team_ops(team_id));

-- League owners / commissioners may only flip visitor ↔ manager.
-- Assigning or clearing commissioner stays platform-admin (or SQL editor).
create or replace function public.prevent_role_self_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is not distinct from old.role then
    return new;
  end if;

  if auth.uid() is null then
    return new;
  end if;

  if public.is_platform_admin() then
    return new;
  end if;

  if public.is_commissioner() then
    if old.role::text = 'platform_admin'
       or new.role::text = 'platform_admin' then
      raise exception
        'Only platform admins can assign or change the platform_admin role';
    end if;
    if old.role::text = 'commissioner'
       or new.role::text = 'commissioner' then
      raise exception
        'Only platform admins can assign or change the commissioner role';
    end if;
    if new.role::text not in ('visitor', 'manager')
       or old.role::text not in ('visitor', 'manager') then
      raise exception
        'League owners may only change visitor and manager roles';
    end if;
    return new;
  end if;

  raise exception 'Only commissioners or platform admins can change roles';
end;
$$;

comment on function public.prevent_role_self_escalation() is
  'Blocks unauthorized role changes. League owners may only toggle visitor/manager; commissioner and platform_admin stay platform-admin-only.';

-- Email lookup: platform admin, or anyone who owns at least one league.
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
  if not (
    public.is_platform_admin()
    or exists (
      select 1
      from public.league_owners lo
      where lo.profile_id = auth.uid()
    )
  ) then
    raise exception 'Only league owners or platform admins can look up profiles by email';
  end if;

  select u.id
  into found_id
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  limit 1;

  return found_id;
end;
$$;
