import { connection } from "next/server";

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

function pairKey(home: string | null, away: string | null): string | null {
  if (!home || !away) return null;
  return [home.toLowerCase(), away.toLowerCase()].sort().join("::");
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
    home,
    away,
    winner_side,
    advancement_reason: reason,
    advancement_label: formatAdvancementReason(reason),
    played_on: tie.played_on,
    weekend_label: weekendLabel,
    replays: [],
  };
}

/**
 * Nest replay fixtures under their primary tie so the bracket stays a clean
 * path to the final. Prefer replay_of_tie_id; fall back to matching pair names.
 */
function nestReplays(ties: CupCentreTieView[]): CupCentreTieView[] {
  const byId = new Map(ties.map((t) => [t.id, { ...t, replays: [] as CupCentreTieView[] }]));
  const primaries = [...byId.values()].filter((t) => !t.is_replay);
  const replays = [...byId.values()].filter((t) => t.is_replay);

  const primaryByPair = new Map<string, CupCentreTieView>();
  for (const p of primaries) {
    const key = pairKey(p.home?.name ?? null, p.away?.name ?? null);
    if (key) primaryByPair.set(key, p);
  }

  for (const replay of replays) {
    let parent =
      (replay.replay_of_tie_id
        ? byId.get(replay.replay_of_tie_id)
        : undefined) ?? null;
    if (!parent || parent.is_replay) {
      const key = pairKey(replay.home?.name ?? null, replay.away?.name ?? null);
      parent = key ? (primaryByPair.get(key) ?? null) : null;
    }
    if (parent && !parent.is_replay) {
      parent.replays.push({ ...replay, replays: [] });
      // Surface latest advancement / winner on the primary when replay decided it.
      if (replay.winner_side && (!parent.winner_side || parent.status === "replay_needed")) {
        parent.winner_side = replay.winner_side;
        parent.advancement_reason = replay.advancement_reason;
        parent.advancement_label = replay.advancement_label;
        if (parent.status === "replay_needed" || parent.status === "played") {
          parent.status = "complete";
        }
      }
    }
  }

  return primaries.map((p) => {
    const withReplays = byId.get(p.id)!;
    withReplays.replays.sort((a, b) =>
      (a.played_on ?? "").localeCompare(b.played_on ?? ""),
    );
    return withReplays;
  });
}

/**
 * Build bracket columns from primary ties. Prefer feed graph ordering so the
 * route to the final stays visually aligned when feeds_into_* is present.
 */
function buildRounds(ties: CupCentreTieView[]) {
  const byes = ties.filter((t) => t.status === "bye");
  const playable = ties.filter((t) => t.status !== "bye");

  const groups = new Map<string, CupCentreTieView[]>();
  for (const tie of playable) {
    const key = `${tie.round_order}::${tie.round_key}::${tie.round_name}`;
    const list = groups.get(key) ?? [];
    list.push(tie);
    groups.set(key, list);
  }

  const rounds = [...groups.entries()]
    .map(([, list]) => {
      const sample = list[0]!;
      const sorted = [...list].sort((a, b) => {
        if (a.bracket_slot !== b.bracket_slot) {
          return a.bracket_slot - b.bracket_slot;
        }
        return a.id.localeCompare(b.id);
      });
      return {
        round_key: sample.round_key,
        round_order: sample.round_order,
        round_name: sample.round_name,
        ties: sorted,
      };
    })
    .sort((a, b) => a.round_order - b.round_order);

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

  const eliminated = new Set<string>();
  const appeared = new Set<string>();

  for (const tie of ties) {
    if (tie.status === "bye" && tie.home) {
      appeared.add(tie.home.name);
      continue;
    }
    if (tie.home) appeared.add(tie.home.name);
    if (tie.away) appeared.add(tie.away.name);

    const decisive =
      tie.replays.length > 0
        ? (tie.replays[tie.replays.length - 1] ?? tie)
        : tie;
    if (
      (tie.status === "complete" || decisive.status === "complete") &&
      (decisive.winner_side || tie.winner_side)
    ) {
      const winnerSide = decisive.winner_side ?? tie.winner_side;
      const loser = winnerSide === "home" ? tie.away : tie.home;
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
      t.status === "replay_needed" ||
      t.replays.some(
        (r) => r.status === "scheduled" || r.status === "in_progress",
      ),
  );
  if (open) return open.round_name;
  const last = playable[playable.length - 1];
  return last?.round_name ?? null;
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

  const views = nestReplays(
    tiesRaw.map((t) =>
      toTieView(
        t,
        teamsById,
        activeByFranchise,
        t.weekend_id ? (weekendsById.get(t.weekend_id) ?? null) : null,
      ),
    ),
  );

  const { rounds, byes } = buildRounds(views);
  const ties_by_id: Record<string, CupCentreTieView> = {};
  for (const t of views) {
    ties_by_id[t.id] = t;
    for (const r of t.replays) ties_by_id[r.id] = r;
  }

  if (entrant_count == null && views.length > 0) {
    const names = new Set<string>();
    for (const t of views) {
      if (t.home) names.add(t.home.name);
      if (t.away) names.add(t.away.name);
    }
    entrant_count = names.size;
  }

  const hasPrimaryFixtures = views.some((t) => t.status !== "bye") || byes.length > 0;
  const can_generate_draw =
    !hasPrimaryFixtures &&
    (competition_status === "not_started" ||
      competition_status === "draft" ||
      competition_status === "draw_ready");

  let commissionerHint: string | null = null;
  if (can_generate_draw) {
    if (teams.length < 2) {
      commissionerHint = "Need at least 2 active-season teams before Generate Draw.";
    } else if (teams.length > 16) {
      commissionerHint =
        "Active season has more than 16 teams — trim entrants before Generate Draw.";
    } else if (weekend_count === 0) {
      commissionerHint =
        "Generate Draw will create the competition, seed entrants from the active squad list, and add cup weekends for each knockout round.";
    } else {
      commissionerHint =
        "Press Generate Draw to shuffle entrants into the knockout bracket.";
    }
  }

  const commissioner: CupCentreCommissioner = {
    can_generate_draw: can_generate_draw && teams.length >= 2 && teams.length <= 16,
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
      current_round_name: currentRoundName(views),
      teams_remaining: teamsRemaining(views),
      entrant_count,
      rounds,
      byes,
      ties_by_id,
      note,
      commissioner,
    },
  };
}
