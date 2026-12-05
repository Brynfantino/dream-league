import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

export type ActiveSeasonRow = {
  id: string;
  name: string;
  league_id: string | null;
};

/**
 * Resolve the active season for a league slug.
 * Falls back to the single global active season when leagues are not migrated yet.
 */
export async function loadActiveSeasonForLeagueSlug(
  supabase: SupabaseClient,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<ActiveSeasonRow | null> {
  const { data: leagueRaw } = await supabase
    .from("leagues")
    .select("id")
    .eq("slug", leagueSlug)
    .maybeSingle();

  const league = leagueRaw as { id: string } | null;

  if (league?.id) {
    const { data } = await supabase
      .from("seasons")
      .select("id, name, league_id")
      .eq("league_id", league.id)
      .eq("is_active", true)
      .maybeSingle();
    if (data) {
      return data as ActiveSeasonRow;
    }
  }

  const { data: fallback } = await supabase
    .from("seasons")
    .select("id, name, league_id")
    .eq("is_active", true)
    .maybeSingle();

  return (fallback as ActiveSeasonRow | null) ?? null;
}
