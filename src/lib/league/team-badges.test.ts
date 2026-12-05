/**
 * Run: npx tsx --tsconfig tsconfig.json src/lib/league/team-badges.test.ts
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";

import {
  TEAM_BADGE_FRANCHISE_IDS,
  teamBadgeUrlForFranchiseId,
  teamBadgeUrlForTeamName,
} from "@/lib/league/team-badges";

assert.equal(
  teamBadgeUrlForTeamName("DYNAMO DURHAM"),
  "/team-badges/durham-dynamo.jpg",
);
assert.equal(
  teamBadgeUrlForTeamName("DURHAM DYNAMO"),
  "/team-badges/durham-dynamo.jpg",
);
assert.equal(
  teamBadgeUrlForTeamName("GLENS"),
  "/team-badges/founders-glens.jpg",
);
assert.equal(
  teamBadgeUrlForTeamName("#HOLYF**K"),
  "/team-badges/founders-holyfk.jpg",
);
assert.equal(
  teamBadgeUrlForTeamName("EDINBURGH STEALERS"),
  "/team-badges/founders-edinburgh-stealers.jpg",
);
assert.equal(teamBadgeUrlForFranchiseId("founders-aingarth-athletic"), null);

const badgesDir = join(process.cwd(), "public/team-badges");
for (const id of TEAM_BADGE_FRANCHISE_IDS) {
  const url = teamBadgeUrlForFranchiseId(id);
  assert.ok(url, `expected URL for ${id}`);
  const file = join(badgesDir, url!.replace("/team-badges/", ""));
  assert.ok(existsSync(file), `missing badge file for ${id}: ${file}`);
}

console.log("team-badges.test.ts: ok");
