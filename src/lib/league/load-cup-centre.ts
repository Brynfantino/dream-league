import { connection } from "next/server";

import { assembleCupCentreViews } from "@/lib/league/cup-centre-bracket";
import type {
  CupCentreCommissioner,
  CupCentrePageData,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";
import { formatAdvancementReason } from "@/lib/league/cup-engine";
import {
  linkTeamIdForName,
  mapActiveTeamIdsByFranchise,
} from "@/lib/league/team-links";
import { createClient } from "@/lib/supabase/server";
import type {
  CupAdvancementReason,
  CupCompetitionRow,
  CupCompetitionStatus,
  CupSide,
  CupTie,
  CupTieStatus,
  CupWeekend,
  Season,
  Team,
} from "@/types/database";

export type CupCentreResult =
  | { status: "ok"; data: CupCentrePageData }
  | { status: "unconfigured" }
  | { status: "error"; message: string };

type TieRow = Pick<
  CupTie,
  | "id"
  | "season_id"
  | "competition"
  | "competition_id"
  | "weekend_id"
  | "round_name"
  | "round_key"
  | "round_order"
  | "bracket_slot"
  | "status"
  | "is_replay"
  | "replay_of_tie_id"
  | "feeds_into_tie_id"
  | "feeds_into_side"
  | "home_team_id"
  | "away_team_id"
  | "home_name"
  | "away_name"
  | "home_score"
  | "away_score"
  | "home_gf"
  | "away_gf"
  | "home_ga"
  | "away_ga"
  | "winner_side"
  | "advancement_reason"
  | "played_on"
>;

function statusLabel(
  status: CupCompetitionStatus | "legacy" | "not_started",
): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "draw_ready":
      return "Draw ready";
    case "in_progress":
      return "In progress";
    case "complete":
      return "Complete";
    case "legacy":
      return "Legacy ties";
    case "not_started":
      return "Not started";
  }
}

/** Primary-round order only — replay round names must not invent extra columns. */
function inferRoundOrder(roundName: string): number {
  const n = roundName.toLowerCase().replace(/\breplays?\b/g, "").trim();
  if (n.includes("bye")) return -1;
  if (n.includes("qualif") || n.includes("1st round")) return 0;
  if (n.includes("round of 16") || n.includes("r16")) return 2;
  if (n.includes("quarter") || n.includes("qtr") || n.includes("qf")) return 4;
  if (n.includes("semi")) return 6;
  if (n.includes("final") && !n.includes("semi") && !n.includes("quarter")) {
    return 8;
  }
  return 40;
}

function inferRoundKey(roundName: string): string {
  const n = roundName.toLowerCase();
  if (n.includes("bye")) return "bye";
  if (n.includes("qualif") || n.includes("1st round")) return "preliminary";
  if (n.includes("round of 16")) return "round_of_16";
  if (n.includes("quarter") || n.includes("qtr")) return "quarter_final";
  if (n.includes("semi")) return "semi_final";
  if (n.includes("final")) return "final";
  return "preliminary";
}

function primaryRoundName(roundName: string): string {
  return roundName.replace(/\s*replays?\s*/gi, " ").replace(/\s+/g, " ").trim();
}

function sideName(
  teamId: string | null,
  name: string | null,
  teamsById: Map<string, string>,
): string | null {
  if (teamId && teamsById.has(teamId)) return teamsById.get(teamId)!;
  if (name && name.trim()) return name.trim();
  return null;
}

function inferWinnerSide(tie: TieRow): CupSide | null {
  if (tie.winner_side) return tie.winner_side;
  if (tie.status === "bye") return "home";
  if (tie.home_score == null || tie.away_score == null) return null;
  if (tie.home_score !== tie.away_score) {
    return tie.home_score > tie.away_score ? "home" : "away";
  }
  if (tie.home_gf != null && tie.away_gf != null && tie.home_gf !== tie.away_gf) {
    return tie.home_gf > tie.away_gf ? "home" : "away";
  }
  return null;
}

function toTieView(
  tie: TieRow,
  teamsById: Map<string, string>,
  activeByFranchise: Map<string, string>,
  weekendLabel: string | null,
): CupCentreTieView {
  const homeName = sideName(tie.home_team_id, tie.home_name, teamsById);
  const awayName = sideName(tie.away_team_id, tie.away_name, teamsById);
  const winner_side = inferWinnerSide(tie);
  const reason = tie.advancement_reason as CupAdvancementReason | null;
  const status = (tie.status ?? "scheduled") as CupTieStatus;
  const isReplay = Boolean(tie.is_replay) || /replay/i.test(tie.round_name);

  const home =
    homeName == null
      ? null
      : {
          team_id: tie.home_team_id,
          name: homeName,
          link_team_id: linkTeamIdForName(homeName, activeByFranchise),
          net: tie.home_score,
          goals_for: tie.home_gf,
          goals_against: tie.home_ga,
        };
  const away =
    awayName == null
      ? null
      : {
          team_id: tie.away_team_id,
          name: awayName,
          link_team_id: linkTeamIdForName(awayName, activeByFranchise),
          net: tie.away_score,
          goals_for: tie.away_gf,
          goals_against: tie.away_ga,
        };

  return {
    id: tie.id,
    round_key: tie.round_key ?? inferRoundKey(tie.round_name),
    round_order: tie.round_order ?? inferRoundOrder(tie.round_name),
    round_name: isReplay
      ? primaryRoundName(tie.round_name) || tie.round_name
      : tie.round_name,
    bracket_slot: tie.bracket_slot ?? 0,
    status,
    is_replay: isReplay,
    replay_of_tie_id: tie.replay_of_tie_id,
    feeds_into_tie_id: tie.feeds_into_tie_id,
    feeds_into_side: tie.feeds_into_side,
    feeds_into_round_name: null,
    home,
    away,
    home_placeholder: null,
    away_placeholder: null,
    winner_side,
    advancement_reason: reason,
    advancement_label: formatAdvancementReason(reason),
    played_on: tie.played_on,
    weekend_label: weekendLabel,
    replays: [],
    goalscorers: [],
  };
}

/**
 * Load Cup Centre for the **active season only**.
 * Historical cups / holders belong under Dream League History → Cup History.
 */
export async function loadCupCentre(): Promise<CupCentreResult> {
  await connection();

  const supabase = await createClient();
  if (!supabase) return { status: "unconfigured" };

  const { data: seasonsRaw, error: seasonsError } = await supabase
    .from("seasons")
    .select("id, name, is_active, starts_on")
    .order("starts_on", { ascending: false });

  if (seasonsError) return { status: "error", message: seasonsError.message };

  const seasons = (seasonsRaw ?? []) as Pick<
    Season,
    "id" | "name" | "is_active" | "starts_on"
  >[];
  if (seasons.length === 0) {
    return { status: "error", message: "No seasons found." };
  }

  const season = seasons.find((s) => s.is_active) ?? seasons[0]!;

  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name, season_id")
    .eq("season_id", season.id);

  if (teamsError) return { status: "error", message: teamsError.message };

  const teams = (teamsRaw ?? []) as Pick<Team, "id" | "name" | "season_id">[];
  const teamsById = new Map(teams.map((t) => [t.id, t.name]));
  const activeByFranchise = mapActiveTeamIdsByFranchise(
    teams.map((t) => ({ id: t.id, name: t.name })),
  );

  const { data: competitionRaw, error: compError } = await supabase
    .from("cup_competitions")
    .select(
      "id, season_id, competition_key, name, status, winner_team_id, winner_external_name",
    )
    .eq("season_id", season.id)
    .eq("competition_key", "dream_league_cup")
    .maybeSingle();

  if (compError) return { status: "error", message: compError.message };

  const competition = competitionRaw as CupCompetitionRow | null;

  let tiesRaw: TieRow[] = [];
  let weekendsById = new Map<string, string>();
  let weekend_count = 0;
  let entrant_count: number | null = null;
  let stored_entrant_count = 0;
  let competition_status: CupCentrePageData["competition_status"] = "not_started";
  let competition_name = "Dream League Cup";
  let note: string | null = null;
  let competition_id: string | null = competition?.id ?? null;

  if (competition) {
    competition_name = competition.name;
    competition_status = competition.status;

    const [tiesRes, weekendsRes, entrantsRes] = await Promise.all([
      supabase.from("cup_ties").select("*").eq("competition_id", competition.id),
      supabase
        .from("cup_weekends")
        .select("id, label, sort_order")
        .eq("competition_id", competition.id)
        .order("sort_order"),
      supabase
        .from("cup_entrants")
        .select("id")
        .eq("competition_id", competition.id),
    ]);

    if (tiesRes.error) return { status: "error", message: tiesRes.error.message };
    if (weekendsRes.error) {
      return { status: "error", message: weekendsRes.error.message };
    }
    if (entrantsRes.error) {
      return { status: "error", message: entrantsRes.error.message };
    }

    tiesRaw = (tiesRes.data ?? []) as TieRow[];
    const weekends = (weekendsRes.data ?? []) as Pick<
      CupWeekend,
      "id" | "label"
    >[];
    weekend_count = weekends.length;
    for (const w of weekends) weekendsById.set(w.id, w.label);
    stored_entrant_count = (entrantsRes.data ?? []).length;
    entrant_count = stored_entrant_count || null;

    if (tiesRaw.length === 0) {
      note =
        "Cup weekends and entrants are ready for a draw — use Generate Draw when prepared.";
    }
  } else {
    // Active season without a structured competition yet.
    // Do not pull legacy archive ties into live Cup Centre.
    competition_status = "not_started";
    note =
      "Cup draw not generated yet. Configure cup weekends, then press Generate Draw.";
    entrant_count = teams.length || null;
  }

  const flatViews = tiesRaw.map((t) =>
    toTieView(
      t,
      teamsById,
      activeByFranchise,
      t.weekend_id ? (weekendsById.get(t.weekend_id) ?? null) : null,
    ),
  );
  const assembled = assembleCupCentreViews(flatViews);

  if (entrant_count == null && flatViews.length > 0) {
    const names = new Set<string>();
    for (const t of flatViews) {
      if (t.home) names.add(t.home.name);
      if (t.away) names.add(t.away.name);
    }
    entrant_count = names.size;
  }

  const hasPrimaryFixtures =
    assembled.rounds.length > 0 || assembled.byes.length > 0;
  const can_generate_draw =
    !hasPrimaryFixtures &&
    (competition_status === "not_started" ||
      competition_status === "draft" ||
      competition_status === "draw_ready");

  let commissionerHint: string | null = null;
  if (can_generate_draw) {
    if (teams.length < 2) {
      commissionerHint =
        "Need at least 2 active-season teams before Generate Draw. You can still Preview local draw.";
    } else if (teams.length > 16) {
      commissionerHint =
        "Active season has more than 16 teams — trim entrants before Generate Draw. Preview local draw still works.";
    } else if (weekend_count === 0) {
      commissionerHint =
        "Persist Generate Draw needs commissioner auth. Use Preview local draw to review the bracket without signing in.";
    } else {
      commissionerHint =
        "Persist Generate Draw needs commissioner auth. Preview local draw reviews bracket, progression, and replays in-browser.";
    }
  }

  const commissioner: CupCentreCommissioner = {
    can_generate_draw:
      can_generate_draw && teams.length >= 2 && teams.length <= 16,
    competition_id,
    weekend_count,
    entrant_count: stored_entrant_count || teams.length,
    hint: commissionerHint,
  };

  return {
    status: "ok",
    data: {
      season: {
        id: season.id,
        name: season.name,
        is_active: Boolean(season.is_active),
      },
      competition_name,
      competition_status,
      competition_status_label: statusLabel(competition_status),
      current_round_name: assembled.current_round_name,
      teams_remaining: assembled.teams_remaining,
      entrant_count,
      rounds: assembled.rounds,
      byes: assembled.byes,
      ties_by_id: assembled.ties_by_id,
      note,
      commissioner,
    },
  };
}
