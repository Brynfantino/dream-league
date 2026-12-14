-- Scope goal_events writes to the season's league (platform admin or league owner).
-- Prevents a commissioner of one community from mutating another community's ledger.

create or replace function public.can_manage_season_goal_events(p_season_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.seasons s
    where s.id = p_season_id
      and public.is_league_owner(s.league_id)
  );
$$;

comment on function public.can_manage_season_goal_events(uuid) is
  'True when auth.uid() is platform admin or a league_owners row for the season''s league.';

grant execute on function public.can_manage_season_goal_events(uuid) to authenticated;

-- Transitional: existing commissioners become owners of the original Dream League
-- community only (not every league). Founders owners are assigned explicitly.
insert into public.league_owners (league_id, profile_id)
select l.id, p.id
from public.profiles p
cross join public.leagues l
where p.role = 'commissioner'
  and l.slug = 'dream-league'
on conflict (league_id, profile_id) do nothing;

drop policy if exists "goal_events_commissioner_insert" on public.goal_events;
drop policy if exists "goal_events_commissioner_update" on public.goal_events;
drop policy if exists "goal_events_commissioner_delete" on public.goal_events;

create policy "goal_events_league_ops_insert"
  on public.goal_events for insert
  to authenticated
  with check (
    public.can_manage_season_goal_events(season_id)
    and exists (
      select 1
      from public.teams t
      where t.id = team_id
        and t.season_id = season_id
    )
  );

create policy "goal_events_league_ops_update"
  on public.goal_events for update
  to authenticated
  using (public.can_manage_season_goal_events(season_id))
  with check (
    public.can_manage_season_goal_events(season_id)
    and exists (
      select 1
      from public.teams t
      where t.id = team_id
        and t.season_id = season_id
    )
  );

create policy "goal_events_league_ops_delete"
  on public.goal_events for delete
  to authenticated
  using (public.can_manage_season_goal_events(season_id));
