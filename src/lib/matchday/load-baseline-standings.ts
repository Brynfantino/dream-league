import { readFileSync } from "node:fs";
import { join } from "node:path";

import { loadLeagueTable } from "@/lib/league/load-league-table";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import type { LeagueTableRow } from "@/lib/league/standings";

import { rankLiveRows } from "./live-standings";
import { matchdaySeedFolderForLeague } from "./ownership";

export type MatchdayBaselineStandings = {
  rows: LeagueTableRow[];
  source: "official" | "seed_snapshot";
  seasonLabel: string | null;
};

function seedTeamId(teamName: string): string {
  return `seed:${teamName.trim().toUpperCase()}`;
}

/**
 * Snapshot standings from the active-season import seed.
 * Used locally (and as fallback) when Supabase official standings are unavailable.
 */
export function loadSeedTableSnapshot(
  seasonFolder = process.env.MATCHDAY_SEED_FOLDER ?? "data",
): { rows: LeagueTableRow[]; seasonLabel: string } {
  const root = join(process.cwd(), "scripts/import-season", seasonFolder);
  const snapshot = JSON.parse(
    readFileSync(join(root, "table_snapshot.json"), "utf8"),
  ) as {
    season?: string;
    standings: Array<{
      team: string;
      goals_for: number;
      goals_against: number;
      points?: number;
      position?: number;
    }>;
  };

  const rows = rankLiveRows(
    snapshot.standings.map((row) => ({
      team_id: seedTeamId(row.team),
      team_name: row.team,
      goals_for: row.goals_for,
      goals_against: row.goals_against,
    })),
  );

  return {
    rows,
    seasonLabel: snapshot.season ?? seasonFolder,
  };
}

/**
 * Prefer official active-season standings; fall back to seed snapshot for local UX.
 */
export async function loadMatchdayBaselineStandings(
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<MatchdayBaselineStandings> {
  const official = await loadLeagueTable(leagueSlug);
  if (official.status === "ok") {
    return {
      rows: official.rows,
      source: "official",
      seasonLabel: official.season.name,
    };
  }

  const seed = loadSeedTableSnapshot(matchdaySeedFolderForLeague(leagueSlug));
  return {
    rows: seed.rows,
    source: "seed_snapshot",
    seasonLabel: seed.seasonLabel,
  };
}
