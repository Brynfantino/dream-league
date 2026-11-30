/**
 * Dream League cup competition engine (pure functions).
 *
 * Commissioner flow: configure cup weekends → Generate Draw.
 * Scoring (PRD §11): weekend score = GF − GA; then Goals Scored; then replay.
 * After a replay that is still level on points and goals: automatic random draw
 * (no commissioner intervention). Advancement reason is always recorded.
 */

import type {
  CupAdvancementReason,
  CupEngineTie,
  CupEntrantRef,
  CupRoundKey,
  CupRoundPlan,
  CupSide,
  CupSideScore,
  CupTieScoreline,
  CupWeekendInput,
  CompetitionWinner,
  GenerateDrawInput,
  GenerateDrawResult,
  ResolveTieResult,
} from "@/lib/league/cup-shared";
import type { CupCompetition, GoalEvent, GoalEventType } from "@/types/database";

export {
  CUP_ADVANCEMENT_REASON_LABEL,
  type CupAdvancementReason,
  type CupEngineTie,
  type GenerateDrawInput,
  type GenerateDrawResult,
  type ResolveTieResult,
} from "@/lib/league/cup-shared";

const MIN_ENTRANTS = 2;
const MAX_ENTRANTS = 16;

function isPowerOfTwo(n: number): boolean {
  return n > 0 && (n & (n - 1)) === 0;
}

function largestPowerOfTwoLessThan(n: number): number {
  let p = 1;
  while (p * 2 < n) p *= 2;
  return p;
}

function mintId(random: () => number): string {
  const hex = Math.floor(random() * 0xffffffff)
    .toString(16)
    .padStart(8, "0");
  return `cup_${hex}_${Math.floor(random() * 0xffff)
    .toString(16)
    .padStart(4, "0")}`;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function netPoints(score: CupSideScore): number {
  return score.goals_for - score.goals_against;
}

export function weekendNet(score: CupSideScore): number {
  return netPoints(score);
}

/**
 * First-round structure for N entrants (2–16), matching historical DL Cup byes.
 */
export function planFirstRound(entrantCount: number): {
  first_round_team_count: number;
  bye_count: number;
  first_round_ties: number;
  next_round_size: number;
} {
  if (entrantCount < MIN_ENTRANTS || entrantCount > MAX_ENTRANTS) {
    throw new Error(
      `Cup draw requires between ${MIN_ENTRANTS} and ${MAX_ENTRANTS} teams (got ${entrantCount}).`,
    );
  }

  if (isPowerOfTwo(entrantCount)) {
    return {
      first_round_team_count: entrantCount,
      bye_count: 0,
      first_round_ties: entrantCount / 2,
      next_round_size: entrantCount,
    };
  }

  const nextRoundSize = largestPowerOfTwoLessThan(entrantCount);
  const firstRoundTeamCount = 2 * (entrantCount - nextRoundSize);
  const byeCount = entrantCount - firstRoundTeamCount;
  return {
    first_round_team_count: firstRoundTeamCount,
    bye_count: byeCount,
    first_round_ties: firstRoundTeamCount / 2,
    next_round_size: nextRoundSize,
  };
}

function roundKeyForSize(size: number): CupRoundKey {
  switch (size) {
    case 16:
      return "round_of_16";
    case 8:
      return "quarter_final";
    case 4:
      return "semi_final";
    case 2:
      return "final";
    default:
      return "preliminary";
  }
}

function roundNameForKey(key: CupRoundKey): string {
  switch (key) {
    case "round_of_16":
      return "Round of 16";
    case "quarter_final":
      return "Quarter Finals";
    case "semi_final":
      return "Semi-Finals";
    case "final":
      return "Final";
    case "preliminary":
      return "1st Round Qualifier";
  }
}

function honourTitleFor(competition: CupCompetition): string {
  return competition === "bfl_challenge"
    ? "BFL Challenge Winners"
    : "Cup Winners";
}

function weekendIndexFor(
  desired: number,
  weekendCount: number,
): number {
  if (weekendCount <= 0) return 0;
  return Math.min(desired, weekendCount - 1);
}

/**
 * Build ordered primary rounds from entrant count down to the Final.
 * Weekend indices map onto platform-configured cup weekends in order.
 */
export function planRounds(entrantCount: number): CupRoundPlan[] {
  const first = planFirstRound(entrantCount);
  const rounds: CupRoundPlan[] = [];

  if (!isPowerOfTwo(entrantCount)) {
    rounds.push({
      round_key: "preliminary",
      round_order: 0,
      round_name: "1st Round Qualifier",
      target_team_count: first.first_round_team_count,
      weekend_index: 0,
    });
  }

  let size = isPowerOfTwo(entrantCount)
    ? entrantCount
    : first.next_round_size;
  let weekendIndex = rounds.length;
  while (size >= 2) {
    const key = roundKeyForSize(size);
    rounds.push({
      round_key: key,
      round_order: rounds.length,
      round_name: roundNameForKey(key),
      target_team_count: size,
      weekend_index: weekendIndex,
    });
    size = size / 2;
    weekendIndex += 1;
  }

  return rounds;
}

/**
 * Resolve a played cup tie (PRD §11 + random draw after level replay).
 *
 * 1. Higher weekend score (GF−GA) wins → weekend_score
 * 2. Else higher Goals Scored wins → goals_scored
 * 3. Else if this fixture is a replay → random_draw (automatic)
 * 4. Else → replay_needed
 */
export function resolveTie(
  scoreline: CupTieScoreline,
  options: { is_replay: boolean; random?: () => number },
): ResolveTieResult {
  const homeNet = netPoints(scoreline.home);
  const awayNet = netPoints(scoreline.away);

  if (homeNet !== awayNet) {
    return {
      outcome: "winner",
      winner_side: homeNet > awayNet ? "home" : "away",
      advancement_reason: "weekend_score",
    };
  }

  if (scoreline.home.goals_for !== scoreline.away.goals_for) {
    return {
      outcome: "winner",
      winner_side:
        scoreline.home.goals_for > scoreline.away.goals_for ? "home" : "away",
      advancement_reason: "goals_scored",
    };
  }

  if (!options.is_replay) {
    return { outcome: "replay_needed" };
  }

  const random = options.random ?? Math.random;
  const winner_side: CupSide = random() < 0.5 ? "home" : "away";
  return {
    outcome: "winner",
    winner_side,
    advancement_reason: "random_draw",
  };
}

export function applyResolution(
  tie: CupEngineTie,
  scoreline: CupTieScoreline,
  resolution: ResolveTieResult,
): CupEngineTie {
  const home_score = netPoints(scoreline.home);
  const away_score = netPoints(scoreline.away);
  const base: CupEngineTie = {
    ...tie,
    home_gf: scoreline.home.goals_for,
    away_gf: scoreline.away.goals_for,
    home_ga: scoreline.home.goals_against,
    away_ga: scoreline.away.goals_against,
    home_score,
    away_score,
  };

  if (resolution.outcome === "replay_needed") {
    return {
      ...base,
      status: "replay_needed",
      winner_side: null,
      advancement_reason: null,
    };
  }

  return {
    ...base,
    status: "complete",
    winner_side: resolution.winner_side,
    advancement_reason: resolution.advancement_reason,
  };
}

/** Create a replay fixture of a level tie, scheduled on the following weekend. */
export function createReplayTie(
  original: CupEngineTie,
  options: {
    weekend_index: number;
    random?: () => number;
  },
): CupEngineTie {
  const random = options.random ?? Math.random;
  return {
    id: mintId(random),
    round_key: original.round_key,
    round_order: original.round_order,
    round_name: `${original.round_name} Replay`,
    bracket_slot: original.bracket_slot,
    weekend_index: options.weekend_index,
    status: "scheduled",
    is_replay: true,
    replay_of_tie_id: original.id,
    feeds_into_tie_id: original.feeds_into_tie_id,
    feeds_into_side: original.feeds_into_side,
    home: original.home,
    away: original.away,
    home_gf: null,
    away_gf: null,
    home_ga: null,
    away_ga: null,
    home_score: null,
    away_score: null,
    winner_side: null,
    advancement_reason: null,
  };
}

export function winnerEntrant(tie: CupEngineTie): CupEntrantRef | null {
  if (!tie.winner_side) return null;
  return tie.winner_side === "home" ? tie.home : tie.away;
}

export function advanceWinner(
  from: CupEngineTie,
  into: CupEngineTie,
): CupEngineTie {
  const winner = winnerEntrant(from);
  if (!winner || !from.feeds_into_side) {
    throw new Error("Cannot advance: tie has no winner or feed side.");
  }
  if (from.feeds_into_tie_id !== into.id) {
    throw new Error("Cannot advance: feed target mismatch.");
  }

  if (from.feeds_into_side === "home") {
    return { ...into, home: winner };
  }
  return { ...into, away: winner };
}

/**
 * Score a team over a cup weekend from goal_events (future live scoring).
 */
export function scoreTeamWeekend(
  teamId: string,
  weekend: Pick<CupWeekendInput, "starts_on" | "ends_on">,
  events: Pick<GoalEvent, "team_id" | "event_type" | "occurred_on">[],
): CupSideScore {
  let goals_for = 0;
  let goals_against = 0;
  for (const event of events) {
    if (event.team_id !== teamId) continue;
    if (event.occurred_on < weekend.starts_on) continue;
    if (event.occurred_on > weekend.ends_on) continue;
    if (event.event_type === ("outfield_goal" satisfies GoalEventType)) {
      goals_for += 1;
    } else if (event.event_type === ("gk_conceded" satisfies GoalEventType)) {
      goals_against += 1;
    }
  }
  return { goals_for, goals_against };
}

function emptyShell(args: {
  id: string;
  round: CupRoundPlan;
  slot: number;
  weekend_index: number;
}): CupEngineTie {
  return {
    id: args.id,
    round_key: args.round.round_key,
    round_order: args.round.round_order,
    round_name: args.round.round_name,
    bracket_slot: args.slot,
    weekend_index: args.weekend_index,
    status: "scheduled",
    is_replay: false,
    replay_of_tie_id: null,
    feeds_into_tie_id: null,
    feeds_into_side: null,
    home: null,
    away: null,
    home_gf: null,
    away_gf: null,
    home_ga: null,
    away_ga: null,
    home_score: null,
    away_score: null,
    winner_side: null,
    advancement_reason: null,
  };
}

type FeedSlot = { tieIndex: number; side: CupSide };

function placeEntrant(
  shell: CupEngineTie,
  side: CupSide,
  entrant: CupEntrantRef,
): CupEngineTie {
  return side === "home" ? { ...shell, home: entrant } : { ...shell, away: entrant };
}

/** Every home/away seat in the opening knockout round. */
export function allFeedSlots(shellCount: number): FeedSlot[] {
  const slots: FeedSlot[] = [];
  for (let i = 0; i < shellCount; i++) {
    slots.push({ tieIndex: i, side: "home" });
    slots.push({ tieIndex: i, side: "away" });
  }
  return slots;
}

/**
 * Randomise next-round seats before placing byes and qualifier winners.
 * A bye recipient may draw any other advancing side — another bye or a
 * qualifier winner — with equal chance from the shuffle.
 */
export function shuffledFeedSlots(
  shellCount: number,
  random: () => number,
): FeedSlot[] {
  return shuffle(allFeedSlots(shellCount), random);
}

/**
 * Generate a full knockout draw from entrants + ordered cup weekends.
 * Byes auto-complete with advancement_reason = bye and feed the next round.
 */
export function generateDraw(input: GenerateDrawInput): GenerateDrawResult {
  const random = input.random ?? Math.random;
  const warnings: string[] = [];

  if (
    input.entrants.length < MIN_ENTRANTS ||
    input.entrants.length > MAX_ENTRANTS
  ) {
    throw new Error(
      `Cup draw requires between ${MIN_ENTRANTS} and ${MAX_ENTRANTS} teams (got ${input.entrants.length}).`,
    );
  }
  if (input.weekends.length === 0) {
    throw new Error("Configure at least one cup weekend before Generate Draw.");
  }

  const sortedWeekends = [...input.weekends].sort(
    (a, b) => a.sort_order - b.sort_order,
  );
  const rounds = planRounds(input.entrants.length);
  if (sortedWeekends.length < rounds.length) {
    warnings.push(
      `Only ${sortedWeekends.length} cup weekend(s) for ${rounds.length} primary round(s). Later rounds reuse the last weekend; add more weekends for replays where possible.`,
    );
  }

  const shuffled = shuffle(input.entrants, random);
  const firstPlan = planFirstRound(input.entrants.length);
  const ties: CupEngineTie[] = [];

  // Shells for every non-preliminary round.
  const shellsByRound = new Map<number, CupEngineTie[]>();
  for (const round of rounds) {
    if (round.round_key === "preliminary") continue;
    const gameCount = round.target_team_count / 2;
    const wi = weekendIndexFor(round.weekend_index, sortedWeekends.length);
    const shells: CupEngineTie[] = [];
    for (let slot = 0; slot < gameCount; slot++) {
      shells.push(
        emptyShell({
          id: mintId(random),
          round,
          slot,
          weekend_index: wi,
        }),
      );
    }
    shellsByRound.set(round.round_order, shells);
  }

  // Wire feed links between successive knockout rounds.
  const knockoutRounds = rounds.filter((r) => r.round_key !== "preliminary");
  for (let r = 0; r < knockoutRounds.length - 1; r++) {
    const current = shellsByRound.get(knockoutRounds[r]!.round_order)!;
    const next = shellsByRound.get(knockoutRounds[r + 1]!.round_order)!;
    for (let i = 0; i < current.length; i++) {
      const dest = next[Math.floor(i / 2)]!;
      current[i] = {
        ...current[i]!,
        feeds_into_tie_id: dest.id,
        feeds_into_side: i % 2 === 0 ? "home" : "away",
      };
    }
  }

  const openingKnockout = knockoutRounds[0]!;
  const openingShells = shellsByRound.get(openingKnockout.round_order)!;

  if (rounds[0]!.round_key === "preliminary") {
    const prelim = rounds[0]!;
    const prelimWeekend = weekendIndexFor(
      prelim.weekend_index,
      sortedWeekends.length,
    );
    const byeTeams = shuffled.slice(0, firstPlan.bye_count);
    const playing = shuffled.slice(firstPlan.bye_count);

    // Shuffle next-round seats so bye vs bye vs qualifier is random.
    const feedSlots = shuffledFeedSlots(openingShells.length, random);

    // Byes take the first bye_count shuffled seats; qualifiers take the rest.
    // Both are first-round paths — numbered sequentially after placement.
    for (let b = 0; b < byeTeams.length; b++) {
      const slot = feedSlots[b]!;
      const dest = openingShells[slot.tieIndex]!;
      openingShells[slot.tieIndex] = placeEntrant(
        dest,
        slot.side,
        byeTeams[b]!,
      );
      ties.push({
        id: mintId(random),
        round_key: "preliminary",
        round_order: prelim.round_order,
        round_name: prelim.round_name,
        bracket_slot: b,
        weekend_index: null,
        status: "bye",
        is_replay: false,
        replay_of_tie_id: null,
        feeds_into_tie_id: dest.id,
        feeds_into_side: slot.side,
        home: byeTeams[b]!,
        away: null,
        home_gf: null,
        away_gf: null,
        home_ga: null,
        away_ga: null,
        home_score: null,
        away_score: null,
        winner_side: "home",
        advancement_reason: "bye",
      });
    }

    // Qualifiers fill the remaining feed slots.
    for (let i = 0; i < firstPlan.first_round_ties; i++) {
      const slot = feedSlots[firstPlan.bye_count + i]!;
      const dest = openingShells[slot.tieIndex]!;
      ties.push({
        id: mintId(random),
        round_key: "preliminary",
        round_order: prelim.round_order,
        round_name: prelim.round_name,
        bracket_slot: firstPlan.bye_count + i,
        weekend_index: prelimWeekend,
        status: "scheduled",
        is_replay: false,
        replay_of_tie_id: null,
        feeds_into_tie_id: dest.id,
        feeds_into_side: slot.side,
        home: playing[i * 2] ?? null,
        away: playing[i * 2 + 1] ?? null,
        home_gf: null,
        away_gf: null,
        home_ga: null,
        away_ga: null,
        home_score: null,
        away_score: null,
        winner_side: null,
        advancement_reason: null,
      });
    }

    // Renumber opening paths in feed order so byes and qualifiers share Q1…Qn.
    const destOrder = new Map(
      openingShells.map((shell, index) => [shell.id, index]),
    );
    const openingPaths = ties.filter((t) => t.round_key === "preliminary");
    openingPaths.sort((a, b) => {
      const ao =
        (destOrder.get(a.feeds_into_tie_id ?? "") ?? 0) * 2 +
        (a.feeds_into_side === "away" ? 1 : 0);
      const bo =
        (destOrder.get(b.feeds_into_tie_id ?? "") ?? 0) * 2 +
        (b.feeds_into_side === "away" ? 1 : 0);
      return ao - bo;
    });
    openingPaths.forEach((tie, index) => {
      tie.bracket_slot = index;
    });
  } else {
    // Power-of-two: fill opening knockout shells with shuffled pairs.
    for (let i = 0; i < openingShells.length; i++) {
      openingShells[i] = {
        ...openingShells[i]!,
        home: shuffled[i * 2] ?? null,
        away: shuffled[i * 2 + 1] ?? null,
      };
    }
  }

  for (const round of knockoutRounds) {
    for (const shell of shellsByRound.get(round.round_order) ?? []) {
      ties.push(shell);
    }
  }

  ties.sort((a, b) => {
    if (a.round_order !== b.round_order) return a.round_order - b.round_order;
    return a.bracket_slot - b.bracket_slot;
  });

  return {
    competition_key: input.competition_key,
    competition_name: input.competition_name,
    season_id: input.season_id,
    entrant_count: input.entrants.length,
    bye_count: firstPlan.bye_count,
    rounds,
    weekends: sortedWeekends,
    ties,
    warnings,
  };
}

export function competitionWinnerFromFinal(
  finalTie: CupEngineTie,
  competitionKey: CupCompetition,
): CompetitionWinner | null {
  if (finalTie.round_key !== "final" || finalTie.status !== "complete") {
    return null;
  }
  const winner = winnerEntrant(finalTie);
  if (!winner) return null;
  return {
    team_id: winner.team_id,
    name: winner.name,
    honour_title: honourTitleFor(competitionKey),
  };
}

/** Human-readable advancement blurb for UI / history. */
export function formatAdvancementReason(
  reason: CupAdvancementReason | null | undefined,
): string | null {
  if (!reason) return null;
  switch (reason) {
    case "bye":
      return "Advanced with a bye";
    case "weekend_score":
      return "Won on weekend score (goals scored − goals conceded)";
    case "goals_scored":
      return "Won on goals scored after level weekend score";
    case "random_draw":
      return "Won by random draw after a level replay";
  }
}
