import { DEFAULT_LEAGUE_SLUG, leaguePath } from "@/lib/league/paths";

/** Player Profile deep link (entry via any `players.id` for that footballer). */
export function playerPageHref(
  playerId: string,
  leagueSlug: string = DEFAULT_LEAGUE_SLUG,
): string {
  return leaguePath(
    leagueSlug,
    `/player-page?player=${encodeURIComponent(playerId)}`,
  );
}
