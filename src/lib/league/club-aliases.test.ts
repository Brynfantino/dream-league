import assert from "node:assert/strict";

import { canonicalizeClubName } from "./club-aliases";
import { clubKey } from "@/lib/matchday/club-key";

assert.equal(canonicalizeClubName("Tottenham Hotspur"), "TOTTENHAM");
assert.equal(canonicalizeClubName("Spurs"), "TOTTENHAM");
assert.equal(canonicalizeClubName("Tottenham"), "TOTTENHAM");
assert.equal(clubKey("Tottenham Hotspur"), "TOTTENHAM");
assert.equal(clubKey("Hull City"), "HULL");

console.log("club-aliases tests passed");
