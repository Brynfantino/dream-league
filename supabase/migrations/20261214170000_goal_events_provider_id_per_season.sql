-- Goal API fan-out: same provider moment may land once per community season.
-- Global uniqueness on provider_event_id blocked Dream League + Founders dual-write.

drop index if exists public.goal_events_provider_event_id_uidx;

create unique index if not exists goal_events_season_provider_event_id_uidx
  on public.goal_events (season_id, provider_event_id)
  where provider_event_id is not null;

comment on column public.goal_events.provider_event_id is
  'Stable Goal API moment key (e.g. goal:{fixture}:{side}:{minute}:{scorer}:outfield). Unique per season when set so multi-league fan-out can share the same moment id.';
