/**
 * Local / pre-auth Cup Centre preview.
 *
 * Runs the real generateDraw engine, then simulates weekend scores so you can
 * review bracket layout, winner progression, and nested replay behaviour
 * without platform admin authentication or Supabase writes.
 */

import { assembleCupCentreViews } from "@/lib/league/cup-centre-bracket";
import type { CupCentrePageData, CupCentreTieView } from "@/lib/league/cup-centre-shared";
import { formatCupDateRange } from "@/lib/league/cup-date-format";
import {
  advanceWinner,
  applyResolution,
  createReplayTie,
  formatAdvancementReason,
  generateDraw,
  resolveTie,
} from "@/lib/league/cup-engine";
import type {
  CupEngineTie,
  CupEntrantRef,
  CupTieScoreline,
  CupWeekendInput,
} from "@/lib/league/cup-shared";

const DEMO_TEAM_NAMES = [
  "SHEFSPANYOL",
  "CASEMIGOS",
  "DREAMVILLE",
  "ERIMUS",
  "NUTMEG UTD",
  "SPORTING HOOF",
  "RASH IN THE ATTIC",
  "CHARLIE'S ANGELS",
  "MICHU IN DE GEA BAR",
  "TIKI TAKA FC",
  "ROBS ROVERS",
  "DURHAM DYNAMO",
  "ONE AND A HALF A HARPER FC",
  "DUGGAN'S DREAMERS",
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function weekends(count: number): CupWeekendInput[] {
  // Staggered Feb–Apr 2027 windows for readable round headers.
  const starts = ["2027-02-05", "2027-02-26", "2027-03-19", "2027-04-09", "2027-04-30"];
  const ends = ["2027-02-08", "2027-03-01", "2027-03-22", "2027-04-12", "2027-05-03"];
  const out: CupWeekendInput[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      id: `demo-weekend-${i}`,
      label: `Cup Weekend ${i + 1}`,
      starts_on: starts[i] ?? `2027-0${Math.min(i + 5, 9)}-01`,
      ends_on: ends[i] ?? `2027-0${Math.min(i + 5, 9)}-04`,
      sort_order: i,
    });
  }
  return out;
}

function score(
  homeGf: number,
  homeGa: number,
  awayGf: number,
  awayGa: number,
): CupTieScoreline {
  return {
    home: { goals_for: homeGf, goals_against: homeGa },
    away: { goals_for: awayGf, goals_against: awayGa },
  };
}

function play(
  tie: CupEngineTie,
  line: CupTieScoreline,
  random: () => number,
): CupEngineTie {
  return applyResolution(
    tie,
    line,
    resolveTie(line, { is_replay: tie.is_replay, random }),
  );
}

/**
 * Simulate first-round results covering weekend_score, goals_scored,
 * replay→weekend win, and replay→random_draw — then advance winners.
 */
function simulateOpeningRound(
  ties: CupEngineTie[],
  random: () => number,
): CupEngineTie[] {
  let list = [...ties];
  const byId = () => new Map(list.map((t) => [t.id, t]));

  const replace = (updated: CupEngineTie) => {
    list = list.map((t) => (t.id === updated.id ? updated : t));
  };
  const add = (tie: CupEngineTie) => {
    list = [...list, tie];
  };

  const scheduled = list
    .filter((t) => t.status === "scheduled" && !t.is_replay)
    .sort((a, b) => {
      if (a.round_order !== b.round_order) return a.round_order - b.round_order;
      return a.bracket_slot - b.bracket_slot;
    });

  if (scheduled.length === 0) return list;

  const firstOrder = scheduled[0]!.round_order;
  const opening = scheduled.filter((t) => t.round_order === firstOrder);

  const patterns: CupTieScoreline[] = [
    score(3, 1, 1, 1), // home weekend_score
    score(2, 1, 1, 0), // level net → away goals_scored (2 vs 1 GF)
    score(1, 0, 1, 0), // fully level → replay
    score(2, 2, 2, 2), // fully level → replay → random_draw
    score(4, 0, 0, 2), // home weekend_score
    score(0, 1, 2, 0), // away weekend_score
  ];

  for (let i = 0; i < opening.length; i++) {
    const tie = byId().get(opening[i]!.id)!;
    const line = patterns[i % patterns.length]!;
    let resolved = play(tie, line, random);

    if (resolved.status === "replay_needed") {
      const nextWeekend = (tie.weekend_index ?? 0) + 1;
      const replay = createReplayTie(resolved, {
        weekend_index: nextWeekend,
        random,
      });
      replace(resolved);

      // Pattern index 2 → decisive replay; index 3 → level replay → random_draw
      const replayLine =
        i % patterns.length === 3 ? score(0, 0, 0, 0) : score(2, 0, 0, 1);
      const replayResolved = play(replay, replayLine, random);
      add(replayResolved);
      resolved = {
        ...resolved,
        status: "complete",
        winner_side: replayResolved.winner_side,
        advancement_reason: replayResolved.advancement_reason,
      };
      replace(resolved);
    } else {
      replace(resolved);
    }

    // Advance winner into the next shell when feed links exist.
    const from = byId().get(resolved.id)!;
    if (
      from.status === "complete" &&
      from.winner_side &&
      from.feeds_into_tie_id &&
      from.feeds_into_side
    ) {
      const replayOf = list.find(
        (t) =>
          t.is_replay &&
          t.replay_of_tie_id === from.id &&
          t.status === "complete",
      );
      const source = replayOf ?? from;
      const dest = byId().get(from.feeds_into_tie_id);
      if (dest) {
        try {
          replace(
            advanceWinner(
              {
                ...source,
                feeds_into_tie_id: from.feeds_into_tie_id,
                feeds_into_side: from.feeds_into_side,
              },
              dest,
            ),
          );
        } catch {
          // Leave shell empty if advance fails
        }
      }
    }
  }

  return list;
}

function engineToView(
  tie: CupEngineTie,
  weekend: CupWeekendInput | null,
): CupCentreTieView {
  const home = tie.home
    ? {
        team_id: tie.home.team_id,
        name: tie.home.name,
        link_team_id: null as string | null,
        net: tie.home_score,
        goals_for: tie.home_gf,
        goals_against: tie.home_ga,
      }
    : null;
  const away = tie.away
    ? {
        team_id: tie.away.team_id,
        name: tie.away.name,
        link_team_id: null as string | null,
        net: tie.away_score,
        goals_for: tie.away_gf,
        goals_against: tie.away_ga,
      }
    : null;

  return {
    id: tie.id,
    round_key: tie.round_key,
    round_order: tie.round_order,
    round_name: tie.is_replay
      ? tie.round_name.replace(/\s*Replay\s*/gi, " ").trim() || tie.round_name
      : tie.round_name,
    bracket_slot: tie.bracket_slot,
    bracket_label: "",
    status: tie.status,
    is_replay: tie.is_replay,
    replay_of_tie_id: tie.replay_of_tie_id,
    feeds_into_tie_id: tie.feeds_into_tie_id,
    feeds_into_side: tie.feeds_into_side,
    feeds_into_round_name: null,
    home,
    away,
    home_placeholder: null,
    away_placeholder: null,
    winner_side: tie.winner_side,
    advancement_reason: tie.advancement_reason,
    advancement_label: formatAdvancementReason(tie.advancement_reason),
    played_on: null,
    weekend_label: weekend?.label ?? null,
    weekend_starts_on: weekend?.starts_on ?? null,
    weekend_ends_on: weekend?.ends_on ?? null,
    replays: [],
    goalscorers: [],
  };
}

export type LocalCupPreviewOptions = {
  /** 2–16 team names; defaults to a 14-team Dream League–style list (byes). */
  teamNames?: string[];
  /** Deterministic seed for draw shuffle + random_draw. */
  seed?: number;
};

/**
 * Build a full Cup Centre page model from a local Generate Draw + simulated scores.
 * Safe to call from the client — pure functions, no network.
 */
export function buildLocalCupCentrePreview(
  options: LocalCupPreviewOptions = {},
): CupCentrePageData {
  const names = (options.teamNames?.length
    ? options.teamNames
    : DEMO_TEAM_NAMES
  ).slice(0, 16);
  if (names.length < 2) {
    throw new Error("Local preview needs at least 2 team names.");
  }

  const random = rng(options.seed ?? 42);
  const entrants: CupEntrantRef[] = names.map((name, i) => ({
    id: `demo-team-${i}`,
    team_id: null,
    name,
  }));

  const roundCount = Math.ceil(Math.log2(names.length)) + 1;
  const draw = generateDraw({
    competition_key: "dream_league_cup",
    competition_name: "Dream League Cup",
    season_id: "local-preview",
    entrants,
    weekends: weekends(Math.max(roundCount, 4)),
    random,
  });

  const simulated = simulateOpeningRound(draw.ties, random);

  const views = simulated.map((t) =>
    engineToView(
      t,
      t.weekend_index != null ? (draw.weekends[t.weekend_index] ?? null) : null,
    ),
  );

  const assembled = assembleCupCentreViews(views);

  return {
    season: {
      id: "local-preview",
      name: "Local preview",
      is_active: true,
    },
    competition_name: "Dream League Cup (local preview)",
    competition_status: "in_progress",
    competition_status_label: "Local preview",
    current_round_name: assembled.current_round_name,
    teams_remaining: assembled.teams_remaining,
    entrant_count: names.length,
    rounds: assembled.rounds,
    byes: assembled.byes,
    ties_by_id: assembled.ties_by_id,
    note:
      "Living competition preview — bracket and scores are simulated in the browser and not saved.",
    setup: {
      competition_id: null,
      entrant_count: names.length,
      planned_rounds: [],
      planned_bye_count: 0,
      weekends: draw.weekends.map((w, i) => ({
        id: w.id ?? `demo-weekend-${i}`,
        label: w.label,
        starts_on: w.starts_on,
        ends_on: w.ends_on,
        sort_order: w.sort_order,
        date_label: formatCupDateRange(w.starts_on, w.ends_on) ?? w.label,
      })),
      awaiting_official_draw: false,
      needs_weekends: false,
      draw_conducted_at: null,
      draw_conducted_by_label: null,
      hint: null,
    },
  };
}

/** Empty shell so Cup Centre can offer local preview when Supabase is unset. */
export function buildCupCentreEmptyShell(
  seasonName = "Active season",
): CupCentrePageData {
  return {
    season: {
      id: "local",
      name: seasonName,
      is_active: true,
    },
    competition_name: "Dream League Cup",
    competition_status: "not_started",
    competition_status_label: "Not started",
    current_round_name: null,
    teams_remaining: null,
    entrant_count: DEMO_TEAM_NAMES.length,
    rounds: [],
    byes: [],
    ties_by_id: {},
    note:
      "No live draw yet. Awaiting Official Draw from Platform Administration. Preview competition reviews the UX now.",
    setup: {
      competition_id: null,
      entrant_count: DEMO_TEAM_NAMES.length,
      planned_rounds: [],
      planned_bye_count: 0,
      weekends: [],
      awaiting_official_draw: true,
      needs_weekends: true,
      draw_conducted_at: null,
      draw_conducted_by_label: null,
      hint:
        "Platform Administration configures cup weekends and conducts the official draw as a deliberate event.",
    },
  };
}
