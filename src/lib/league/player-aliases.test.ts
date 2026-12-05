/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/player-aliases.test.ts
 */
import assert from "node:assert/strict";

import {
  canonicalizePlayerName,
  playerNameVariants,
} from "@/lib/league/player-aliases";

assert.equal(canonicalizePlayerName("Sam Szmodics"), "SAMMIE SZMODICS");
assert.equal(canonicalizePlayerName("SAMMIE SZMODICS"), "SAMMIE SZMODICS");
assert.ok(playerNameVariants("Sam Szmodics").includes("SAM SZMODICS"));
assert.ok(playerNameVariants("Sammie Szmodics").includes("SAMMIE SZMODICS"));

console.log("player-aliases.test.ts: ok");
