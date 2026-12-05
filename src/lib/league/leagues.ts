import { createClient } from "@/lib/supabase/server";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

export type LeagueRecord = {
  id: string;
  slug: string;
  name: string;
};

export async function getLeagueBySlug(
  slug: string,
): Promise<LeagueRecord | null> {
  const supabase = await createClient();
  if (!supabase) {
    if (slug === DEFAULT_LEAGUE_SLUG) {
      return { id: "", slug: DEFAULT_LEAGUE_SLUG, name: "Dream League" };
    }
    return null;
  }

  const { data, error } = await supabase
    .from("leagues")
    .select("id, slug, name")
    .eq("slug", slug)
    .maybeSingle();

  if (error) {
    // Table may not exist until migration is applied.
    if (slug === DEFAULT_LEAGUE_SLUG) {
      return { id: "", slug: DEFAULT_LEAGUE_SLUG, name: "Dream League" };
    }
    return null;
  }

  if (!data) return null;
  return {
    id: String(data.id),
    slug: String(data.slug),
    name: String(data.name),
  };
}

export async function getActiveSeasonForLeague(leagueId: string): Promise<{
  id: string;
  name: string;
} | null> {
  const supabase = await createClient();
  if (!supabase || !leagueId) return null;

  const { data } = await supabase
    .from("seasons")
    .select("id, name")
    .eq("league_id", leagueId)
    .eq("is_active", true)
    .maybeSingle();

  if (!data) return null;
  return { id: String(data.id), name: String(data.name) };
}
