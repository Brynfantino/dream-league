import { connection } from "next/server";
import { Suspense } from "react";

import { MatchdayCentreView } from "@/components/matchday/matchday-centre-view";
import { loadMatchdayOwnership } from "@/lib/matchday/ownership";
import { listMatchdayEvents, matchdayEventCounts } from "@/lib/matchday/store";

export default function MatchdayCentrePage() {
  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Matchday Centre
        </h1>
        <p className="text-base text-pitch-800">
          Central hub for live Dream League goals scored and conceded on game
          day.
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
  const [events, counts] = await Promise.all([
    listMatchdayEvents(100),
    matchdayEventCounts(),
  ]);
  const latestKickoff = events.find((e) => e.event_type === "match_started");
  const live = Boolean(
    latestKickoff &&
      Date.now() - new Date(latestKickoff.occurred_at).getTime() <
        1000 * 60 * 60 * 6,
  );

  const allowSimulate =
    process.env.MATCHDAY_ALLOW_SIMULATE === "1" ||
    process.env.NODE_ENV === "development";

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
        events,
      }}
    />
  );
}
