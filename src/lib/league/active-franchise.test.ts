import assert from "node:assert/strict";

import {
  parseActiveFranchise,
  serializeActiveFranchise,
} from "./active-franchise";

assert.equal(parseActiveFranchise(null), null);
assert.equal(parseActiveFranchise(""), null);
assert.equal(parseActiveFranchise("{"), null);
assert.equal(parseActiveFranchise('{"leagueSlug":"x"}'), null);

const value = { leagueSlug: "dream-league", teamId: "team-1" };
const raw = serializeActiveFranchise(value);
assert.equal(parseActiveFranchise(raw)?.leagueSlug, "dream-league");
assert.equal(parseActiveFranchise(raw)?.teamId, "team-1");

console.log("active-franchise tests passed");
