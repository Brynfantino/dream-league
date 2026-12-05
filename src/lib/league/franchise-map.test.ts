/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/franchise-map.test.ts
 */
import assert from "node:assert/strict";

import { resolveFranchiseId } from "./franchise-map";

assert.equal(
  resolveFranchiseId("QUEEN'S XI"),
  resolveFranchiseId("KING'S XI"),
);
assert.equal(resolveFranchiseId("DYNAMO DURHAM"), "founders-dynamo-durham");
assert.equal(resolveFranchiseId("DURHAM DYNAMO"), "durham-dynamo");
assert.notEqual(
  resolveFranchiseId("DYNAMO DURHAM"),
  resolveFranchiseId("DURHAM DYNAMO"),
);

console.log("franchise-map.test.ts: ok");
