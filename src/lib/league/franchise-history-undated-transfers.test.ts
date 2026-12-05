/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/franchise-history-undated-transfers.test.ts
 */
import assert from "node:assert/strict";

import {
  hasUndatedTransferArchive,
  listUndatedOutfieldTransferIns,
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

const foundersUndated = listUndatedOutfieldTransferIns("dream-league-founders");
assert.ok(
  foundersUndated.length > 1000,
  "Founders undated outfield transfer-ins should cover 2011–23",
);
assert.ok(
  foundersUndated.every((r) => r.seasonName !== "2024/2025"),
  "Dated 2024/25 must not appear in undated list",
);
assert.ok(
  foundersUndated.some(
    (r) => r.seasonName === "2020/2021" && r.teamName === "GLENS",
  ),
  "2020/21 GLENS undated transfer-ins should be listed",
);

const dreamLeagueUndated = listUndatedOutfieldTransferIns("dream-league");
assert.ok(
  dreamLeagueUndated.length > 0,
  "Dream League 2019/20 undated transfer-ins should be listed",
);
assert.ok(
  dreamLeagueUndated.every((r) => r.seasonName === "2019/2020"),
  "Live Dream League undated archive is only 2019/20",
);
assert.equal(listUndatedOutfieldTransferIns("no-such-league").length, 0);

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
