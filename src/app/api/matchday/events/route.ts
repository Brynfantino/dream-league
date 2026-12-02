import { listMatchdayEvents, matchdayEventCounts } from "@/lib/matchday/store";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";

export async function GET() {
  const ownership = loadMatchdayOwnership();
  const [events, counts] = await Promise.all([
    listMatchdayEvents(100),
    matchdayEventCounts(),
  ]);

  const latestKickoff = events.find((e) => e.event_type === "match_started");
  const isLiveHint = Boolean(
    latestKickoff &&
      Date.now() - new Date(latestKickoff.occurred_at).getTime() <
        1000 * 60 * 60 * 6,
  );

  return Response.json({
    ok: true,
    seasonLabel: ownership.seasonLabel,
    ownership: {
      outfield: ownership.outfield.length,
      goalkeepers: ownership.goalkeepers.length,
    },
    counts,
    live: isLiveHint,
    events,
  });
}
