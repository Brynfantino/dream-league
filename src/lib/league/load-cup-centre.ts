import { connection } from "next/server";

import { assembleCupCentreViews } from "@/lib/league/cup-centre-bracket";
import type {
  CupCentrePageData,
  CupCentreSetup,
  CupCentreTieView,
  CupCentreWeekend,
} from "@/lib/league/cup-centre-shared";
import { formatCupDateRange } from "@/lib/league/cup-date-format";
import {
  formatAdvancementReason,
  planFirstRound,
  planRounds,
} from "@/lib/league/cup-engine";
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
    case "awaiting_draw":
      return "Awaiting Official Draw";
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
    bracket_label: "",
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
    weekend_starts_on: null,
    weekend_ends_on: null,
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
      "id, season_id, competition_key, name, status, winner_team_id, winner_external_name, draw_conducted_at, draw_conducted_by, created_at",
    )
    .eq("season_id", season.id)
    .eq("competition_key", "dream_league_cup")
    .maybeSingle();

  if (compError) return { status: "error", message: compError.message };

  const competition = competitionRaw as CupCompetitionRow | null;

  let tiesRaw: TieRow[] = [];
  let weekendsById = new Map<
    string,
    { label: string; starts_on: string; ends_on: string }
  >();
  let setupWeekends: CupCentreWeekend[] = [];
  let entrant_count: number | null = null;
  let stored_entrant_count = 0;
  let competition_status: CupCentrePageData["competition_status"] = "not_started";
  let competition_name = "Dream League Cup";
  let note: string | null = null;
  let competition_id: string | null = competition?.id ?? null;
  let draw_conducted_at: string | null = competition?.draw_conducted_at ?? null;
  let draw_conducted_by_label: string | null = null;

  if (competition?.draw_conducted_by) {
    const { data: conductor } = await supabase
      .from("profiles")
      .select("display_name")
      .eq("id", competition.draw_conducted_by)
      .maybeSingle();
    const name = (conductor as { display_name: string | null } | null)
      ?.display_name;
    draw_conducted_by_label = name?.trim() || "Platform Administrator";
  } else if (draw_conducted_at) {
    draw_conducted_by_label = "Platform Administrator";
  }

  // Platform calendar is the source of truth for Cup Centre display.
  const { data: platformWeekendsRaw, error: platformWeekendsError } =
    await supabase
      .from("platform_cup_weekends")
      .select("id, label, starts_on, ends_on, sort_order")
      .eq("season_id", season.id)
      .order("sort_order");
  if (platformWeekendsError) {
    return { status: "error", message: platformWeekendsError.message };
  }
  const platformWeekends = (platformWeekendsRaw ?? []) as Pick<
    CupWeekend,
    "id" | "label" | "starts_on" | "ends_on" | "sort_order"
  >[];
  for (const w of platformWeekends) {
    setupWeekends.push({
      id: w.id,
      label: w.label,
      starts_on: w.starts_on,
      ends_on: w.ends_on,
      sort_order: w.sort_order,
      date_label: formatCupDateRange(w.starts_on, w.ends_on) ?? w.label,
    });
  }

  if (competition) {
    competition_name = competition.name;
    competition_status = competition.status;

    const [tiesRes, weekendsRes, entrantsRes] = await Promise.all([
      supabase.from("cup_ties").select("*").eq("competition_id", competition.id),
      supabase
        .from("cup_weekends")
        .select("id, label, starts_on, ends_on, sort_order")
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
      "id" | "label" | "starts_on" | "ends_on" | "sort_order"
    >[];
    for (const w of weekends) {
      weekendsById.set(w.id, {
        label: w.label,
        starts_on: w.starts_on,
        ends_on: w.ends_on,
      });
    }
    stored_entrant_count = (entrantsRes.data ?? []).length;
    entrant_count = stored_entrant_count || null;

    if (tiesRaw.length === 0) {
      competition_status =
        competition.status === "awaiting_draw" || competition.status === "draft"
          ? "awaiting_draw"
          : competition.status;
      note =
        "Awaiting Official Draw — Platform Administration conducts the draw as a deliberate event. Preview competition reviews the UX only.";
    }
  } else {
    competition_status = "awaiting_draw";
    note =
      "Cup competition will appear with the season. Platform Administration conducts the official draw when ready.";
    entrant_count = teams.length || null;
  }

  const flatViews = tiesRaw.map((t) => {
    const weekend = t.weekend_id ? weekendsById.get(t.weekend_id) : undefined;
    const view = toTieView(
      t,
      teamsById,
      activeByFranchise,
      weekend?.label ?? null,
    );
    view.weekend_starts_on = weekend?.starts_on ?? null;
    view.weekend_ends_on = weekend?.ends_on ?? null;
    return view;
  });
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
  const franchiseCount = teams.length;
  const needs_weekends = setupWeekends.length === 0 && !hasPrimaryFixtures;
  const awaiting_official_draw = !hasPrimaryFixtures && !draw_conducted_at;

  let planned_rounds: string[] = [];
  let planned_bye_count = 0;
  if (franchiseCount >= 2 && franchiseCount <= 16) {
    try {
      planned_rounds = planRounds(franchiseCount).map((r) => r.round_name);
      planned_bye_count = planFirstRound(franchiseCount).bye_count;
    } catch {
      planned_rounds = [];
      planned_bye_count = 0;
    }
  }

  let setupHint: string | null = null;
  if (awaiting_official_draw) {
    setupHint =
      "Competition is ready for an official draw. Only Platform Administration can conduct it — that locks the bracket for the season.";
  } else if (franchiseCount < 2 && !hasPrimaryFixtures) {
    setupHint = "Need at least 2 active franchises before the cup can start.";
  } else if (draw_conducted_at) {
    setupHint =
      "Official draw is locked. Results update existing ties — the bracket is never regenerated.";
  }

  const setup: CupCentreSetup = {
    competition_id,
    entrant_count: stored_entrant_count || franchiseCount,
    planned_rounds,
    planned_bye_count,
    weekends: setupWeekends,
    awaiting_official_draw,
    needs_weekends,
    draw_conducted_at,
    draw_conducted_by_label,
    hint: setupHint,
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
      setup,
    },
  };
}
