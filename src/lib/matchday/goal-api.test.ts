import assert from "node:assert/strict";

import {
  momentKeyFromProviderEventId,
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

const id1 = stableGoalMomentId({
  fixtureId: "812777",
  minute: "40",
  scorerName: "E. Haaland",
  side: "home",
});
const id2 = stableGoalMomentId({
  fixtureId: "812777",
  minute: "40",
  scorerName: "E. Haaland",
  side: "home",
});
assert.equal(id1, id2);
assert.match(id1, /^goal:812777:home:40:e\. haaland$/);

const moments = validGoalMomentIds("812777", goals);
assert.equal(moments.size, 2);
assert.equal(
  momentKeyFromProviderEventId(`${id1}:conceded:cup:qf1`),
  id1,
);

console.log("goal-api.test.ts: ok");
