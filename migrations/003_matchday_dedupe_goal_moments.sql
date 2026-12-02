-- One-time cleanup: Goal API sometimes rewrote the same goal under a new
-- provider event id (assist added / correction). Keep the earliest row per
-- logical scoring moment, then enforce uniqueness going forward.

with ranked as (
  select
    id,
    row_number() over (
      partition by
        event_type,
        coalesce(source_fixture_id, ''),
        coalesce(minute, ''),
        coalesce(player_name, ''),
        coalesce(goalkeeper_club, ''),
        coalesce(dream_league_team, '')
      order by occurred_at asc, created_at asc, id asc
    ) as rn
  from matchday_live_events
  where event_type in ('outfield_goal', 'gk_conceded')
)
delete from matchday_live_events
where id in (select id from ranked where rn > 1);

create unique index if not exists matchday_live_events_goal_moment_uidx
  on matchday_live_events (
    event_type,
    (coalesce(source_fixture_id, '')),
    (coalesce(minute, '')),
    (coalesce(player_name, '')),
    (coalesce(goalkeeper_club, '')),
    (coalesce(dream_league_team, ''))
  )
  where event_type in ('outfield_goal', 'gk_conceded');
