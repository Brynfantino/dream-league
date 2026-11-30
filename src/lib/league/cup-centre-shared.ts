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
  home: CupCentreSide | null;
  away: CupCentreSide | null;
  winner_side: CupSide | null;
  advancement_reason: CupAdvancementReason | null;
  advancement_label: string | null;
  played_on: string | null;
  weekend_label: string | null;
  /**
   * Replay fixtures nested under the primary tie — never separate bracket rounds.
   */
  replays: CupCentreTieView[];
};

export type CupCentreRoundColumn = {
  round_key: string;
  round_order: number;
  round_name: string;
  /** Primary fixtures only (replays live on each tie; byes listed separately). */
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
  /** Knockout columns left → right (qualifier … final). Replays excluded. */
  rounds: CupCentreRoundColumn[];
  /** Bye rows (legend / detail). */
  byes: CupCentreTieView[];
  ties_by_id: Record<string, CupCentreTieView>;
  note: string | null;
  commissioner: CupCentreCommissioner;
};
