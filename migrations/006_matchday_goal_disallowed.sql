-- VAR / offside overturns: keep the original goal/concede card in the feed and
-- append a distinct goal_disallowed reaction so managers feel both moments.

alter table matchday_live_events
  drop constraint if exists matchday_live_events_event_type_check;

alter table matchday_live_events
  add constraint matchday_live_events_event_type_check
  check (
    event_type in (
      'outfield_goal',
      'gk_conceded',
      'match_started',
      'match_finished',
      'cup_update',
      'goal_disallowed'
    )
  );

-- If migration 005 already removed the Berge 43' Tottenham ghost, restore it
-- whenever the standing Muniz concession from the same fixture is still present.
insert into matchday_live_events (
  id, provider_event_id, event_type, occurred_at, occurred_on, minute,
  headline, detail, player_name, player_club, goalkeeper_club,
  dream_league_team, fixture_label, league_name, match_quality,
  source_fixture_id, raw_json
)
select
  'fd8e2453426bce598d9b52d0db730f98',
  'goal:812779:away:43:s. berge:conceded',
  'gk_conceded',
  '2026-12-03T20:43:49.217Z',
  '2026-12-03',
  '43',
  'TOTTENHAM concede — SPORTING HOOF −1',
  'Goal by S. Berge (Fulham) · Tottenham vs Fulham · 43''',
  null,
  null,
  'TOTTENHAM',
  'SPORTING HOOF',
  'Tottenham vs Fulham',
  null,
  'club',
  '812779',
  null
where exists (
  select 1
  from matchday_live_events
  where provider_event_id = 'goal:812779:away:21:rodrigo muniz:conceded'
)
and not exists (
  select 1
  from matchday_live_events
  where provider_event_id = 'goal:812779:away:43:s. berge:conceded'
);

-- Append the overturn card for that ghost so the feed tells scored → ruled out.
insert into matchday_live_events (
  id, provider_event_id, event_type, occurred_at, occurred_on, minute,
  headline, detail, player_name, player_club, goalkeeper_club,
  dream_league_team, fixture_label, league_name, match_quality,
  source_fixture_id, raw_json
)
select
  'ec01a3181a47754ada035770c93955ef',
  'goal:812779:away:43:s. berge:disallowed',
  'goal_disallowed',
  '2026-12-03T20:45:00.000Z',
  '2026-12-03',
  '43',
  'GOAL DISALLOWED',
  'S. Berge (Fulham) ruled out · Tottenham vs Fulham · 43''',
  null,
  null,
  'TOTTENHAM',
  'SPORTING HOOF',
  'Tottenham vs Fulham',
  null,
  'club',
  '812779',
  '{"disallowed":{"overturnedEventId":"fd8e2453426bce598d9b52d0db730f98","overturnedEventType":"gk_conceded","momentId":"goal:812779:away:43:s. berge","reason":"score.changed"}}'
where exists (
  select 1
  from matchday_live_events
  where provider_event_id = 'goal:812779:away:43:s. berge:conceded'
)
and not exists (
  select 1
  from matchday_live_events
  where provider_event_id = 'goal:812779:away:43:s. berge:disallowed'
);
