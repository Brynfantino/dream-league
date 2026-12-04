-- Allow cup implication events on the Matchday live feed.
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
