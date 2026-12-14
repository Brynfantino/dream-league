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
  momentKeyFromProviderEventId(`${bergeMoment}:disallowed`),
  bergeMoment,
);
assert.equal(
  momentKeyFromProviderEventId(`${bergeMoment}:disallowed:gk_conceded`),
  bergeMoment,
);
assert.equal(
  momentKeyFromProviderEventId(`${bergeMoment}:disallowed:outfield_goal`),
  bergeMoment,
);
assert.equal(
  momentKeyFromProviderEventId(
    "goal:812779:away:43:s. berge:conceded",
  ),
  bergeMoment,
);

const valid = validGoalMomentIds("812779", apiEvents);
assert.equal(valid.has(munizMoment), true);
assert.equal(valid.has(bergeMoment), false);

const emptyApi = selectOverturnedMatchdayEvents({
  fixtureId: "812779",
  apiEvents: [],
  existing: [
    event({
      id: "keep-me",
      event_type: "gk_conceded",
      provider_event_id: `${munizMoment}:conceded`,
    }),
  ],
});
assert.equal(emptyApi.scoring.length, 0);
assert.equal(emptyApi.cups.length, 0);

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

const firstPass = selectOverturnedMatchdayEvents({
  fixtureId: "812779",
  apiEvents,
  existing: [munizConcede, bergeConcede, bergeCup],
});

assert.deepEqual(
  firstPass.scoring.map((row) => row.id),
  ["berge-concede"],
);
assert.deepEqual(
  firstPass.cups.map((row) => row.id),
  ["berge-cup"],
);

const alreadyDisallowed = event({
  id: "berge-disallowed",
  event_type: "goal_disallowed",
  provider_event_id: `${bergeMoment}:disallowed`,
  headline: "GOAL DISALLOWED",
  raw_json: JSON.stringify({
    disallowed: {
      overturnedEventId: "berge-concede",
      overturnedEventType: "gk_conceded",
      momentId: bergeMoment,
    },
  }),
});

const secondPass = selectOverturnedMatchdayEvents({
  fixtureId: "812779",
  apiEvents,
  existing: [munizConcede, bergeConcede, alreadyDisallowed],
});
assert.equal(secondPass.scoring.length, 0);
assert.equal(secondPass.cups.length, 0);

// Minute drift (43' stored, API now lists 45') must not false-overturn.
const bergeDriftedApi: GoalApiEventRow[] = [
  {
    id: "muniz",
    type: "GOAL",
    timeNum: 21,
    awayScorer: "Rodrigo Muniz",
    score: "0 - 1",
  },
  {
    id: "berge-revised-minute",
    type: "GOAL",
    timeNum: 45,
    awayScorer: "S. Berge",
    score: "0 - 2",
  },
];
const minuteDrift = selectOverturnedMatchdayEvents({
  fixtureId: "812779",
  apiEvents: bergeDriftedApi,
  existing: [munizConcede, bergeConcede],
});
assert.equal(minuteDrift.scoring.length, 0);
assert.equal(minuteDrift.cups.length, 0);

// Same overturned moment: outfield + conceded both selected.
const palmerMoment = stableGoalMomentId({
  fixtureId: "palmer-demo",
  minute: "82",
  scorerName: "Cole Palmer",
  side: "away",
});
const paired = selectOverturnedMatchdayEvents({
  fixtureId: "palmer-demo",
  apiEvents: [
    {
      id: "other",
      type: "GOAL",
      timeNum: 10,
      homeScorer: "Someone Else",
      score: "1 - 0",
    },
  ],
  existing: [
    event({
      id: "palmer-outfield",
      event_type: "outfield_goal",
      provider_event_id: `${palmerMoment}:outfield`,
      player_name: "Cole Palmer",
      player_club: "Chelsea",
      goalkeeper_club: null,
      dream_league_team: "DEMO SCORER",
      source_fixture_id: "palmer-demo",
    }),
    event({
      id: "city-concede",
      event_type: "gk_conceded",
      provider_event_id: `${palmerMoment}:conceded`,
      goalkeeper_club: "Manchester City",
      dream_league_team: "DEMO GK",
      source_fixture_id: "palmer-demo",
    }),
  ],
});
assert.deepEqual(
  paired.scoring.map((row) => row.id).sort(),
  ["city-concede", "palmer-outfield"],
);

console.log("reconcile-fixture.test.ts: ok");
