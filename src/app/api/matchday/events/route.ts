import { loadGameweekTracker } from "@/lib/matchday/load-gameweek-tracker";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const gameweekId = url.searchParams.get("gw");
  const payload = await loadGameweekTracker(gameweekId);
  return Response.json(payload);
}
