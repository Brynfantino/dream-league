import { readFileSync } from "node:fs";
import { join } from "node:path";

import { canonicalizePlayerName } from "@/lib/league/player-aliases";

import { clubKey } from "./club-key";
import type { OwnedGk, OwnedOutfield } from "./types";

export type MatchdayOwnership = {
  seasonLabel: string;
  outfield: OwnedOutfield[];
  goalkeepers: OwnedGk[];
};

const DEFAULT_SEED = "data";

function seedRoot(folder = DEFAULT_SEED): string {
  return join(process.cwd(), "scripts/import-season", folder);
}

/**
 * Load active Dream League ownership for Matchday mapping.
 * Uses the current-season import seed (`scripts/import-season/data` = 2026/27)
 * so attribution matches this season's franchises.
 */
export function loadMatchdayOwnership(
  seasonFolder = process.env.MATCHDAY_SEED_FOLDER ?? DEFAULT_SEED,
): MatchdayOwnership {
  const root = seedRoot(seasonFolder);
  const seasonJson = JSON.parse(readFileSync(join(root, "season.json"), "utf8")) as {
    name?: string;
    label?: string;
  };
  const squadJson = JSON.parse(
    readFileSync(join(root, "squad_memberships.json"), "utf8"),
  ) as {
    memberships: Array<{
      player_name: string;
      club: string;
      team: string;
      position?: string;
      player_key?: string;
      status: string;
    }>;
  };
  const gkJson = JSON.parse(
    readFileSync(join(root, "goalkeeper_memberships.json"), "utf8"),
  ) as {
    memberships: Array<{
      goalkeeper_club: string;
      team: string;
      status: string;
    }>;
  };

  const outfield: OwnedOutfield[] = [];
  for (const m of squadJson.memberships) {
    if (m.status !== "active") continue;
    const name = canonicalizePlayerName(m.player_name);
    const club = clubKey(m.club);
    outfield.push({
      name,
      club,
      team: m.team,
      position: m.position ?? "?",
      key: m.player_key ?? `${name}::${club}`,
    });
  }

  const goalkeepers: OwnedGk[] = [];
  const seen = new Set<string>();
  for (const m of gkJson.memberships) {
    if (m.status !== "active") continue;
    const club = clubKey(m.goalkeeper_club);
    if (!club || seen.has(club)) continue;
    seen.add(club);
    goalkeepers.push({ club, team: m.team });
  }

  return {
    seasonLabel: seasonJson.label ?? seasonJson.name ?? seasonFolder,
    outfield,
    goalkeepers,
  };
}
