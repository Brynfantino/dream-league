import { connection } from "next/server";

import type { CupCentrePageData, CupCentreTieView } from "@/lib/league/cup-centre-shared";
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
  Honour,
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
      return "Historical";
    case "not_started":
      return "Not started";
  }
}

function inferRoundOrder(roundName: string): number {
  const n = roundName.toLowerCase();
  if (n.includes("bye")) return -1;
  if (n.includes("qualif") || n.includes("1st round")) {
    return n.includes("replay") ? 1 : 0;
  }
  if (n.includes("round of 16") || n.includes("r16")) {
    return n.includes("replay") ? 3 : 2;
  }
  if (n.includes("quarter") || n.includes("qtr") || n.includes("qf")) {
    return n.includes("replay") ? 5 : 4;
  }
  if (n.includes("semi")) {
    return n.includes("replay") ? 7 : 6;
  }
  if (n.includes("final") && !n.includes("semi") && !n.includes("quarter")) {
    return n.includes("replay") ? 9 : 8;
  }
  if (n.includes("replay")) return 50;
  return 40;
}

function inferRoundKey(roundName: string): string {
  const n = roundName.toLowerCase();
  if (n.includes("bye")) return "bye";
  if (n.includes("qualif") || (n.includes("1st round") && !n.includes("replay"))) {
    return "preliminary";
  }
  if (n.includes("round of 16")) return "round_of_16";
  if (n.includes("quarter") || n.includes("qtr")) return "quarter_final";
  if (n.includes("semi")) return "semi_final";
  if (n.includes("final")) return "final";
  return "preliminary";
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
  // Level net — cannot infer GF from legacy; leave null unless GF stored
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
    round_name: tie.round_name,
    bracket_slot: tie.bracket_slot ?? 0,
    status,
    is_replay: Boolean(tie.is_replay) || /replay/i.test(tie.round_name),
    replay_of_tie_id: tie.replay_of_tie_id,
    feeds_into_tie_id: tie.feeds_into_tie_id,
    feeds_into_side: tie.feeds_into_side,
    home,
    away,
    winner_side,
    advancement_reason: reason,
    advancement_label: formatAdvancementReason(reason),
    played_on: tie.played_on,
    weekend_label: weekendLabel,
  };
}

function buildRounds(ties: CupCentreTieView[]) {
  const playable = ties.filter((t) => t.status !== "bye");
  const byes = ties.filter((t) => t.status === "bye");
  const groups = new Map<string, CupCentreTieView[]>();
  for (const tie of playable) {
    const key = `${tie.round_order}::${tie.round_name}`;
    const list = groups.get(key) ?? [];
    list.push(tie);
    groups.set(key, list);
  }
  const rounds = [...groups.entries()]
    .map(([key, list]) => {
      const sample = list[0]!;
      return {
        round_key: sample.round_key,
        round_order: sample.round_order,
        round_name: sample.round_name,
        ties: list.sort((a, b) => a.bracket_slot - b.bracket_slot),
        _key: key,
      };
    })
    .sort((a, b) => a.round_order - b.round_order)
    .map(({ _key: _, ...rest }) => rest);

  return { rounds, byes };
}

function teamsRemaining(ties: CupCentreTieView[]): number | null {
  const completeFinal = ties.find(
    (t) =>
      t.round_key === "final" &&
      !t.is_replay &&
      t.status === "complete" &&
      t.winner_side,
  );
  if (completeFinal) return 1;

  // Teams still alive = winners of completed ties in latest unfinished round
  // plus sides in open scheduled ties, excluding eliminated losers.
  const eliminated = new Set<string>();
  const appeared = new Set<string>();

  for (const tie of ties) {
    if (tie.status === "bye" && tie.home) {
      appeared.add(tie.home.name);
      continue;
    }
    if (tie.home) appeared.add(tie.home.name);
    if (tie.away) appeared.add(tie.away.name);
    if (tie.status === "complete" && tie.winner_side) {
      const loser = tie.winner_side === "home" ? tie.away : tie.home;
      if (loser) eliminated.add(loser.name);
    }
  }

  if (appeared.size === 0) return null;
  let remaining = 0;
  for (const name of appeared) {
    if (!eliminated.has(name)) remaining += 1;
  }
  return remaining;
}

function currentRoundName(ties: CupCentreTieView[]): string | null {
  const playable = ties
    .filter((t) => t.status !== "bye")
    .sort((a, b) => a.round_order - b.round_order);
  const open = playable.find(
    (t) =>
      t.status === "scheduled" ||
      t.status === "in_progress" ||
      t.status === "replay_needed",
  );
  if (open) return open.round_name;
  const last = playable[playable.length - 1];
  return last?.round_name ?? null;
}

/**
 * Load Cup Centre for the active season (or `seasonId` for archive viewing).
 */
export async function loadCupCentre(
  seasonId: string | null = null,
): Promise<CupCentreResult> {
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

  const active = seasons.find((s) => s.is_active) ?? seasons[0]!;
  const season = seasonId
    ? (seasons.find((s) => s.id === seasonId) ?? active)
    : active;

  const [{ data: teamsRaw, error: teamsError }, { data: activeTeamsRaw }] =
    await Promise.all([
      supabase.from("teams").select("id, name, season_id"),
      supabase
        .from("teams")
        .select("id, name")
        .eq("season_id", active.id),
    ]);

  if (teamsError) return { status: "error", message: teamsError.message };

  const teams = (teamsRaw ?? []) as Pick<Team, "id" | "name" | "season_id">[];
  const teamsById = new Map(teams.map((t) => [t.id, t.name]));
  const activeByFranchise = mapActiveTeamIdsByFranchise(
    (activeTeamsRaw ?? []) as { id: string; name: string }[],
  );

  // Current cup holder (most recent Cup Winners honour)
  const { data: cupHonours, error: honoursError } = await supabase
    .from("honours")
    .select("id, title, season_label, season_id, team_id")
    .eq("title", "Cup Winners");

  if (honoursError) return { status: "error", message: honoursError.message };

  const honourRows = (cupHonours ?? []) as Pick<
    Honour,
    "id" | "title" | "season_label" | "season_id" | "team_id"
  >[];

  let current_holder: CupCentrePageData["current_holder"] = null;
  if (honourRows.length > 0) {
    const withSeason = honourRows.map((h) => {
      const s = seasons.find((x) => x.id === h.season_id);
      return {
        h,
        starts: s?.starts_on ?? "",
        name: h.team_id ? teamsById.get(h.team_id) ?? "Unknown" : "Unknown",
      };
    });
    withSeason.sort((a, b) => b.starts.localeCompare(a.starts));
    const top = withSeason[0]!;
    current_holder = {
      team_name: top.name,
      link_team_id: linkTeamIdForName(top.name, activeByFranchise),
      season_label: top.h.season_label ?? seasons.find((s) => s.id === top.h.season_id)?.name ?? null,
    };
  }

  // Prefer structured competition for this season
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
  let entrant_count: number | null = null;
  let competition_status: CupCentrePageData["competition_status"] = "not_started";
  let competition_name = "Dream League Cup";
  let note: string | null = null;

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
    for (const w of (weekendsRes.data ?? []) as Pick<
      CupWeekend,
      "id" | "label"
    >[]) {
      weekendsById.set(w.id, w.label);
    }
    entrant_count = (entrantsRes.data ?? []).length;
  } else {
    // Legacy flat cup_ties for this season (historical archive path)
    const { data: legacyTies, error: legacyError } = await supabase
      .from("cup_ties")
      .select("*")
      .eq("season_id", season.id)
      .eq("competition", "dream_league_cup");

    if (legacyError) return { status: "error", message: legacyError.message };
    tiesRaw = (legacyTies ?? []) as TieRow[];

    if (tiesRaw.length === 0) {
      competition_status = "not_started";
      note = season.is_active
        ? "Cup draw not generated yet. The commissioner configures cup weekends and presses Generate Draw."
        : "No Dream League Cup fixtures recorded for this season.";
    } else {
      competition_status = "legacy";
      note =
        "Showing archived cup ties. Structured bracket links may be limited for older seasons.";
      const names = new Set<string>();
      for (const t of tiesRaw) {
        const h = sideName(t.home_team_id, t.home_name, teamsById);
        const a = sideName(t.away_team_id, t.away_name, teamsById);
        if (h) names.add(h);
        if (a) names.add(a);
      }
      entrant_count = names.size;
    }
  }

  const views = tiesRaw.map((t) =>
    toTieView(
      t,
      teamsById,
      activeByFranchise,
      t.weekend_id ? (weekendsById.get(t.weekend_id) ?? null) : null,
    ),
  );

  const { rounds, byes } = buildRounds(views);
  const ties_by_id: Record<string, CupCentreTieView> = {};
  for (const t of views) ties_by_id[t.id] = t;

  const seasonOptions = seasons.map((s) => ({
    id: s.id,
    name: s.name,
    is_active: s.is_active,
  }));

  return {
    status: "ok",
    data: {
      season: {
        id: season.id,
        name: season.name,
        is_active: season.is_active,
      },
      seasons: seasonOptions,
      competition_name,
      competition_status,
      competition_status_label: statusLabel(competition_status),
      current_round_name: currentRoundName(views),
      teams_remaining: teamsRemaining(views),
      entrant_count,
      current_holder,
      rounds,
      byes,
      ties_by_id,
      note,
    },
  };
}
