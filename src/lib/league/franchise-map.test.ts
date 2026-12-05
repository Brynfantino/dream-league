/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/franchise-map.test.ts
 */
import assert from "node:assert/strict";

import { resolveFranchiseId } from "./franchise-map";

assert.equal(
  resolveFranchiseId("QUEEN'S XI"),
  resolveFranchiseId("KING'S XI"),
);
assert.equal(
  resolveFranchiseId("CHOULLY SHUFFLERS"),
  resolveFranchiseId("PHOENIX FLYERS"),
);
assert.equal(
  resolveFranchiseId("ROBSON ROVERS"),
  resolveFranchiseId("MUNTERS UNITED"),
);
assert.equal(
  resolveFranchiseId("#SHAGCITY"),
  resolveFranchiseId("#HOLYF**K"),
);
assert.equal(
  resolveFranchiseId("SHAG CITY"),
  resolveFranchiseId("#HOLYF**K"),
);
assert.equal(
  resolveFranchiseId("PERFIDIOUS STIRLING ALBION"),
  resolveFranchiseId("EDINBURGH STEALERS"),
);
assert.equal(
  resolveFranchiseId("BETTER TOGETHER"),
  resolveFranchiseId("EDINBURGH STEALERS"),
);
assert.equal(
  resolveFranchiseId("LISBON LIONS CELTIC"),
  resolveFranchiseId("EDINBURGH STEALERS"),
);
assert.equal(
  resolveFranchiseId("ARKANSAS WHITES"),
  resolveFranchiseId("WOODHALL SPA WHITES"),
);

assert.equal(resolveFranchiseId("DYNAMO DURHAM"), "founders-dynamo-durham");
assert.equal(
  resolveFranchiseId("EXCELLENT QUESTION"),
  resolveFranchiseId("DYNAMO DURHAM"),
);
assert.equal(
  resolveFranchiseId("AINGARTH ATHLETIC"),
  "founders-aingarth-athletic",
);
assert.equal(resolveFranchiseId("DURHAM DYNAMO"), "durham-dynamo");
assert.notEqual(
  resolveFranchiseId("DYNAMO DURHAM"),
  resolveFranchiseId("DURHAM DYNAMO"),
);

console.log("franchise-map.test.ts: ok");
