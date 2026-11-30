/**
 * Cup Centre view model — active-season live competition.
 *
 * Bracket / tie shapes are intentionally reusable by a future Cup History
 * archive page under Dream League History (holders, GF–GA scorelines, aligned
 * progression) without redesigning the bracket structure.
 */

import type {
  CupAdvancementReason,
  CupCompetitionStatus,
  CupSide,
  CupTieStatus,
} from "@/types/database";

export type CupCentreSeason = {
  id: string;
  name: string;
  is_active: boolean;
};

export type CupCentreSide = {
  team_id: string | null;
  name: string;
  link_team_id: string | null;
  /** Weekend net points (GF−GA) when known. */
  net: number | null;
  /**
   * Goals scored / conceded for the weekend (spreadsheet X–X).
   * Prefer these over net when present — especially for Cup History.
   */
  goals_for: number | null;
  goals_against: number | null;
};

/**
 * Goal contributors for a tie — filled when live goal_events land.
 * Detail panel is designed around this shape now (empty = placeholder).
 */
export type CupCentreGoalContribution = {
  player_name: string;
  player_id: string | null;
  /** Goals credited in this fixture (aggregate). */
  goals: number;
  team_side: CupSide;
};

export type CupCentreTieView = {
  id: string;
  round_key: string;
  round_order: number;
  round_name: string;
  bracket_slot: number;
  status: CupTieStatus;
  is_replay: boolean;
  replay_of_tie_id: string | null;
  feeds_into_tie_id: string | null;
  feeds_into_side: CupSide | null;
  /** Display name of the destination round (e.g. Quarter Finals) when known. */
  feeds_into_round_name: string | null;
  home: CupCentreSide | null;
  away: CupCentreSide | null;
  /**
   * When home/away is empty: “Winner QF1” etc. so managers see the feeder path.
   */
  home_placeholder: string | null;
  away_placeholder: string | null;
  winner_side: CupSide | null;
  advancement_reason: CupAdvancementReason | null;
  advancement_label: string | null;
  played_on: string | null;
  weekend_label: string | null;
  /**
   * Replay fixtures nested under the primary tie — never separate bracket rounds.
   */
  replays: CupCentreTieView[];
  /** How the tie was won — empty until goal_events are wired. */
  goalscorers: CupCentreGoalContribution[];
};

export type CupCentreRoundColumn = {
  round_key: string;
  round_order: number;
  round_name: string;
  /**
   * Fixtures in this column. Opening column may include bye fixtures mixed
   * with playable ties so every team’s route is visible left → right.
   */
  ties: CupCentreTieView[];
};

export type CupCentreCommissioner = {
  can_generate_draw: boolean;
  competition_id: string | null;
  weekend_count: number;
  entrant_count: number;
  /** Guidance when Generate Draw is blocked or needs setup. */
  hint: string | null;
};

export type CupCentrePageData = {
  season: CupCentreSeason;
  competition_name: string;
  competition_status: CupCompetitionStatus | "legacy" | "not_started";
  competition_status_label: string;
  current_round_name: string | null;
  teams_remaining: number | null;
  entrant_count: number | null;
  /** Knockout columns left → right (opening may include byes). */
  rounds: CupCentreRoundColumn[];
  /** Bye fixtures (also merged into the opening round column for the bracket). */
  byes: CupCentreTieView[];
  ties_by_id: Record<string, CupCentreTieView>;
  note: string | null;
  commissioner: CupCentreCommissioner;
};
