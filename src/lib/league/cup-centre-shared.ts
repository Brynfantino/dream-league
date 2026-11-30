/**
 * Cup Centre view model — shared by loader and client bracket UI.
 * Shape is stable for live scoring and historical archive reuse.
 */

import type {
  CupAdvancementReason,
  CupCompetitionStatus,
  CupSide,
  CupTieStatus,
} from "@/types/database";

export type CupCentreSeasonOption = {
  id: string;
  name: string;
  is_active: boolean;
};

export type CupCentreHolder = {
  team_name: string;
  link_team_id: string | null;
  season_label: string | null;
};

export type CupCentreSide = {
  team_id: string | null;
  name: string;
  link_team_id: string | null;
  /** Net points (GF−GA) when known. */
  net: number | null;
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
};

export type CupCentreRoundColumn = {
  round_key: string;
  round_order: number;
  round_name: string;
  /** Primary fixtures (excludes bye rows; byes appear as badges on slots). */
  ties: CupCentreTieView[];
};

export type CupCentrePageData = {
  season: CupCentreSeasonOption;
  seasons: CupCentreSeasonOption[];
  competition_name: string;
  competition_status: CupCompetitionStatus | "legacy" | "not_started";
  competition_status_label: string;
  current_round_name: string | null;
  teams_remaining: number | null;
  entrant_count: number | null;
  current_holder: CupCentreHolder | null;
  /** Knockout columns left → right (qualifier … final). */
  rounds: CupCentreRoundColumn[];
  /** Bye rows (for legend / detail). */
  byes: CupCentreTieView[];
  ties_by_id: Record<string, CupCentreTieView>;
  note: string | null;
};
