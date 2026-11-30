/**
 * Run: npx tsx src/lib/league/cup-engine.test.ts
 */
import {
  applyResolution,
  competitionWinnerFromFinal,
  createReplayTie,
  formatAdvancementReason,
  generateDraw,
  shuffledFeedSlots,
  planFirstRound,
  planRounds,
  resolveTie,
  scoreTeamWeekend,
  advanceWinner,
} from "@/lib/league/cup-engine";
import type { CupEntrantRef, CupWeekendInput } from "@/lib/league/cup-shared";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function makeEntrants(n: number): CupEntrantRef[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `t${i + 1}`,
    team_id: `t${i + 1}`,
    name: `Team ${i + 1}`,
  }));
}

function weekends(count: number): CupWeekendInput[] {
  return Array.from({ length: count }, (_, i) => ({
    label: `W${i + 1}`,
    starts_on: `2027-0${i + 1}-01`,
    ends_on: `2027-0${i + 1}-02`,
    sort_order: i,
  }));
}

/** Deterministic RNG from a seed. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

let passed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    console.error(`fail - ${name}`);
    throw err;
  }
}

test("planFirstRound matches historical bye patterns", () => {
  assert(planFirstRound(14).bye_count === 2, "14 → 2 byes");
  assert(planFirstRound(14).first_round_ties === 6, "14 → 6 qualifier ties");
  assert(planFirstRound(10).bye_count === 6, "10 → 6 byes");
  assert(planFirstRound(10).first_round_ties === 2, "10 → 2 qualifier ties");
  assert(planFirstRound(11).bye_count === 5, "11 → 5 byes");
  assert(planFirstRound(8).bye_count === 0, "8 → no byes");
  assert(planFirstRound(8).first_round_ties === 4, "8 → 4 ties");
  assert(planFirstRound(2).first_round_ties === 1, "2 → final only");
});

test("planRounds for 14 teams: qualifier + QF + SF + Final", () => {
  const rounds = planRounds(14);
  assert(rounds.length === 4, `expected 4 rounds, got ${rounds.length}`);
  assert(rounds[0]!.round_key === "preliminary", "opens with qualifier");
  assert(rounds[1]!.round_key === "quarter_final", "then QF");
  assert(rounds[2]!.round_key === "semi_final", "then SF");
  assert(rounds[3]!.round_key === "final", "then Final");
});

test("shuffledFeedSlots is a permutation of all seats", () => {
  const slots = shuffledFeedSlots(4, rng(3));
  assert(slots.length === 8, "8 slots");
  const keys = new Set(slots.map((s) => `${s.tieIndex}:${s.side}`));
  assert(keys.size === 8, "unique seats");
});

test("generateDraw 14 teams: weekends only, byes + feeds", () => {
  const draw = generateDraw({
    competition_key: "dream_league_cup",
    competition_name: "Dream League Cup",
    season_id: "season-1",
    entrants: makeEntrants(14),
    weekends: weekends(4),
    random: rng(42),
  });
  assert(draw.bye_count === 2, "2 byes");
  const byes = draw.ties.filter((t) => t.status === "bye");
  assert(byes.length === 2, "2 bye ties");
  assert(
    byes.every((t) => t.advancement_reason === "bye"),
    "bye reason recorded",
  );
  const prelim = draw.ties.filter(
    (t) => t.round_key === "preliminary" && t.status === "scheduled",
  );
  assert(prelim.length === 6, "6 qualifier fixtures");
  const qf = draw.ties.filter((t) => t.round_key === "quarter_final");
  assert(qf.length === 4, "4 QF shells");
  for (const bye of byes) {
    const dest = qf.find((t) => t.id === bye.feeds_into_tie_id);
    assert(dest, "bye has dest");
    const side = bye.feeds_into_side;
    assert(side, "bye has side");
    const placed = side === "home" ? dest!.home : dest!.away;
    assert(placed?.id === bye.home?.id, "bye team pre-placed in QF");
    assert(
      bye.round_name === "1st Round Qualifier",
      "bye uses first-round name",
    );
  }
  const opening = draw.ties
    .filter((t) => t.round_key === "preliminary")
    .sort((a, b) => a.bracket_slot - b.bracket_slot);
  assert(opening.length === 8, "8 first-round paths (6 ties + 2 byes)");
  assert(
    opening.every((t, i) => t.bracket_slot === i),
    "opening paths numbered sequentially including byes",
  );
});

test("bye next-round seats are random across seeds", () => {
  // Same/different QF pairings should both appear — not forced apart or together.
  let sameTie = 0;
  let differentTie = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const draw = generateDraw({
      competition_key: "dream_league_cup",
      competition_name: "Cup",
      season_id: "s",
      entrants: makeEntrants(14),
      weekends: weekends(4),
      random: rng(seed),
    });
    const byes = draw.ties.filter((t) => t.status === "bye");
    if (byes[0]!.feeds_into_tie_id === byes[1]!.feeds_into_tie_id) {
      sameTie += 1;
    } else {
      differentTie += 1;
    }
  }
  assert(sameTie > 0, "sometimes bye vs bye");
  assert(differentTie > 0, "sometimes bye vs qualifier path");
});

test("resolveTie: weekend score wins", () => {
  const r = resolveTie(
    {
      home: { goals_for: 3, goals_against: 1 },
      away: { goals_for: 2, goals_against: 1 },
    },
    { is_replay: false },
  );
  assert(r.outcome === "winner", "winner");
  if (r.outcome === "winner") {
    assert(r.winner_side === "home", "home");
    assert(r.advancement_reason === "weekend_score", "reason");
  }
});

test("resolveTie: level net → goals scored", () => {
  const r = resolveTie(
    {
      home: { goals_for: 4, goals_against: 2 },
      away: { goals_for: 3, goals_against: 1 },
    },
    { is_replay: false },
  );
  // both net +2; home GF 4 > away 3
  assert(r.outcome === "winner", "winner");
  if (r.outcome === "winner") {
    assert(r.winner_side === "home", "home on GF");
    assert(r.advancement_reason === "goals_scored", "goals_scored");
  }
});

test("resolveTie: first fixture fully level → replay_needed", () => {
  const r = resolveTie(
    {
      home: { goals_for: 2, goals_against: 1 },
      away: { goals_for: 2, goals_against: 1 },
    },
    { is_replay: false },
  );
  assert(r.outcome === "replay_needed", "needs replay");
});

test("resolveTie: level replay → automatic random_draw", () => {
  const r = resolveTie(
    {
      home: { goals_for: 1, goals_against: 1 },
      away: { goals_for: 1, goals_against: 1 },
    },
    { is_replay: true, random: () => 0.9 },
  );
  assert(r.outcome === "winner", "auto winner");
  if (r.outcome === "winner") {
    assert(r.winner_side === "away", "away from rng");
    assert(r.advancement_reason === "random_draw", "random_draw reason");
  }
  assert(
    formatAdvancementReason("random_draw")?.includes("random draw"),
    "label",
  );
});

test("createReplayTie + applyResolution + advanceWinner", () => {
  const draw = generateDraw({
    competition_key: "dream_league_cup",
    competition_name: "Cup",
    season_id: "s",
    entrants: makeEntrants(2),
    weekends: weekends(1),
    random: rng(1),
  });
  const final = draw.ties.find((t) => t.round_key === "final")!;
  assert(final.home && final.away, "final filled");

  const level = applyResolution(
    final,
    {
      home: { goals_for: 1, goals_against: 0 },
      away: { goals_for: 1, goals_against: 0 },
    },
    resolveTie(
      {
        home: { goals_for: 1, goals_against: 0 },
        away: { goals_for: 1, goals_against: 0 },
      },
      { is_replay: false },
    ),
  );
  assert(level.status === "replay_needed", "replay needed");

  const replay = createReplayTie(level, { weekend_index: 0, random: rng(2) });
  assert(replay.is_replay && replay.replay_of_tie_id === level.id, "linked");

  const resolved = applyResolution(
    replay,
    {
      home: { goals_for: 0, goals_against: 0 },
      away: { goals_for: 0, goals_against: 0 },
    },
    resolveTie(
      {
        home: { goals_for: 0, goals_against: 0 },
        away: { goals_for: 0, goals_against: 0 },
      },
      { is_replay: true, random: () => 0.1 },
    ),
  );
  assert(resolved.status === "complete", "complete");
  assert(resolved.advancement_reason === "random_draw", "random draw");
  const winner = competitionWinnerFromFinal(resolved, "dream_league_cup");
  assert(winner?.honour_title === "Cup Winners", "honour title");
});

test("scoreTeamWeekend filters by window", () => {
  const score = scoreTeamWeekend(
    "t1",
    { starts_on: "2027-02-01", ends_on: "2027-02-02" },
    [
      {
        team_id: "t1",
        event_type: "outfield_goal",
        occurred_on: "2027-02-01",
      },
      {
        team_id: "t1",
        event_type: "gk_conceded",
        occurred_on: "2027-02-02",
      },
      {
        team_id: "t1",
        event_type: "outfield_goal",
        occurred_on: "2027-02-03",
      },
      {
        team_id: "t2",
        event_type: "outfield_goal",
        occurred_on: "2027-02-01",
      },
    ],
  );
  assert(score.goals_for === 1 && score.goals_against === 1, "window score");
});

test("advanceWinner places into next shell", () => {
  const draw = generateDraw({
    competition_key: "dream_league_cup",
    competition_name: "Cup",
    season_id: "s",
    entrants: makeEntrants(4),
    weekends: weekends(2),
    random: rng(7),
  });
  const sf = draw.ties.filter((t) => t.round_key === "semi_final");
  const final = draw.ties.find((t) => t.round_key === "final")!;
  const first = sf[0]!;
  const scored = applyResolution(
    first,
    {
      home: { goals_for: 2, goals_against: 0 },
      away: { goals_for: 0, goals_against: 0 },
    },
    resolveTie(
      {
        home: { goals_for: 2, goals_against: 0 },
        away: { goals_for: 0, goals_against: 0 },
      },
      { is_replay: false },
    ),
  );
  const updatedFinal = advanceWinner(scored, final);
  assert(
    scored.feeds_into_side === "home"
      ? updatedFinal.home?.id === scored.home?.id
      : updatedFinal.away?.id === scored.home?.id,
    "winner advanced",
  );
});

console.log(`\n${passed} tests passed`);
