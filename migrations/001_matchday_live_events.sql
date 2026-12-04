-- Live Matchday feed (Goal API webhook ingest). Separate from official goal_events ledger.
create table if not exists matchday_live_events (
  id text primary key,
  provider_event_id text,
  event_type text not null check (event_type in ('outfield_goal', 'gk_conceded', 'match_started', 'match_finished', 'cup_update', 'goal_disallowed')),
  occurred_at timestamptz not null default now(),
  occurred_on date not null,
  minute text,
  headline text not null,
  detail text,
  player_name text,
  player_club text,
  goalkeeper_club text,
  dream_league_team text,
  fixture_label text,
  league_name text,
  match_quality text,
  source_fixture_id text,
  raw_json text,
  created_at timestamptz not null default now()
);

create unique index if not exists matchday_live_events_provider_event_id_uidx
  on matchday_live_events (provider_event_id)
  where provider_event_id is not null;

create index if not exists matchday_live_events_occurred_at_idx
  on matchday_live_events (occurred_at desc);
