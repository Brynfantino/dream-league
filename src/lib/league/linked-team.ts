import { getSessionUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

/**
 * Active-season team id linked to the signed-in user via team_managers.
 * When several seats are linked, pick the first by team name.
 */
export async function getLinkedActiveTeamId(): Promise<string | null> {
  const session = await getSessionUser();
  if (!session) return null;

  const supabase = await createClient();
  if (!supabase) return null;

  const { data: seasonRaw } = await supabase
    .from("seasons")
    .select("id")
    .eq("is_active", true)
    .maybeSingle();
  const season = seasonRaw as { id: string } | null;
  if (!season) return null;

  const { data: teamsRaw, error: teamsError } = await supabase
    .from("teams")
    .select("id, name")
    .eq("season_id", season.id);
  if (teamsError || !teamsRaw?.length) return null;

  const teams = teamsRaw as { id: string; name: string }[];
  const teamIds = teams.map((team) => team.id);
  const nameById = new Map(teams.map((team) => [team.id, team.name]));

  const { data: seatsRaw, error: seatsError } = await supabase
    .from("team_managers")
    .select("team_id")
    .eq("profile_id", session.id)
    .in("team_id", teamIds);
  if (seatsError || !seatsRaw?.length) return null;

  const linked = (seatsRaw as { team_id: string }[])
    .map((row) => ({
      teamId: String(row.team_id),
      teamName: nameById.get(String(row.team_id)) ?? "",
    }))
    .sort((a, b) => a.teamName.localeCompare(b.teamName));

  return linked[0]?.teamId ?? null;
}
