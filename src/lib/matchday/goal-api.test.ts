import assert from "node:assert/strict";

import {
  goalMomentsMatch,
  goalRowFromWebhookData,
  momentKeyFromProviderEventId,
  momentStillValid,
  normalizeMomentScorer,
  pickGoalForWebhook,
  stableGoalMomentId,
  validGoalMomentIds,
  type GoalApiEventRow,
} from "./goal-api";

const goals: GoalApiEventRow[] = [
  {
    id: "old-wirtz",
    type: "GOAL",
    time: "9",
    homeScorer: "F. Wirtz",
    score: "1 - 0",
  },
  {
    id: "haaland-v1",
    type: "GOAL",
    time: "40",
    timeNum: 40,
    homeScorer: "E. Haaland",
    score: "2 - 0",
  },
  {
    id: "haaland-v2-with-assist",
    type: "GOAL",
    time: "40",
    timeNum: 40,
    homeScorer: "E. Haaland",
    homeAssist: "I. Ndiaye",
    score: "2 - 0",
  },
];

const picked = pickGoalForWebhook(goals, {
  previousScore: { home: 1, away: 0 },
  score: { home: 2, away: 0 },
});
assert.equal(picked?.id, "haaland-v2-with-assist");

assert.equal(normalizeMomentScorer("D. Calvert-Lewin"), "d|calvert-lewin");
assert.equal(
  normalizeMomentScorer("Dominic Calvert-Lewin"),
  "d|calvert-lewin",
);

const cunha8 = stableGoalMomentId({
  fixtureId: "812786",
  minute: "8",
  scorerName: "M. Cunha",
  side: "home",
});
const cunha10 = stableGoalMomentId({
  fixtureId: "812786",
  minute: "10",
  scorerName: "Matheus Cunha",
  side: "home",
});
assert.equal(goalMomentsMatch(cunha8, cunha10), true);
assert.equal(
  momentStillValid(cunha8, new Set([cunha10])),
  true,
);
assert.equal(
  momentStillValid(cunha8, new Set()),
  false,
);

const id1 = stableGoalMomentId({
  fixtureId: "812777",
  minute: "40",
  scorerName: "E. Haaland",
  side: "home",
});
const id2 = stableGoalMomentId({
  fixtureId: "812777",
  minute: "40",
  scorerName: "Erling Haaland",
  side: "home",
});
assert.equal(id1, id2);
assert.match(id1, /^goal:812777:home:40:e\|haaland$/);

const moments = validGoalMomentIds("812777", goals);
assert.equal(moments.size, 2);
assert.equal(
  momentKeyFromProviderEventId(`${id1}:conceded:cup:qf1`),
  id1,
);
assert.equal(
  momentKeyFromProviderEventId(
    "goal:812785:home:4:d. calvert-lewin:outfield",
  ),
  stableGoalMomentId({
    fixtureId: "812785",
    minute: "4",
    scorerName: "D. Calvert-Lewin",
    side: "home",
  }),
);

const synthetic = goalRowFromWebhookData({
  previousScore: { home: 0, away: 0 },
  score: { home: 1, away: 0 },
  homeScorer: "D. Calvert-Lewin",
  minute: 4,
});
assert.equal(eventSideSafe(synthetic), "home");
assert.equal(String(synthetic?.homeScorer), "D. Calvert-Lewin");

function eventSideSafe(row: GoalApiEventRow | null): string | null {
  if (!row) return null;
  if (row.homeScorer) return "home";
  if (row.awayScorer) return "away";
  return null;
}

console.log("goal-api.test.ts: ok");
