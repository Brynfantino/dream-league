/**
 * Shared cup competition types for Cup Centre, Cup History, and commissioner draw.
 * Rules: Dream-League_PRD §11 + automatic random draw after a level replay.
 */

import type { CupCompetition } from "@/types/database";

/** Stable round keys used by the engine (display labels are separate). */
export type CupRoundKey =
  | "round_of_16"
  | "quarter_final"
  | "semi_final"
  | "final"
  | "preliminary";

export type CupCompetitionStatus =
  | "draft"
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

/**
 * Why a side progressed. Surfaced in UI and stored on cup_ties.advancement_reason.
 */
export type CupAdvancementReason =
  | "bye"
  | "weekend_score"
  | "goals_scored"
  | "random_draw";

export const CUP_ADVANCEMENT_REASON_LABEL: Record<
  CupAdvancementReason,
  string
> = {
  bye: "Bye",
  weekend_score: "Weekend score",
  goals_scored: "Goals scored",
  random_draw: "Random draw",
};

export type CupEntrantRef = {
  /** Stable id for bracket wiring (team uuid or synthetic external id). */
  id: string;
  team_id: string | null;
  name: string;
};

export type CupWeekendInput = {
  /** Optional pre-assigned id (Generate Draw may mint ids). */
  id?: string;
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
};

export type CupSideScore = {
  goals_for: number;
  goals_against: number;
};

export type CupTieScoreline = {
  home: CupSideScore;
  away: CupSideScore;
};

/** Engine-generated / in-memory tie before persistence. */
export type CupEngineTie = {
  id: string;
  round_key: CupRoundKey;
  round_order: number;
  round_name: string;
  bracket_slot: number;
  weekend_index: number | null;
  status: CupTieStatus;
  is_replay: boolean;
  replay_of_tie_id: string | null;
  feeds_into_tie_id: string | null;
  feeds_into_side: CupSide | null;
  home: CupEntrantRef | null;
  away: CupEntrantRef | null;
  home_gf: number | null;
  away_gf: number | null;
  home_ga: number | null;
  away_ga: number | null;
  /** Net points GF−GA (legacy cup_ties.home_score / away_score). */
  home_score: number | null;
  away_score: number | null;
  winner_side: CupSide | null;
  advancement_reason: CupAdvancementReason | null;
};

export type CupRoundPlan = {
  round_key: CupRoundKey;
  round_order: number;
  round_name: string;
  /** Teams that must be present at the start of this round (incl. byes). */
  target_team_count: number;
  weekend_index: number;
};

export type GenerateDrawInput = {
  competition_key: CupCompetition;
  competition_name: string;
  season_id: string;
  entrants: CupEntrantRef[];
  weekends: CupWeekendInput[];
  /**
   * Random source in [0, 1). Inject for tests.
   * Used for shuffling the draw and resolving level replays.
   */
  random?: () => number;
};

export type GenerateDrawResult = {
  competition_key: CupCompetition;
  competition_name: string;
  season_id: string;
  entrant_count: number;
  bye_count: number;
  rounds: CupRoundPlan[];
  weekends: CupWeekendInput[];
  ties: CupEngineTie[];
  warnings: string[];
};

export type ResolveTieResult =
  | {
      outcome: "winner";
      winner_side: CupSide;
      advancement_reason: Exclude<CupAdvancementReason, "bye">;
    }
  | {
      outcome: "replay_needed";
    };

export type CompetitionWinner = {
  team_id: string | null;
  name: string;
  honour_title: string;
};
