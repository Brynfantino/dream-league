import type { SupabaseClient } from "@supabase/supabase-js";

import type { UserRole } from "@/types/database";

export type SeasonLedgerAccess =
  | { ok: true; leagueId: string }
  | { ok: false; error: string; status: number };

/**
 * Ensure the signed-in user may operate on a community by slug:
 * platform admin, or league_owners for that league.
 */
export async function assertLeagueSlugAccess(
  supabase: SupabaseClient,
  args: { userId: string; role: UserRole; leagueSlug: string },
): Promise<SeasonLedgerAccess> {
  const leagueSlug = args.leagueSlug.trim();
  if (!leagueSlug) {
    return { ok: false, error: "leagueSlug is required.", status: 400 };
  }

  if (args.role === "platform_admin") {
    const { data: league, error } = await supabase
      .from("leagues")
      .select("id")
      .eq("slug", leagueSlug)
      .maybeSingle();
    if (error) return { ok: false, error: error.message, status: 500 };
    if (!league?.id) {
      return { ok: false, error: "League not found.", status: 404 };
    }
    return { ok: true, leagueId: String(league.id) };
  }

  const { data: league, error: leagueError } = await supabase
    .from("leagues")
    .select("id")
    .eq("slug", leagueSlug)
    .maybeSingle();
  if (leagueError) {
    return { ok: false, error: leagueError.message, status: 500 };
  }
  if (!league?.id) {
    return { ok: false, error: "League not found.", status: 404 };
  }

  const leagueId = String(league.id);
  const { data: owner, error: ownerError } = await supabase
    .from("league_owners")
    .select("id")
    .eq("league_id", leagueId)
    .eq("profile_id", args.userId)
    .maybeSingle();

  if (ownerError) {
    return { ok: false, error: ownerError.message, status: 500 };
  }
  if (!owner?.id) {
    return {
      ok: false,
      error: "League owner or platform admin access required for this league.",
      status: 403,
    };
  }

  return { ok: true, leagueId };
}

/**
 * Ensure the signed-in user may write official goal_events for a season:
 * platform admin, or league_owners for that season's league.
 * Also used to gate DELETE after resolving the row's season_id.
 */
export async function assertSeasonLedgerAccess(
  supabase: SupabaseClient,
  args: { userId: string; role: UserRole; seasonId: string },
): Promise<SeasonLedgerAccess> {
  const seasonId = args.seasonId.trim();
  if (!seasonId) {
    return { ok: false, error: "seasonId is required.", status: 400 };
  }

  const { data: season, error: seasonError } = await supabase
    .from("seasons")
    .select("id, league_id")
    .eq("id", seasonId)
    .maybeSingle();

  if (seasonError) {
    return { ok: false, error: seasonError.message, status: 500 };
  }
  if (!season?.league_id) {
    return { ok: false, error: "Season not found.", status: 404 };
  }

  const leagueId = String(season.league_id);

  if (args.role === "platform_admin") {
    return { ok: true, leagueId };
  }

  const { data: owner, error: ownerError } = await supabase
    .from("league_owners")
    .select("id")
    .eq("league_id", leagueId)
    .eq("profile_id", args.userId)
    .maybeSingle();

  if (ownerError) {
    return { ok: false, error: ownerError.message, status: 500 };
  }
  if (!owner?.id) {
    return {
      ok: false,
      error: "League owner or platform admin access required for this season.",
      status: 403,
    };
  }

  return { ok: true, leagueId };
}

/** Confirm team belongs to the given season (blocks cross-season spoofing). */
export async function assertTeamInSeason(
  supabase: SupabaseClient,
  args: { seasonId: string; teamId: string },
): Promise<{ ok: true } | { ok: false; error: string; status: number }> {
  const teamId = args.teamId.trim();
  const seasonId = args.seasonId.trim();
  if (!teamId || !seasonId) {
    return {
      ok: false,
      error: "seasonId and teamId are required.",
      status: 400,
    };
  }

  const { data: team, error } = await supabase
    .from("teams")
    .select("id, season_id")
    .eq("id", teamId)
    .maybeSingle();

  if (error) {
    return { ok: false, error: error.message, status: 500 };
  }
  if (!team?.id) {
    return { ok: false, error: "Team not found.", status: 404 };
  }
  if (String(team.season_id) !== seasonId) {
    return {
      ok: false,
      error: "Team does not belong to that season.",
      status: 400,
    };
  }

  return { ok: true };
}

/**
 * Ensure the signed-in user may manage manager seats for a franchise team:
 * platform admin, or league_owners for that team's season league.
 */
export async function assertTeamLeagueAccess(
  supabase: SupabaseClient,
  args: { userId: string; role: UserRole; teamId: string },
): Promise<SeasonLedgerAccess> {
  const teamId = args.teamId.trim();
  if (!teamId) {
    return { ok: false, error: "teamId is required.", status: 400 };
  }

  const { data: team, error: teamError } = await supabase
    .from("teams")
    .select("id, season_id")
    .eq("id", teamId)
    .maybeSingle();

  if (teamError) {
    return { ok: false, error: teamError.message, status: 500 };
  }
  if (!team?.season_id) {
    return { ok: false, error: "Team not found.", status: 404 };
  }

  return assertSeasonLedgerAccess(supabase, {
    userId: args.userId,
    role: args.role,
    seasonId: String(team.season_id),
  });
}
