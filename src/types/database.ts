export type UserRole =
  | "visitor"
  | "manager"
  | "commissioner"
  | "platform_admin";

/** Platform Administration cup weekend calendar (per season). */
export type PlatformCupWeekend = {
  id: string;
  season_id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
  created_at: string;
};

/** Outfield positions only (PRD §3). Goalkeepers are clubs. */
export type PlayerPosition = "DEF" | "MID" | "FWD";

export type GoalEventType = "outfield_goal" | "gk_conceded";

/** Provenance for official ledger rows (import seed, Goal API, manual catch-up). */
export type GoalEventSource = "import" | "goal_api" | "manual";

export type TransferStatus =
  | "proposed"
  | "approved"
  | "rejected"
  | "cancelled";

export type Profile = {
  id: string;
  display_name: string | null;
  role: UserRole;
  created_at: string;
  updated_at: string;
};

export type League = {
  id: string;
  slug: string;
  name: string;
  created_at: string;
};

export type LeagueOwner = {
  id: string;
  league_id: string;
  profile_id: string;
  created_at: string;
};

export type Season = {
  id: string;
  league_id: string;
  name: string;
  starts_on: string | null;
  ends_on: string | null;
  is_active: boolean;
  created_at: string;
};

export type Team = {
  id: string;
  season_id: string;
  name: string;
  created_at: string;
};

export type TeamManager = {
  id: string;
  team_id: string;
  profile_id: string | null;
  display_name: string;
  created_at: string;
};

export type GoalkeeperClub = {
  id: string;
  name: string;
  created_at: string;
};

export type Player = {
  id: string;
  name: string;
  club: string | null;
  position: PlayerPosition;
  created_at: string;
};

export type SquadMembership = {
  id: string;
  season_id: string;
  team_id: string;
  player_id: string;
  acquired_at: string;
  released_at: string | null;
};

export type GoalkeeperMembership = {
  id: string;
  season_id: string;
  team_id: string;
  goalkeeper_club_id: string;
  acquired_at: string;
  released_at: string | null;
};

/**
 * Scoring source of truth. Season/league totals are derived from these events
 * (not stored on players, goalkeeper_clubs, or aggregate season-stats tables).
 */
export type GoalEvent = {
  id: string;
  season_id: string;
  team_id: string;
  event_type: GoalEventType;
  player_id: string | null;
  goalkeeper_club_id: string | null;
  occurred_on: string;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
  /** Null on legacy rows until backfilled from notes / migration. */
  source?: GoalEventSource | null;
  /** Stable Goal API moment id when dual-written; unique when set. */
  provider_event_id?: string | null;
};

export type Transfer = {
  id: string;
  season_id: string;
  proposing_team_id: string;
  player_in_id: string | null;
  player_out_id: string | null;
  goalkeeper_club_in_id: string | null;
  goalkeeper_club_out_id: string | null;
  status: TransferStatus;
  proposed_by: string;
  reviewed_by: string | null;
  notes: string | null;
  created_at: string;
  reviewed_at: string | null;
};

/** Cup competition keys stored on cup_ties.competition / cup_competitions. */
export type CupCompetition = "dream_league_cup" | "bfl_challenge";

export type CupCompetitionStatus =
  | "draft"
  | "awaiting_draw"
  | "draw_ready"
  | "in_progress"
  | "complete";

export type CupTieStatus =
  | "scheduled"
  | "bye"
  | "in_progress"
  | "played"
  | "replay_needed"
  | "complete";

export type CupSide = "home" | "away";

/** Why a side progressed — display in Cup Centre / history. */
export type CupAdvancementReason =
  | "bye"
  | "weekend_score"
  | "goals_scored"
  | "random_draw";

export type CupCompetitionRow = {
  id: string;
  season_id: string;
  competition_key: CupCompetition;
  name: string;
  status: CupCompetitionStatus;
  winner_team_id: string | null;
  winner_external_name: string | null;
  /** Set when Platform Admin conducts the official draw. */
  draw_conducted_at: string | null;
  draw_conducted_by: string | null;
  created_at: string;
};

export type CupWeekend = {
  id: string;
  competition_id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
  created_at: string;
};

export type CupEntrant = {
  id: string;
  competition_id: string;
  team_id: string | null;
  external_name: string | null;
  seed_order: number;
  created_at: string;
};

export type CupTie = {
  id: string;
  season_id: string;
  /** dream_league_cup | bfl_challenge */
  competition: CupCompetition;
  competition_id: string | null;
  weekend_id: string | null;
  round_name: string;
  round_key: string | null;
  round_order: number | null;
  bracket_slot: number | null;
  status: CupTieStatus;
  is_replay: boolean;
  replay_of_tie_id: string | null;
  feeds_into_tie_id: string | null;
  feeds_into_side: CupSide | null;
  home_team_id: string | null;
  away_team_id: string | null;
  /** Display label when home_team_id is null (external opponent). */
  home_name: string | null;
  /** Display label when away_team_id is null (external opponent). */
  away_name: string | null;
  /** Weekend net points (GF−GA). Prefer home_gf/home_ga when present. */
  home_score: number | null;
  away_score: number | null;
  home_gf: number | null;
  away_gf: number | null;
  home_ga: number | null;
  away_ga: number | null;
  winner_side: CupSide | null;
  /** bye | weekend_score | goals_scored | random_draw (after level replay). */
  advancement_reason: CupAdvancementReason | null;
  played_on: string | null;
  created_at: string;
};

export type Honour = {
  id: string;
  season_id: string | null;
  team_id: string | null;
  title: string;
  season_label: string | null;
  created_at: string;
};

/** League points = GF − GA; order: points, then GF; remain tied if equal (PRD §8). */
export type TeamStanding = {
  team_id: string;
  goals_for: number;
  goals_against: number;
  points: number;
};
