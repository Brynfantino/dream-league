import { connection } from "next/server";

import {
  buildCupHistoryPageData,
  cupHistoryArchivesForLeague,
  cupHistorySeasonSlug,
  findCupHistoryArchive,
} from "@/lib/league/cup-history-archive";
import { loadActiveSeasonForLeagueSlug } from "@/lib/league/active-season";
import type { CupCentrePageData } from "@/lib/league/cup-centre-shared";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import {
  linkTeamIdForName,
  mapActiveTeamIdsByFranchise,
} from "@/lib/league/team-links";
import { createClient } from "@/lib/supabase/server";
import type { Season, Team } from "@/types/database";

export type CupHistorySeasonOption = {
  id: string;
  name: string;
  winner: string | null;
  status_label: string;
};

export type CupHistoryResult =
  | {
      status: "ok";
      seasons: CupHistorySeasonOption[];
      selectedId: string;
      winner: string | null;
      winner_link_team_id: string | null;
      data: CupCentrePageData;
    }
  | { status: "empty"; message: string }
  | { status: "error"; message: string };

/**
 * Cup History for completed seasons in this community.
 * Bracket data comes from archived season extracts (always available).
 * Active-season team links are resolved when Supabase is configured.
 */
export async function loadCupHistory(
  seasonParam: string | null,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<CupHistoryResult> {
  await connection();

  const archives = cupHistoryArchivesForLeague(leagueSlug);
  if (archives.length === 0) {
    return {
      status: "empty",
      message: "No cup archives are available for this league yet.",
    };
  }

  const archive = findCupHistoryArchive(seasonParam, leagueSlug);
  if (!archive) {
    return {
      status: "empty",
      message: "No cup archives are available for this league yet.",
    };
  }

  const seasons: CupHistorySeasonOption[] = archives.map((a) => ({
    id: cupHistorySeasonSlug(a.season),
    name: a.season,
    winner: a.winner ?? null,
    status_label: /null_and_void/i.test(a.status)
      ? "Null & void"
      : /incomplete|covid/i.test(a.status)
        ? "Incomplete"
        : "Complete",
  }));

  let activeByFranchise = new Map<string, string>();
  const supabase = await createClient();
  if (supabase) {
    const activeSeason = await loadActiveSeasonForLeagueSlug(
      supabase,
      leagueSlug,
    );
    if (activeSeason) {
      const { data: activeTeams } = await supabase
        .from("teams")
        .select("id, name")
        .eq("season_id", (activeSeason as Pick<Season, "id">).id);
      activeByFranchise = mapActiveTeamIdsByFranchise(
        (activeTeams ?? []) as Pick<Team, "id" | "name">[],
      );
    }
  }

  const linker = (name: string) =>
    linkTeamIdForName(name, activeByFranchise);

  const data = buildCupHistoryPageData(archive, linker);
  const winner = archive.winner?.trim() || null;

  return {
    status: "ok",
    seasons,
    selectedId: cupHistorySeasonSlug(archive.season),
    winner,
    winner_link_team_id: winner ? linker(winner) : null,
    data,
  };
}
