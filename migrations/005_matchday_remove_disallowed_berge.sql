-- One-time cleanup: Fulham S. Berge 43' vs Tottenham was later ruled out
-- (offside / VAR). Goal API removed it from fixture 812779 events, but
-- Matchday still held the Tottenham / Sporting Hoof concession.

delete from matchday_live_events
where source_fixture_id = '812779'
  and (
    provider_event_id like 'goal:812779:away:43:s. berge%'
    or (
      event_type in ('outfield_goal', 'gk_conceded', 'cup_update')
      and minute = '43'
      and coalesce(detail, '') ilike '%S. Berge%'
    )
  );
