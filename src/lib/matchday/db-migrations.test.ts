import assert from "node:assert/strict";

import { isMatchdayLocalMigration } from "./db";

assert.equal(isMatchdayLocalMigration("001_matchday_live_events.sql"), true);
assert.equal(isMatchdayLocalMigration("006_matchday_goal_disallowed.sql"), true);
assert.equal(
  isMatchdayLocalMigration("20261205130000_multi_league_foundation.sql"),
  false,
);
assert.equal(isMatchdayLocalMigration("README.md"), false);

console.log("db-migrations tests passed");
