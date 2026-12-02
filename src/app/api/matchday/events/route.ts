import { buildLiveMatchdayView } from "@/lib/matchday/live-standings";
import { loadMatchdayBaselineStandings } from "@/lib/matchday/load-baseline-standings";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";
import { listMatchdayEvents, matchdayEventCounts } from "@/lib/matchday/store";

export async function GET() {
  const ownership = loadMatchdayOwnership();
  const [events, counts, baseline] = await Promise.all([
    listMatchdayEvents(100),
    matchdayEventCounts(),
    loadMatchdayBaselineStandings(),
  ]);

  const { liveStandings, enrichedEvents, franchiseDays, topMovers } =
    buildLiveMatchdayView(baseline.rows, events);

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
    baselineSource: baseline.source,
    events: enrichedEvents,
    standings: liveStandings,
    franchiseDays,
    topMovers,
  });
}
