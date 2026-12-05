import { DEFAULT_LEAGUE_SLUG } from "@/lib/league/paths";
import { loadGameweekTracker } from "@/lib/matchday/load-gameweek-tracker";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const gameweekId = url.searchParams.get("gw");
  const leagueSlug =
    url.searchParams.get("league")?.trim() || DEFAULT_LEAGUE_SLUG;
  const payload = await loadGameweekTracker(gameweekId, leagueSlug);
  return Response.json(payload);
}
