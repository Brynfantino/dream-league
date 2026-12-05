import { GlobalSearch } from "@/components/search/global-search";
import { loadSearchIndex } from "@/lib/league/load-search-index";
import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";

type GlobalSearchLoaderProps = {
  leagueSlug?: string;
};

/** Server island: loads the compact search index for TopNav type-ahead. */
export async function GlobalSearchLoader({
  leagueSlug = DEFAULT_LEAGUE_SLUG,
}: GlobalSearchLoaderProps = {}) {
  const result = await loadSearchIndex(leagueSlug);
  if (result.status !== "ok") {
    return <GlobalSearch entries={[]} />;
  }
  return <GlobalSearch entries={result.index.entries} />;
}
