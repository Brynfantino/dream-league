/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/franchise-history-undated-transfers.test.ts
 */
import assert from "node:assert/strict";

import {
  hasUndatedTransferArchive,
  resolveUndatedTransfers,
} from "@/lib/league/franchise-history-undated-transfers";

assert.equal(
  hasUndatedTransferArchive("dream-league-founders", "2020/2021"),
  true,
);
assert.equal(
  hasUndatedTransferArchive("dream-league-founders", "2023/2024"),
  true,
);
assert.equal(
  hasUndatedTransferArchive("dream-league-founders", "2024/2025"),
  false,
);

const sample = resolveUndatedTransfers({
  leagueSlug: "dream-league-founders",
  seasonName: "2020/2021",
  teamId: "team-test",
  teamName: "GLENS",
  outfieldSeeds: [],
  gkSeeds: [],
});
assert.ok(sample);
assert.ok(
  sample!.outfield.length + sample!.goalkeeper.length > 0,
  "2020/21 GLENS should have undated Stats adjacency pairs",
);
assert.ok(sample!.outfield.every((t) => t.transferred_on == null));

console.log("franchise-history-undated-transfers.test.ts: ok");
