/**
 * Assemble Cup Centre bracket columns from tie views.
 * Shared by the live loader and the local (pre-auth) preview builder.
 */

import type {
  CupCentrePageData,
  CupCentreRoundColumn,
  CupCentreTieView,
} from "@/lib/league/cup-centre-shared";

function pairKey(home: string | null, away: string | null): string | null {
  if (!home || !away) return null;
  return [home.toLowerCase(), away.toLowerCase()].sort().join("::");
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
  const ties_by_id: Record<string, CupCentreTieView> = {};
  for (const t of nested) {
    ties_by_id[t.id] = t;
    for (const r of t.replays) ties_by_id[r.id] = r;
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
