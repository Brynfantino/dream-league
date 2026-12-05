import assert from "node:assert/strict";

import {
  DEFAULT_LEAGUE_SLUG,
  leaguePath,
  leagueSlugFromPathname,
  pathInsideLeague,
} from "./paths";

assert.equal(DEFAULT_LEAGUE_SLUG, "dream-league");
assert.equal(leaguePath("dream-league"), "/l/dream-league/dashboard");
assert.equal(
  leaguePath("dream-league", "/team-page"),
  "/l/dream-league/team-page",
);
assert.equal(
  leaguePath("north-league", "/league-table"),
  "/l/north-league/league-table",
);
assert.equal(leagueSlugFromPathname("/l/dream-league/dashboard"), "dream-league");
assert.equal(leagueSlugFromPathname("/dashboard"), null);
assert.equal(pathInsideLeague("/l/dream-league/team-page"), "/team-page");
assert.equal(pathInsideLeague("/l/dream-league"), "/");

console.log("paths tests passed");
