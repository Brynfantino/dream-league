import { readFileSync } from "node:fs";
import { join } from "node:path";

import { canonicalizePlayerName } from "@/lib/league/player-aliases";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

import { clubKey } from "./club-key";
import type { OwnedGk, OwnedOutfield } from "./types";

export type MatchdayOwnership = {
  seasonLabel: string;
  leagueSlug: string | null;
  leagueName: string | null;
  outfield: OwnedOutfield[];
  goalkeepers: OwnedGk[];
};

const DEFAULT_SEED = "data";

/** Active-season seed folder per community (Matchday mapping + labels). */
const SEED_FOLDER_BY_LEAGUE: Record<string, string> = {
  "dream-league": "data",
  "dream-league-founders": "data-2026-27-founders",
};

/**
 * Communities that receive Goal API → official ledger fan-out (and Matchday
 * attribution attempts). Prefer Dream League first so shared feed headlines
 * stay DL-flavoured when both own the asset.
 */
export const MATCHDAY_LEDGER_LEAGUE_SLUGS: readonly string[] = [
  DEFAULT_LEAGUE_SLUG,
  "dream-league-founders",
];

export function matchdaySeedFolderForLeague(leagueSlug: string): string {
  return (
    SEED_FOLDER_BY_LEAGUE[leagueSlug] ??
    process.env.MATCHDAY_SEED_FOLDER ??
    DEFAULT_SEED
  );
}

function seedRoot(folder = DEFAULT_SEED): string {
  return join(process.cwd(), "scripts/import-season", folder);
}

/**
 * Load active-season ownership for Matchday mapping for one community.
 * Defaults to Dream League 2026/27 (`scripts/import-season/data`).
 */
export function loadMatchdayOwnership(
  seasonFolder = process.env.MATCHDAY_SEED_FOLDER ?? DEFAULT_SEED,
): MatchdayOwnership {
  const root = seedRoot(seasonFolder);
  const seasonJson = JSON.parse(readFileSync(join(root, "season.json"), "utf8")) as {
    name?: string;
    label?: string;
    league_slug?: string;
    league_name?: string;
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
    leagueSlug: seasonJson.league_slug ?? null,
    leagueName:
      seasonJson.league_name ??
      (seasonFolder === DEFAULT_SEED || seasonFolder === "data"
        ? "Dream League"
        : null),
    outfield,
    goalkeepers,
  };
}

/** Ownership for a `/l/{slug}` community (Founders vs Dream League, etc.). */
export function loadMatchdayOwnershipForLeague(
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): MatchdayOwnership {
  const ownership = loadMatchdayOwnership(
    matchdaySeedFolderForLeague(leagueSlug),
  );
  return {
    ...ownership,
    leagueSlug: ownership.leagueSlug ?? leagueSlug,
    leagueName:
      ownership.leagueName ??
      (leagueSlug === DEFAULT_LEAGUE_SLUG ? "Dream League" : leagueSlug),
  };
}

/** Ownership maps for every community on the Goal API fan-out list. */
export function loadMatchdayOwnershipForLedgerLeagues(): MatchdayOwnership[] {
  return MATCHDAY_LEDGER_LEAGUE_SLUGS.map((slug) =>
    loadMatchdayOwnershipForLeague(slug),
  );
}
