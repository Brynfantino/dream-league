/**
 * Assemble Cup Centre bracket columns from tie views.
 * Shared by the live loader and the local (pre-auth) preview builder.
 */

import { formatCupDateRange } from "@/lib/league/cup-date-format";
import type {
  CupCentrePageData,
  CupCentreRoundColumn,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

function pairKey(home: string | null, away: string | null): string | null {
  if (!home || !away) return null;
  return [home.toLowerCase(), away.toLowerCase()].sort().join("::");
}

function shortRoundLabel(roundName: string): string {
  const n = roundName.toLowerCase();
  if (n.includes("qualif") || n.includes("1st")) return "Q";
  if (n.includes("16")) return "R16";
  if (n.includes("quarter") || n.includes("qtr")) return "QF";
  if (n.includes("semi")) return "SF";
  if (n.includes("final") && !n.includes("semi") && !n.includes("quarter")) {
    return "F";
  }
  return "R";
}

export function winnerPlaceholder(source: CupCentreTieView): string {
  if (source.status === "bye") {
    return source.home?.name ? `${source.home.name}` : "Bye";
  }
  const label =
    source.bracket_label ||
    `${shortRoundLabel(source.round_name)}${source.bracket_slot + 1}`;
  return `Winner ${label}`;
}

/** Sequential labels after column order is final (Q1–Q8 includes byes). */
function assignBracketLabels(rounds: CupCentreRoundColumn[]): void {
  for (const round of rounds) {
    const prefix = shortRoundLabel(round.round_name);
    round.ties.forEach((tie, index) => {
      if (round.round_key === "final") {
        tie.bracket_label = "Final";
      } else {
        tie.bracket_label = `${prefix}${index + 1}`;
      }
    });
  }
}

/**
 * Nest replay fixtures under their primary tie so the bracket stays a clean
 * path to the final. Prefer replay_of_tie_id; fall back to matching pair names.
 */
export function nestReplays(ties: CupCentreTieView[]): CupCentreTieView[] {
  const byId = new Map(
    ties.map((t) => [t.id, { ...t, replays: [] as CupCentreTieView[] }]),
  );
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
      if (
        replay.winner_side &&
        (!parent.winner_side || parent.status === "replay_needed")
      ) {
        // Replays sometimes swap home/away vs the primary — map by team name.
        const replayWinnerName =
          replay.winner_side === "home"
            ? replay.home?.name
            : replay.away?.name;
        const norm = (n: string | null | undefined) =>
          (n ?? "").trim().toLowerCase();
        const rw = norm(replayWinnerName);
        if (rw && norm(parent.home?.name) === rw) {
          parent.winner_side = "home";
        } else if (rw && norm(parent.away?.name) === rw) {
          parent.winner_side = "away";
        } else {
          parent.winner_side = replay.winner_side;
        }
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

function feedSortKey(
  tie: CupCentreTieView,
  destIndex: Map<string, { order: number; sideRank: number }>,
): number {
  if (tie.feeds_into_tie_id) {
    const dest = destIndex.get(tie.feeds_into_tie_id);
    if (dest) {
      const sideRank = tie.feeds_into_side === "away" ? 1 : 0;
      return dest.order * 10 + sideRank;
    }
  }
  return 10_000 + tie.bracket_slot;
}

/**
 * Build round columns. Bye fixtures are merged into the opening column so the
 * bracket reads as one left→right path (no detached Byes section).
 */
export function buildRounds(ties: CupCentreTieView[]): {
  rounds: CupCentreRoundColumn[];
  byes: CupCentreTieView[];
} {
  const byes = ties.filter((t) => t.status === "bye");
  const playable = ties.filter((t) => t.status !== "bye");

  const groups = new Map<string, CupCentreTieView[]>();
  for (const tie of playable) {
    const key = `${tie.round_order}::${tie.round_key}::${tie.round_name}`;
    const list = groups.get(key) ?? [];
    list.push(tie);
    groups.set(key, list);
  }

  let rounds = [...groups.entries()]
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
        date_label: null,
        ties: sorted,
      };
    })
    .sort((a, b) => a.round_order - b.round_order);

  if (rounds.length > 0 && byes.length > 0) {
    const first = rounds[0]!;
    const next = rounds[1];
    const destIndex = new Map<string, { order: number; sideRank: number }>();
    if (next) {
      next.ties.forEach((t, i) => {
        destIndex.set(t.id, { order: i, sideRank: 0 });
      });
    }

    const opening = [...byes, ...first.ties].sort((a, b) => {
      const ak = feedSortKey(a, destIndex);
      const bk = feedSortKey(b, destIndex);
      if (ak !== bk) return ak - bk;
      return a.bracket_slot - b.bracket_slot;
    });

    const openingName =
      first.round_key === "preliminary" || /qualif|1st/i.test(first.round_name)
        ? "1st Round"
        : first.round_name;

    rounds = [
      {
        ...first,
        round_name: openingName,
        ties: opening,
      },
      ...rounds.slice(1),
    ];
  } else if (rounds.length === 0 && byes.length > 0) {
    rounds = [
      {
        round_key: "preliminary",
        round_order: 0,
        round_name: "1st Round",
        date_label: null,
        ties: [...byes].sort((a, b) => a.bracket_slot - b.bracket_slot),
      },
    ];
  }

  assignBracketLabels(rounds);
  return { rounds, byes };
}

function enrichRoundDates(rounds: CupCentreRoundColumn[]): void {
  for (const round of rounds) {
    let start: string | null = null;
    let end: string | null = null;
    for (const tie of round.ties) {
      if (tie.status === "bye") continue;
      if (tie.weekend_starts_on) {
        if (!start || tie.weekend_starts_on < start) {
          start = tie.weekend_starts_on;
        }
      }
      if (tie.weekend_ends_on) {
        if (!end || tie.weekend_ends_on > end) {
          end = tie.weekend_ends_on;
        }
      }
    }
    round.date_label = formatCupDateRange(start, end ?? start);
  }
}

function enrichPlaceholders(
  rounds: CupCentreRoundColumn[],
  byes: CupCentreTieView[],
): void {
  const all = [...byes, ...rounds.flatMap((r) => r.ties)];
  // Prefer column identity for labels (includes merged opening ties once).
  const columnTies = rounds.flatMap((r) => r.ties);
  const byId = new Map(columnTies.map((t) => [t.id, t]));
  for (const b of byes) {
    if (!byId.has(b.id)) byId.set(b.id, b);
  }

  const feeder = new Map<string, CupCentreTieView>();
  for (const tie of byId.values()) {
    if (tie.feeds_into_tie_id && tie.feeds_into_side) {
      feeder.set(`${tie.feeds_into_tie_id}:${tie.feeds_into_side}`, tie);
    }
  }

  for (const tie of byId.values()) {
    const dest = tie.feeds_into_tie_id
      ? byId.get(tie.feeds_into_tie_id)
      : undefined;
    tie.feeds_into_round_name = dest?.round_name ?? null;

    const homeSrc = feeder.get(`${tie.id}:home`);
    const awaySrc = feeder.get(`${tie.id}:away`);
    tie.home_placeholder = homeSrc
      ? winnerPlaceholder(homeSrc)
      : "Winner TBC";
    tie.away_placeholder = awaySrc
      ? winnerPlaceholder(awaySrc)
      : "Winner TBC";
  }
}

export function teamsRemaining(ties: CupCentreTieView[]): number | null {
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

export function currentRoundName(ties: CupCentreTieView[]): string | null {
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

export function assembleCupCentreViews(views: CupCentreTieView[]): {
  rounds: CupCentreRoundColumn[];
  byes: CupCentreTieView[];
  ties_by_id: Record<string, CupCentreTieView>;
  teams_remaining: number | null;
  current_round_name: string | null;
} {
  const nested = nestReplays(views);
  const { rounds, byes } = buildRounds(nested);
  enrichPlaceholders(rounds, byes);
  enrichRoundDates(rounds);

  const ties_by_id: Record<string, CupCentreTieView> = {};
  for (const t of nested) {
    ties_by_id[t.id] = t;
    for (const r of t.replays) ties_by_id[r.id] = r;
  }
  // Prefer enriched copies from round columns (placeholders + feed labels).
  for (const round of rounds) {
    for (const t of round.ties) ties_by_id[t.id] = t;
  }

  return {
    rounds,
    byes,
    ties_by_id,
    teams_remaining: teamsRemaining(nested),
    current_round_name: currentRoundName(nested),
  };
}

export type AssemblePageFields = Pick<
  CupCentrePageData,
  | "rounds"
  | "byes"
  | "ties_by_id"
  | "teams_remaining"
  | "current_round_name"
>;
