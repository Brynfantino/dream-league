-- Kick-off / full-time cards are not useful for Dream League managers.
delete from matchday_live_events
where event_type in ('match_started', 'match_finished');
