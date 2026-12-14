-- Service role needs table privileges for catch-up imports and Goal API
-- ledger dual-write. Public-read grants only covered anon/authenticated;
-- leagues/league_owners already had service_role ALL from multi-league.

grant usage on schema public to service_role;

grant all on table public.seasons to service_role;
grant all on table public.profiles to service_role;
grant all on table public.teams to service_role;
grant all on table public.team_managers to service_role;
grant all on table public.goalkeeper_clubs to service_role;
grant all on table public.players to service_role;
grant all on table public.squad_memberships to service_role;
grant all on table public.goalkeeper_memberships to service_role;
grant all on table public.goal_events to service_role;
grant all on table public.transfers to service_role;
grant all on table public.cup_ties to service_role;
grant all on table public.honours to service_role;
grant all on table public.cup_competitions to service_role;
grant all on table public.cup_weekends to service_role;
grant all on table public.cup_entrants to service_role;
grant all on table public.platform_cup_weekends to service_role;

-- Transitional: commissioners + platform admins own both live communities so
-- manager linking and ledger ops work after catch-up reseeds.
insert into public.league_owners (league_id, profile_id)
select l.id, p.id
from public.profiles p
cross join public.leagues l
where p.role in ('commissioner', 'platform_admin')
  and l.slug in ('dream-league', 'dream-league-founders')
on conflict (league_id, profile_id) do nothing;
