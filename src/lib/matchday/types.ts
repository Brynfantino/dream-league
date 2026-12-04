export type MatchdayEventType =
  | "outfield_goal"
  | "gk_conceded"
  | "match_started"
  | "match_finished"
  | "cup_update"
  | "goal_disallowed";

export type MatchdayLiveEvent = {
  id: string;
  provider_event_id: string | null;
  event_type: MatchdayEventType;
  occurred_at: string;
  occurred_on: string;
  minute: string | null;
  headline: string;
  detail: string | null;
  player_name: string | null;
  player_club: string | null;
  goalkeeper_club: string | null;
  dream_league_team: string | null;
  fixture_label: string | null;
  league_name: string | null;
  match_quality: string | null;
  source_fixture_id: string | null;
  raw_json: string | null;
  created_at: string;
};

export type OwnedOutfield = {
  name: string;
  club: string;
  team: string;
  position: string;
  key: string;
};

export type OwnedGk = {
  club: string;
  team: string;
};
