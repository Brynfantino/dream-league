/**
 * Static Dream League Cup archives for Cup History (per community).
 * Source: scripts/import-season season extracts.
 */

import cupFounders2011 from "../../../scripts/import-season/data-2011-12-founders/cup_dream_league.json";
import cupFounders2012 from "../../../scripts/import-season/data-2012-13-founders/cup_dream_league.json";
import cupFounders2013 from "../../../scripts/import-season/data-2013-14-founders/cup_dream_league.json";
import cupFounders2014 from "../../../scripts/import-season/data-2014-15-founders/cup_dream_league.json";
import cupFounders2015 from "../../../scripts/import-season/data-2015-16-founders/cup_dream_league.json";
import cupFounders2016 from "../../../scripts/import-season/data-2016-17-founders/cup_dream_league.json";
import cupFounders2017 from "../../../scripts/import-season/data-2017-18-founders/cup_dream_league.json";
import cupFounders2018 from "../../../scripts/import-season/data-2018-19-founders/cup_dream_league.json";
import cupFounders2019 from "../../../scripts/import-season/data-2019-20-founders/cup_dream_league.json";
import cupFounders2020 from "../../../scripts/import-season/data-2020-21-founders/cup_dream_league.json";
import cupFounders2021 from "../../../scripts/import-season/data-2021-22-founders/cup_dream_league.json";
import cupFounders2022 from "../../../scripts/import-season/data-2022-23-founders/cup_dream_league.json";
import cupFounders2023 from "../../../scripts/import-season/data-2023-24-founders/cup_dream_league.json";
import cupFounders2024 from "../../../scripts/import-season/data-2024-25-founders/cup_dream_league.json";
import cupFounders2025 from "../../../scripts/import-season/data-2025-26-founders/cup_dream_league.json";
import cup2019 from "../../../scripts/import-season/data-2019-20/cup_dream_league.json";
import cup2020 from "../../../scripts/import-season/data-2020-21/cup_dream_league.json";
import cup2021 from "../../../scripts/import-season/data-2021-22/cup_dream_league.json";
import cup2022 from "../../../scripts/import-season/data-2022-23/cup_dream_league.json";
import cup2023 from "../../../scripts/import-season/data-2023-24/cup_dream_league.json";
import cup2024 from "../../../scripts/import-season/data-2024-25/cup_dream_league.json";
import cup2025 from "../../../scripts/import-season/data-2025-26/cup_dream_league.json";

import { assembleCupCentreViews } from "@/lib/league/cup-centre-bracket";
import type {
  CupCentrePageData,
  CupCentreSetup,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";
import { prepareCupHistoryBracket } from "@/lib/league/cup-history-bracket";
import {
  inferRoundKey,
  inferRoundOrder,
  primaryRoundName,
} from "@/lib/league/cup-round-infer";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import type { CupSide, CupTieStatus } from "@/types/database";

export type CupHistoryArchiveTie = {
  competition: string;
  round_name: string;
  slot?: string;
  home_team?: string | null;
  away_team?: string | null;
  home_name?: string | null;
  away_name?: string | null;
  /** Weekend net points (GF−GA). */
  home_score: number | null;
  away_score: number | null;
  /** Cup tab goals scored / conceded when recovered from Excel. */
  home_gf?: number | null;
  home_ga?: number | null;
  away_gf?: number | null;
  away_ga?: number | null;
  played_on?: string | null;
  source_row?: number;
};

export type CupHistoryArchiveSeason = {
  competition: string;
  season: string;
  status: string;
  winner?: string | null;
  winner_source?: string;
  ties: CupHistoryArchiveTie[];
};

/** Newest completed season first — excludes the live 2026/27 Cup Centre season. */
export const CUP_HISTORY_ARCHIVES: CupHistoryArchiveSeason[] = [
  cup2025,
  cup2024,
  cup2023,
  cup2022,
  cup2021,
  cup2020,
  cup2019,
] as CupHistoryArchiveSeason[];

/** Dream League Founders community cup archives (newest first). */
export const FOUNDERS_CUP_HISTORY_ARCHIVES: CupHistoryArchiveSeason[] = [
  cupFounders2025,
  cupFounders2024,
  cupFounders2023,
  cupFounders2022,
  cupFounders2021,
  cupFounders2020,
  cupFounders2019,
  cupFounders2018,
  cupFounders2017,
  cupFounders2016,
  cupFounders2015,
  cupFounders2014,
  cupFounders2013,
  cupFounders2012,
  cupFounders2011,
] as CupHistoryArchiveSeason[];

export function cupHistoryArchivesForLeague(
  leagueSlug: string,
): CupHistoryArchiveSeason[] {
  if (leagueSlug === "dream-league-founders") {
    return FOUNDERS_CUP_HISTORY_ARCHIVES;
  }
  return CUP_HISTORY_ARCHIVES;
}

export function cupHistorySeasonSlug(seasonName: string): string {
  return seasonName.replace(/\//g, "-");
}

export function findCupHistoryArchive(
  seasonParam: string | null,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): CupHistoryArchiveSeason | null {
  const archives = cupHistoryArchivesForLeague(leagueSlug);
  if (archives.length === 0) return null;
  if (!seasonParam) return archives[0]!;
  const normalized = seasonParam.replace(/-/g, "/");
  return (
    archives.find(
      (s) =>
        s.season === seasonParam ||
        s.season === normalized ||
        cupHistorySeasonSlug(s.season) === seasonParam,
    ) ?? archives[0]!
  );
}

function inferWinnerSide(tie: CupHistoryArchiveTie): CupSide | null {
  const homeScore = tie.home_score;
  const awayScore = tie.away_score;
  if (homeScore == null || awayScore == null) return null;
  if (homeScore !== awayScore) {
    return homeScore > awayScore ? "home" : "away";
  }
  // PRD: level on net → higher GF advances (e.g. 2024/25 Final 1–1 nets, 3–2 vs 1–0).
  const homeGf = tie.home_gf ?? null;
  const awayGf = tie.away_gf ?? null;
  if (homeGf != null && awayGf != null && homeGf !== awayGf) {
    return homeGf > awayGf ? "home" : "away";
  }
  return null;
}

function slotIndex(slot: string | undefined, fallback: number): number {
  if (!slot) return fallback;
  const m = /(\d+)/.exec(slot);
  return m ? Number(m[1]) - 1 : fallback;
}

function archiveTieToView(
  tie: CupHistoryArchiveTie,
  index: number,
  seasonSlug: string,
): CupCentreTieView {
  const isReplay = /replay/i.test(tie.round_name);
  const homeName = (tie.home_name ?? tie.home_team ?? "").trim() || null;
  const awayName = (tie.away_name ?? tie.away_team ?? "").trim() || null;
  const winner_side = inferWinnerSide(tie);
  const hasScores = tie.home_score != null && tie.away_score != null;
  let status: CupTieStatus = "scheduled";
  if (hasScores) {
    status = winner_side ? "complete" : "replay_needed";
  }

  const home = homeName
    ? {
        team_id: null as string | null,
        name: homeName,
        link_team_id: null as string | null,
        net: tie.home_score,
        goals_for: tie.home_gf ?? null,
        goals_against: tie.home_ga ?? null,
      }
    : null;
  const away = awayName
    ? {
        team_id: null as string | null,
        name: awayName,
        link_team_id: null as string | null,
        net: tie.away_score,
        goals_for: tie.away_gf ?? null,
        goals_against: tie.away_ga ?? null,
      }
    : null;

  return {
    id: `${seasonSlug}-tie-${tie.source_row ?? index}`,
    round_key: inferRoundKey(tie.round_name),
    round_order: inferRoundOrder(tie.round_name),
    round_name: isReplay
      ? primaryRoundName(tie.round_name) || tie.round_name
      : tie.round_name,
    bracket_slot: slotIndex(tie.slot, index),
    bracket_label: "",
    status,
    is_replay: isReplay,
    replay_of_tie_id: null,
    feeds_into_tie_id: null,
    feeds_into_side: null,
    feeds_into_round_name: null,
    home,
    away,
    home_placeholder: null,
    away_placeholder: null,
    winner_side,
    advancement_reason: null,
    advancement_label: null,
    played_on: tie.played_on ?? null,
    weekend_label: null,
    weekend_starts_on: null,
    weekend_ends_on: null,
    replays: [],
    goalscorers: [],
  };
}

const emptySetup = (entrantCount: number): CupCentreSetup => ({
  competition_id: null,
  entrant_count: entrantCount,
  planned_rounds: [],
  planned_bye_count: 0,
  weekends: [],
  awaiting_official_draw: false,
  needs_weekends: false,
  draw_conducted_at: null,
  draw_conducted_by_label: null,
  hint: null,
});

export function buildCupHistoryPageData(
  archive: CupHistoryArchiveSeason,
  linkTeamIdForName?: (name: string) => string | null,
): CupCentrePageData {
  const seasonSlug = cupHistorySeasonSlug(archive.season);
  const views = archive.ties.map((t, i) =>
    archiveTieToView(t, i, seasonSlug),
  );

  if (linkTeamIdForName) {
    for (const v of views) {
      if (v.home) {
        v.home.link_team_id = linkTeamIdForName(v.home.name);
      }
      if (v.away) {
        v.away.link_team_id = linkTeamIdForName(v.away.name);
      }
    }
  }

  // Reconstruct byes + result-based feed order (not a pre-drawn path).
  const prepared = prepareCupHistoryBracket(views, seasonSlug);
  const assembled = assembleCupCentreViews(prepared);

  const names = new Set<string>();
  for (const t of prepared) {
    if (t.home) names.add(t.home.name);
    if (t.away) names.add(t.away.name);
  }

  const incomplete = /incomplete|covid|null_and_void/i.test(archive.status);
  const voided = /null_and_void/i.test(archive.status);
  const competition_status = incomplete ? "legacy" : "complete";
  const competition_status_label = voided
    ? "Null & void (COVID)"
    : incomplete
      ? "Incomplete (COVID)"
      : "Complete";

  let note: string | null = null;
  if (voided || (incomplete && !(archive.winner ?? "").trim())) {
    note =
      "This cup was declared null and void (COVID-19). Early-round results are kept for the record; there is no Cup Winner.";
  } else if (incomplete) {
    note =
      "This cup was disrupted before the Final was played on the sheet. Winner recorded from league record.";
  }

  const byeCount = prepared.filter((t) => t.status === "bye").length;

  return {
    season: {
      id: seasonSlug,
      name: archive.season,
      is_active: false,
    },
    competition_name: archive.competition || "Dream League Cup",
    competition_status,
    competition_status_label,
    current_round_name: assembled.current_round_name,
    teams_remaining: assembled.teams_remaining,
    entrant_count: names.size || null,
    rounds: assembled.rounds,
    byes: assembled.byes,
    ties_by_id: assembled.ties_by_id,
    note,
    setup: {
      ...emptySetup(names.size),
      planned_bye_count: byeCount,
    },
  };
}
