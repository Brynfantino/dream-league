/**
 * Cup Centre view model — active-season live competition.
 *
 * Bracket / tie shapes are intentionally reusable by a future Cup History
 * archive page under Dream League History without redesigning the bracket.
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
  goals_for: number | null;
  goals_against: number | null;
};

export type CupCentreGoalContribution = {
  player_name: string;
  player_id: string | null;
  goals: number;
  team_side: CupSide;
};

export type CupCentreTieView = {
  id: string;
  round_key: string;
  round_order: number;
  round_name: string;
  bracket_slot: number;
  /**
   * Display label in bracket order (e.g. Q1–Q8, QF1). Byes share the same
   * sequential Q numbering as playable qualifier slots.
   */
  bracket_label: string;
  status: CupTieStatus;
  is_replay: boolean;
  replay_of_tie_id: string | null;
  feeds_into_tie_id: string | null;
  feeds_into_side: CupSide | null;
  feeds_into_round_name: string | null;
  home: CupCentreSide | null;
  away: CupCentreSide | null;
  home_placeholder: string | null;
  away_placeholder: string | null;
  winner_side: CupSide | null;
  advancement_reason: CupAdvancementReason | null;
  advancement_label: string | null;
  played_on: string | null;
  weekend_label: string | null;
  weekend_starts_on: string | null;
  weekend_ends_on: string | null;
  replays: CupCentreTieView[];
  goalscorers: CupCentreGoalContribution[];
};

export type CupCentreRoundColumn = {
  round_key: string;
  round_order: number;
  round_name: string;
  /** e.g. "5–8 Feb 2027" from the round’s cup weekend. */
  date_label: string | null;
  ties: CupCentreTieView[];
};

export type CupCentreWeekend = {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  sort_order: number;
  date_label: string;
};

/**
 * Cup setup for the living competition — weekends come from Platform
 * Administration; the official draw is a deliberate platform admin event.
 */
export type CupCentreSetup = {
  competition_id: string | null;
  entrant_count: number;
  /** Expected primary round names from entrant count (pre-draw preview). */
  planned_rounds: string[];
  planned_bye_count: number;
  /** Platform (global) cup weekends for the active season — read-only here. */
  weekends: CupCentreWeekend[];
  /** Competition exists / entrants ready, but official draw not conducted. */
  awaiting_official_draw: boolean;
  /** True when platform cup weekends are not configured yet. */
  needs_weekends: boolean;
  draw_conducted_at: string | null;
  draw_conducted_by_label: string | null;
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
  rounds: CupCentreRoundColumn[];
  byes: CupCentreTieView[];
  ties_by_id: Record<string, CupCentreTieView>;
  note: string | null;
  setup: CupCentreSetup;
};
