/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/reconcile-fixture.test.ts
 */
import assert from "node:assert/strict";

import {
  momentKeyFromProviderEventId,
  stableGoalMomentId,
  validGoalMomentIds,
  type GoalApiEventRow,
} from "./goal-api";
import { selectOverturnedMatchdayEvents } from "./reconcile-fixture";
import type { MatchdayLiveEvent } from "./types";

function event(
  partial: Partial<MatchdayLiveEvent> &
    Pick<MatchdayLiveEvent, "id" | "event_type" | "provider_event_id">,
): MatchdayLiveEvent {
  return {
    occurred_at: "2026-12-03T20:43:49.217Z",
    occurred_on: "2026-12-03",
    minute: "43",
    headline: "test",
    detail: null,
    player_name: null,
    player_club: null,
    goalkeeper_club: "TOTTENHAM",
    dream_league_team: "SPORTING HOOF",
    fixture_label: "Tottenham vs Fulham",
    league_name: null,
    match_quality: "club",
    source_fixture_id: "812779",
    raw_json: null,
    created_at: "2026-12-03T20:43:49.000Z",
    ...partial,
  };
}

const apiEvents: GoalApiEventRow[] = [
  {
    id: "muniz",
    type: "GOAL",
    timeNum: 21,
    awayScorer: "Rodrigo Muniz",
    score: "0 - 1",
  },
  {
    id: "bergvall",
    type: "GOAL",
    timeNum: 60,
    homeScorer: "L. Bergvall",
    score: "1 - 1",
  },
];

const bergeMoment = stableGoalMomentId({
  fixtureId: "812779",
  minute: "43",
  scorerName: "S. Berge",
  side: "away",
});
const munizMoment = stableGoalMomentId({
  fixtureId: "812779",
  minute: "21",
  scorerName: "Rodrigo Muniz",
  side: "away",
});

assert.equal(
  momentKeyFromProviderEventId(`${bergeMoment}:conceded`),
  bergeMoment,
);
assert.equal(
  momentKeyFromProviderEventId(`${bergeMoment}:conceded:cup:qf1`),
  bergeMoment,
);

const valid = validGoalMomentIds("812779", apiEvents);
assert.equal(valid.has(munizMoment), true);
assert.equal(valid.has(bergeMoment), false);

const bergeConcede = event({
  id: "berge-concede",
  event_type: "gk_conceded",
  provider_event_id: `${bergeMoment}:conceded`,
  detail: "Goal by S. Berge (Fulham) · Tottenham vs Fulham · 43'",
});
const munizConcede = event({
  id: "muniz-concede",
  event_type: "gk_conceded",
  provider_event_id: `${munizMoment}:conceded`,
  minute: "21",
  detail: "Goal by Rodrigo Muniz (Fulham) · Tottenham vs Fulham · 21'",
});
const bergeCup = event({
  id: "berge-cup",
  event_type: "cup_update",
  provider_event_id: `${bergeMoment}:conceded:cup:demo-qf`,
  headline: "CUP UPDATE",
  raw_json: JSON.stringify({
    cup: { triggerEventId: "berge-concede", narrative: "demo" },
  }),
});

const overturned = selectOverturnedMatchdayEvents({
  fixtureId: "812779",
  apiEvents,
  existing: [munizConcede, bergeConcede, bergeCup],
});

assert.deepEqual(
  overturned.map((row) => row.id).sort(),
  ["berge-concede", "berge-cup"],
);

console.log("reconcile-fixture.test.ts: ok");
