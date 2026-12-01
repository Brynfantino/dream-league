/**
 * Reconstruct Cup History bracket graph from flat archive ties.
 *
 * Archives only store played fixtures (Excel order). Live Cup Centre persists
 * byes + feeds_into + feed-ordered slots. This module synthesizes the same
 * shape so History reuses assembleCupCentreViews / CupBracket unchanged:
 *   - bye fixtures in the opening column
 *   - path order (connectors are positional: left 2i/2i+1 → right i)
 */

import { nestReplays } from "@/lib/league/cup-centre-bracket";
import type { CupCentreTieView } from "@/lib/league/cup-centre-shared";
import type { CupSide } from "@/types/database";

function normName(name: string | null | undefined): string {
  return (name ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, "");
}

function winnerName(tie: CupCentreTieView): string | null {
  if (tie.status === "bye") return tie.home?.name ?? null;
  if (!tie.winner_side) return null;
  return tie.winner_side === "home"
    ? (tie.home?.name ?? null)
    : (tie.away?.name ?? null);
}

function teamsAppearing(ties: CupCentreTieView[]): Set<string> {
  const names = new Set<string>();
  for (const tie of ties) {
    if (tie.home) names.add(normName(tie.home.name));
    if (tie.away) names.add(normName(tie.away.name));
  }
  return names;
}

function groupByRoundOrder(
  ties: CupCentreTieView[],
): { orders: number[]; groups: Map<number, CupCentreTieView[]> } {
  const groups = new Map<number, CupCentreTieView[]>();
  for (const tie of ties) {
    if (tie.status === "bye") continue;
    const list = groups.get(tie.round_order) ?? [];
    list.push(tie);
    groups.set(tie.round_order, list);
  }
  const orders = [...groups.keys()].sort((a, b) => a - b);
  return { orders, groups };
}

function makeBye(
  team: NonNullable<CupCentreTieView["home"]>,
  dest: CupCentreTieView,
  side: CupSide,
  seasonSlug: string,
  index: number,
  openingRound: CupCentreTieView,
): CupCentreTieView {
  return {
    id: `${seasonSlug}-bye-${index}-${normName(team.name)}`,
    round_key: "preliminary",
    round_order: openingRound.round_order,
    round_name: openingRound.round_name,
    bracket_slot: index,
    bracket_label: "",
    status: "bye",
    is_replay: false,
    replay_of_tie_id: null,
    feeds_into_tie_id: dest.id,
    feeds_into_side: side,
    feeds_into_round_name: dest.round_name,
    home: {
      team_id: team.team_id,
      name: team.name,
      link_team_id: team.link_team_id,
      net: null,
      goals_for: null,
      goals_against: null,
    },
    away: null,
    home_placeholder: null,
    away_placeholder: null,
    winner_side: "home",
    advancement_reason: "bye",
    advancement_label: "Bye",
    played_on: null,
    weekend_label: null,
    weekend_starts_on: null,
    weekend_ends_on: null,
    replays: [],
    goalscorers: [],
  };
}

/**
 * Order `feeders` so pairs that feed each dest sit adjacent (home then away),
 * matching CupBracket connector geometry. Sets feeds_into_* on each matched feeder.
 */
function reorderFeedersToMatchDests(
  feeders: CupCentreTieView[],
  dests: CupCentreTieView[],
): CupCentreTieView[] {
  const ordered: CupCentreTieView[] = [];
  const used = new Set<string>();

  for (const dest of dests) {
    for (const side of ["home", "away"] as const) {
      const team = dest[side];
      if (!team) continue;
      const key = normName(team.name);
      const feeder = feeders.find((f) => {
        if (used.has(f.id)) return false;
        return normName(winnerName(f)) === key;
      });
      if (!feeder) continue;
      feeder.feeds_into_tie_id = dest.id;
      feeder.feeds_into_side = side;
      feeder.feeds_into_round_name = dest.round_name;
      used.add(feeder.id);
      ordered.push(feeder);
    }
  }

  for (const f of feeders) {
    if (!used.has(f.id)) ordered.push(f);
  }

  ordered.forEach((tie, index) => {
    tie.bracket_slot = index;
  });
  return ordered;
}

function synthesizeByes(
  opening: CupCentreTieView[],
  next: CupCentreTieView[],
  seasonSlug: string,
): CupCentreTieView[] {
  const openingTeams = teamsAppearing(opening);
  const sample = opening[0] ?? next[0]!;
  const byes: CupCentreTieView[] = [];
  let byeIndex = 0;

  for (const dest of next) {
    for (const side of ["home", "away"] as const) {
      const team = dest[side];
      if (!team) continue;
      if (openingTeams.has(normName(team.name))) continue;
      byes.push(makeBye(team, dest, side, seasonSlug, byeIndex, sample));
      byeIndex += 1;
    }
  }
  return byes;
}

function copyLayoutFields(
  from: CupCentreTieView,
  to: CupCentreTieView,
): void {
  to.bracket_slot = from.bracket_slot;
  to.feeds_into_tie_id = from.feeds_into_tie_id;
  to.feeds_into_side = from.feeds_into_side;
  to.feeds_into_round_name = from.feeds_into_round_name;
  // Winner may have been resolved from a nested replay during matching.
  to.winner_side = from.winner_side;
  to.status = from.status;
  to.advancement_reason = from.advancement_reason;
  to.advancement_label = from.advancement_label;
}

/**
 * Return flat views (original ties + synthesized byes) with feeds_into and
 * bracket_slot set for path-correct Cup Centre assembly. Replays stay flat
 * (`is_replay`) so assembleCupCentreViews can nest them again.
 */
export function prepareCupHistoryBracket(
  views: CupCentreTieView[],
  seasonSlug: string,
): CupCentreTieView[] {
  const nested = nestReplays(views);
  const { orders, groups } = groupByRoundOrder(nested);
  if (orders.length === 0) return views;

  for (const order of orders) {
    const list = groups.get(order)!;
    list.sort(
      (a, b) => a.bracket_slot - b.bracket_slot || a.id.localeCompare(b.id),
    );
    groups.set(order, list);
  }

  let byes: CupCentreTieView[] =
    orders.length >= 2
      ? synthesizeByes(
          groups.get(orders[0]!)!,
          groups.get(orders[1]!)!,
          seasonSlug,
        )
      : [];

  for (let i = orders.length - 2; i >= 1; i--) {
    const feeders = groups.get(orders[i]!)!;
    const dests = groups.get(orders[i + 1]!)!;
    groups.set(orders[i]!, reorderFeedersToMatchDests(feeders, dests));
  }

  if (orders.length >= 2) {
    const opening = groups.get(orders[0]!)!;
    const next = groups.get(orders[1]!)!;
    const openingPaths = reorderFeedersToMatchDests(
      [...byes, ...opening],
      next,
    );
    const byeIds = new Set(byes.map((b) => b.id));
    byes = openingPaths.filter((t) => byeIds.has(t.id));
    groups.set(
      orders[0]!,
      openingPaths.filter((t) => !byeIds.has(t.id)),
    );
  }

  // Write layout back onto the original flat views (nested objects are copies).
  const originals = new Map(views.map((v) => [v.id, v]));
  for (const order of orders) {
    for (const tie of groups.get(order)!) {
      const orig = originals.get(tie.id);
      if (orig) copyLayoutFields(tie, orig);
    }
  }

  return [...byes, ...views];
}
