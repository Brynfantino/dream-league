import { GlobalSearch } from "@/components/search/global-search";
import { loadSearchIndex } from "@/lib/league/load-search-index";

type GlobalSearchLoaderProps = {
  /** Required so Founders (etc.) never silently search Dream League. */
  leagueSlug: string;
};

/** Server island: loads the compact search index for TopNav type-ahead. */
export async function GlobalSearchLoader({
  leagueSlug,
}: GlobalSearchLoaderProps) {
  const result = await loadSearchIndex(leagueSlug);
  if (result.status !== "ok") {
    return <GlobalSearch entries={[]} />;
  }
  return <GlobalSearch entries={result.index.entries} />;
}
