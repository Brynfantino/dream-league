/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/matchday/own-goal.test.ts
 */
import assert from "node:assert/strict";

import { clubKey } from "./club-key";
import {
  eventIsOwnGoal,
  normalizeMomentScorer,
  stableGoalMomentId,
  validGoalMomentIds,
  type GoalApiEventRow,
} from "./goal-api";
import { matchGkConcession, matchOutfieldScorer } from "./map-goal";
import { loadMatchdayOwnership } from "./ownership";
import { momentStillValid } from "./goal-api";

const ownership = loadMatchdayOwnership();

assert.equal(clubKey("Bradford City"), "BRADFORD");
const bradfordGk = matchGkConcession("Bradford City", ownership);
assert.ok(bradfordGk, "Bradford City must map to owned GK club");
assert.equal(bradfordGk.gk.club, "BRADFORD");
assert.equal(bradfordGk.gk.team, "LE HARPRE");

const ogRow: GoalApiEventRow = {
  type: "GOAL",
  timeNum: 53,
  homeScorer: "M. Gillesphey (o.g.)",
  score: "5 - 0",
};
assert.equal(eventIsOwnGoal(ogRow), true);
assert.equal(normalizeMomentScorer(String(ogRow.homeScorer)), "m|gillesphey");

// Own-goal name must not match City outfield ownership via surname noise.
const ogOutfield = matchOutfieldScorer(
  "M. Gillesphey (o.g.)",
  "Manchester City",
  ownership,
);
assert.equal(ogOutfield, null);

const semenyoMoment = stableGoalMomentId({
  fixtureId: "864904",
  minute: "53",
  scorerName: "A. Semenyo",
  side: "home",
});
const ogMoment = stableGoalMomentId({
  fixtureId: "864904",
  minute: "53",
  scorerName: "M. Gillesphey (o.g.)",
  side: "home",
});
assert.notEqual(semenyoMoment, ogMoment);

const valid = validGoalMomentIds("864904", [ogRow]);
assert.equal(valid.has(ogMoment), true);
assert.equal(momentStillValid(semenyoMoment, valid), false);

console.log("own-goal.test.ts: ok");
