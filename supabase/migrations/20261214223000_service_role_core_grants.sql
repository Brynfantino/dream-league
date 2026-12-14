-- Service role needs table privileges for catch-up imports and Goal API
-- ledger dual-write. Public-read grants only covered anon/authenticated;
-- leagues/league_owners already had service_role ALL from multi-league.
--
-- Only grant on tables that exist in this project (some cup/platform
-- migrations may not have been applied to every environment).

grant usage on schema public to service_role;

do $$
declare
  t text;
  tables text[] := array[
    'seasons',
    'profiles',
    'teams',
    'team_managers',
    'goalkeeper_clubs',
    'players',
    'squad_memberships',
    'goalkeeper_memberships',
    'goal_events',
    'transfers',
    'cup_ties',
    'honours',
    'cup_competitions',
    'cup_weekends',
    'cup_entrants',
    'platform_cup_weekends'
  ];
begin
  foreach t in array tables
  loop
    if to_regclass('public.' || t) is not null then
      execute format('grant all on table public.%I to service_role', t);
    end if;
  end loop;
end
$$;

-- Transitional: commissioners + platform admins own both live communities so
-- manager linking and ledger ops work after catch-up reseeds.
insert into public.league_owners (league_id, profile_id)
select l.id, p.id
from public.profiles p
cross join public.leagues l
where p.role in ('commissioner', 'platform_admin')
  and l.slug in ('dream-league', 'dream-league-founders')
on conflict (league_id, profile_id) do nothing;
