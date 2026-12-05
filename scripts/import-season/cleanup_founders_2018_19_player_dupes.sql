-- Optional cleanup: Founders 2018/19 memberships + goal_events inflated by
-- duplicate public.players rows (spelling-merge leftovers).
-- Safe to re-run. Prefer re-running seed_2018_19_founders.sql after the
-- LIMIT-1 join fix; use this if profile still double-counts without a full reseed.

begin;

-- Keep one squad_membership per identical stint identity.
with ranked as (
  select
    sm.id,
    row_number() over (
      partition by
        sm.season_id,
        sm.team_id,
        p.name,
        p.club,
        p.position,
        sm.acquired_at,
        sm.released_at
      order by sm.id asc
    ) as rn
  from public.squad_memberships sm
  join public.players p on p.id = sm.player_id
  join public.seasons s on s.id = sm.season_id
  join public.leagues l on l.id = s.league_id
  where l.slug = 'dream-league-founders'
    and s.name = '2018/2019'
)
delete from public.squad_memberships sm
using ranked r
where sm.id = r.id
  and r.rn > 1;

-- Drop outfield goals whose player_id no longer has a membership on that team/season.
delete from public.goal_events ge
using public.seasons s
join public.leagues l on l.id = s.league_id
where ge.season_id = s.id
  and l.slug = 'dream-league-founders'
  and s.name = '2018/2019'
  and ge.event_type = 'outfield_goal'
  and ge.player_id is not null
  and not exists (
    select 1
    from public.squad_memberships sm
    where sm.season_id = ge.season_id
      and sm.team_id = ge.team_id
      and sm.player_id = ge.player_id
  );

commit;
