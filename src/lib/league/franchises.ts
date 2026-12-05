import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import { getSessionUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export type FranchiseSeat = {
  seatId: string;
  teamId: string;
  teamName: string;
  managerDisplayName: string;
  seasonId: string;
  seasonName: string;
  leagueId: string;
  leagueSlug: string;
  leagueName: string;
};

/**
 * Active-season franchise seats linked to the signed-in user across all leagues.
 */
export async function listLinkedFranchiseSeats(): Promise<FranchiseSeat[]> {
  const session = await getSessionUser();
  if (!session) return [];

  const supabase = await createClient();
  if (!supabase) return [];

  const { data: seatsRaw, error: seatsError } = await supabase
    .from("team_managers")
    .select("id, display_name, team_id")
    .eq("profile_id", session.id);

  if (seatsError || !seatsRaw?.length) return [];

  const seats = seatsRaw as {
    id: string;
    display_name: string;
    team_id: string;
  }[];
  const teamIds = [...new Set(seats.map((s) => String(s.team_id)))];

  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name, season_id")
    .in("id", teamIds);
  if (teamsError || !teamsRaw?.length) return [];

  const teams = teamsRaw as { id: string; name: string; season_id: string }[];
  const seasonIds = [...new Set(teams.map((t) => String(t.season_id)))];

  const { data: seasonsRaw, error: seasonsError } = await supabase
    .from("seasons")
    .select("id, name, is_active, league_id")
    .in("id", seasonIds)
    .eq("is_active", true);

  if (seasonsError || !seasonsRaw?.length) return [];

  const seasons = seasonsRaw as {
    id: string;
    name: string;
    is_active: boolean;
    league_id: string | null;
  }[];
  const seasonById = new Map(seasons.map((s) => [String(s.id), s]));
  const teamById = new Map(
    teams
      .filter((t) => seasonById.has(String(t.season_id)))
      .map((t) => [String(t.id), t]),
  );

  const leagueIds = [
    ...new Set(
      seasons
        .map((s) => s.league_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];

  const leagueById = new Map<string, { id: string; slug: string; name: string }>();
  if (leagueIds.length > 0) {
    const { data: leaguesRaw } = await supabase
      .from("leagues")
      .select("id, slug, name")
      .in("id", leagueIds);
    for (const row of (leaguesRaw ?? []) as {
      id: string;
      slug: string;
      name: string;
    }[]) {
      leagueById.set(String(row.id), {
        id: String(row.id),
        slug: String(row.slug),
        name: String(row.name),
      });
    }
  }

  const result: FranchiseSeat[] = [];
  for (const seat of seats) {
    const team = teamById.get(String(seat.team_id));
    if (!team) continue;
    const season = seasonById.get(String(team.season_id));
    if (!season) continue;
    const league =
      (season.league_id && leagueById.get(String(season.league_id))) || {
        id: season.league_id ?? "",
        slug: DEFAULT_LEAGUE_SLUG,
        name: "Dream League",
      };

    result.push({
      seatId: String(seat.id),
      teamId: String(team.id),
      teamName: String(team.name),
      managerDisplayName: String(seat.display_name),
      seasonId: String(season.id),
      seasonName: String(season.name),
      leagueId: league.id,
      leagueSlug: league.slug,
      leagueName: league.name,
    });
  }

  return result.sort((a, b) => {
    const leagueCmp = a.leagueName.localeCompare(b.leagueName);
    if (leagueCmp !== 0) return leagueCmp;
    return a.teamName.localeCompare(b.teamName);
  });
}
