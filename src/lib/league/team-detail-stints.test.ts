/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/team-detail-stints.test.ts
 */
import assert from "node:assert/strict";

import {
  formatMembershipDate,
  ownershipStintBounds,
} from "./team-detail";

assert.deepEqual(ownershipStintBounds([]), {
  joined_on: null,
  left_on: null,
});

assert.deepEqual(
  ownershipStintBounds([
    { acquired_at: "2026-10-22", released_at: "2026-12-17" },
  ]),
  { joined_on: "2026-10-22", left_on: "2026-12-17" },
);

assert.deepEqual(
  ownershipStintBounds([
    { acquired_at: "2026-11-01T12:00:00Z", released_at: "2026-11-15" },
    { acquired_at: "2026-08-01", released_at: "2026-09-01" },
  ]),
  { joined_on: "2026-08-01", left_on: "2026-11-15" },
);

assert.equal(formatMembershipDate("2026-12-17"), "17 Dec 2026");
assert.equal(formatMembershipDate(null), "—");

console.log("team-detail-stints.test.ts: ok");
