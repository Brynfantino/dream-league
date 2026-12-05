/** Default league until additional communities exist. */
export const DEFAULT_LEAGUE_SLUG = "dream-league";

const LEAGUE_SITE_PREFIX = "/l/";

/**
 * Build a path inside a league site, e.g. leaguePath("dream-league", "/team-page").
 * `path` should start with `/` (app-relative within the league).
 */
export function leaguePath(leagueSlug: string, path = "/dashboard"): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${LEAGUE_SITE_PREFIX}${leagueSlug}${normalized === "/" ? "" : normalized}`;
}

/** Extract league slug from a pathname like `/l/dream-league/dashboard`. */
export function leagueSlugFromPathname(pathname: string): string | null {
  if (!pathname.startsWith(LEAGUE_SITE_PREFIX)) return null;
  const rest = pathname.slice(LEAGUE_SITE_PREFIX.length);
  const slug = rest.split("/")[0]?.trim();
  if (!slug) return null;
  return slug;
}

/** Strip `/l/{slug}` from a pathname to get the in-league path. */
export function pathInsideLeague(pathname: string): string {
  const slug = leagueSlugFromPathname(pathname);
  if (!slug) return pathname;
  const prefix = `${LEAGUE_SITE_PREFIX}${slug}`;
  const rest = pathname.slice(prefix.length);
  return rest.length > 0 ? rest : "/";
}
