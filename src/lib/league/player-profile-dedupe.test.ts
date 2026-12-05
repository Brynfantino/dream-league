import assert from "node:assert/strict";
import { test } from "node:test";

import {
  careerGoalsFromOwnership,
  dedupePlayerOwnershipHistory,
} from "@/lib/league/player-profile-dedupe";

test("dedupePlayerOwnershipHistory collapses spelling-merge duplicate stints", () => {
  const rows = [
    {
      season_id: "s1",
      team_id: "t1",
      club: "LIVERPOOL",
      position: "FWD",
      acquired_at: "2018-08-01T00:00:00.000Z",
      released_at: null,
      goals_while_owned: 16,
      player_id: "a",
    },
    {
      season_id: "s1",
      team_id: "t1",
      club: "LIVERPOOL",
      position: "FWD",
      acquired_at: "2018-08-01T00:00:00.000Z",
      released_at: null,
      goals_while_owned: 16,
      player_id: "b",
    },
  ];
  const deduped = dedupePlayerOwnershipHistory(rows);
  assert.equal(deduped.length, 1);
  assert.equal(careerGoalsFromOwnership(deduped), 16);
});

test("dedupePlayerOwnershipHistory keeps distinct clubs or windows", () => {
  const rows = [
    {
      season_id: "s1",
      team_id: "t1",
      club: "LIVERPOOL",
      position: "FWD",
      acquired_at: "2018-08-01T00:00:00.000Z",
      released_at: "2019-01-01T00:00:00.000Z",
      goals_while_owned: 10,
    },
    {
      season_id: "s1",
      team_id: "t1",
      club: "LIVERPOOL",
      position: "FWD",
      acquired_at: "2019-01-02T00:00:00.000Z",
      released_at: null,
      goals_while_owned: 6,
    },
  ];
  const deduped = dedupePlayerOwnershipHistory(rows);
  assert.equal(deduped.length, 2);
  assert.equal(careerGoalsFromOwnership(deduped), 16);
});
