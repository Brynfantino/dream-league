import type { SupabaseClient } from "@supabase/supabase-js";

import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

export type LeagueIdRow = {
  id: string;
  slug: string;
  name: string;
};

export type ActiveSeasonRow = {
  id: string;
  name: string;
  league_id: string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  is_active?: boolean;
};

/**
 * Resolve a league row by slug. Returns null when the leagues table is missing
 * or the slug is unknown.
 */
export async function resolveLeagueBySlug(
  supabase: SupabaseClient,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<LeagueIdRow | null> {
  const { data, error } = await supabase
    .from("leagues")
    .select("id, slug, name")
    .eq("slug", leagueSlug)
    .maybeSingle();

  if (error || !data) return null;
  return {
    id: String(data.id),
    slug: String(data.slug),
    name: String(data.name),
  };
}

/**
 * Active season for a league slug only — never crosses into another league.
 * If `leagues` is not migrated yet, falls back to the single global active season.
 */
export async function loadActiveSeasonForLeagueSlug(
  supabase: SupabaseClient,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<ActiveSeasonRow | null> {
  const league = await resolveLeagueBySlug(supabase, leagueSlug);

  if (league) {
    const { data } = await supabase
      .from("seasons")
      .select("id, name, league_id, starts_on, ends_on, is_active")
      .eq("league_id", league.id)
      .eq("is_active", true)
      .maybeSingle();
    return (data as ActiveSeasonRow | null) ?? null;
  }

  // Unknown slug: never borrow another community's active season.
  // Pre-migration installs (no leagues row) only apply for Dream League.
  if (leagueSlug !== DEFAULT_LEAGUE_SLUG) {
    return null;
  }

  // Pre-migration fallback: one global active season.
  const { data: fallback } = await supabase
    .from("seasons")
    .select("id, name, league_id, starts_on, ends_on, is_active")
    .eq("is_active", true)
    .maybeSingle();

  return (fallback as ActiveSeasonRow | null) ?? null;
}

/**
 * All seasons belonging to a league (newest first by starts_on, then name).
 */
export async function listSeasonsForLeagueSlug(
  supabase: SupabaseClient,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<ActiveSeasonRow[]> {
  const league = await resolveLeagueBySlug(supabase, leagueSlug);

  if (league) {
    const { data, error } = await supabase
      .from("seasons")
      .select("id, name, league_id, starts_on, ends_on, is_active")
      .eq("league_id", league.id)
      .order("starts_on", { ascending: false })
      .order("name", { ascending: false });
    if (error || !data) return [];
    return data as ActiveSeasonRow[];
  }

  // Unknown slug: do not fall back to every season (that mixes communities
  // into Founders / other all-time tables). Pre-migration installs with no
  // leagues row only apply for the default Dream League slug.
  if (leagueSlug !== DEFAULT_LEAGUE_SLUG) {
    return [];
  }

  const { data, error } = await supabase
    .from("seasons")
    .select("id, name, league_id, starts_on, ends_on, is_active")
    .order("starts_on", { ascending: false })
    .order("name", { ascending: false });
  if (error || !data) return [];
  return data as ActiveSeasonRow[];
}

export async function seasonIdsForLeagueSlug(
  supabase: SupabaseClient,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): Promise<string[]> {
  const seasons = await listSeasonsForLeagueSlug(supabase, leagueSlug);
  return seasons.map((s) => s.id);
}
