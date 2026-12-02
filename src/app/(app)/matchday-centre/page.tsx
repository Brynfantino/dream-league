import { connection } from "next/server";
import { Suspense } from "react";

import { MatchdayCentreView } from "@/components/matchday/matchday-centre-view";
import { buildLiveMatchdayView } from "@/lib/matchday/live-standings";
import { loadMatchdayBaselineStandings } from "@/lib/matchday/load-baseline-standings";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";
import { listMatchdayEvents, matchdayEventCounts } from "@/lib/matchday/store";

export default function MatchdayCentrePage() {
  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Matchday Centre
        </h1>
        <p className="text-base text-pitch-800">
          Your players score first. The franchise, table, and cup follow.
        </p>
      </header>

      <Suspense
        fallback={<p className="text-sm text-pitch-700">Loading Matchday…</p>}
      >
        <MatchdayCentreContent />
      </Suspense>
    </div>
  );
}

async function MatchdayCentreContent() {
  await connection();
  const ownership = loadMatchdayOwnership();
  const [events, counts, baseline] = await Promise.all([
    listMatchdayEvents(100),
    matchdayEventCounts(),
    loadMatchdayBaselineStandings(),
  ]);

  const { liveStandings, enrichedEvents, franchiseDays, topMovers } =
    buildLiveMatchdayView(baseline.rows, events);

  const latestKickoff = events.find((e) => e.event_type === "match_started");
  const live = Boolean(
    latestKickoff &&
      Date.now() - new Date(latestKickoff.occurred_at).getTime() <
        1000 * 60 * 60 * 6,
  );

  const allowSimulate = process.env.NODE_ENV === "development";

  return (
    <MatchdayCentreView
      allowSimulate={allowSimulate}
      initial={{
        ok: true,
        seasonLabel: ownership.seasonLabel,
        ownership: {
          outfield: ownership.outfield.length,
          goalkeepers: ownership.goalkeepers.length,
        },
        counts,
        live,
        baselineSource: baseline.source,
        events: enrichedEvents,
        standings: liveStandings,
        franchiseDays,
        topMovers,
      }}
    />
  );
}
