import { connection } from "next/server";
import { Suspense } from "react";

import { MatchdayCentreView } from "@/components/matchday/matchday-centre-view";
import { loadGameweekTracker } from "@/lib/matchday/load-gameweek-tracker";

type MatchdayCentrePageProps = {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ gw?: string | string[] }>;
};

export default function MatchdayCentrePage({
  params,
  searchParams,
}: MatchdayCentrePageProps) {
  return (
    <div className="space-y-5">
      <header className="space-y-2">
        <h1 className="font-display text-3xl tracking-wide text-pitch-950 sm:text-4xl">
          Gameweek Tracker
        </h1>
        <p className="text-base text-pitch-800">
          Tuesday to Monday. Your players score first — then the franchise and
          table for this gameweek.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading gameweek…</p>
        }
      >
        <MatchdayCentreContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MatchdayCentreContent({
  params,
  searchParams,
}: {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ gw?: string | string[] }>;
}) {
  await connection();
  const { leagueSlug } = await params;
  const query = await searchParams;
  const raw = query.gw;
  const gameweekId = Array.isArray(raw) ? (raw[0] ?? null) : (raw ?? null);

  try {
    const initial = await loadGameweekTracker(gameweekId, leagueSlug);
    const allowSimulate = process.env.NODE_ENV === "development";
    return (
      <MatchdayCentreView allowSimulate={allowSimulate} initial={initial} />
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown matchday error";
    return (
      <div className="space-y-3 border-l-4 border-pitch-600 py-2 pl-4 text-sm text-pitch-800">
        <p>
          Gameweek Tracker could not start its matchday store. On the published
          app this usually means Postgres was unavailable; locally it often
          means a missing install or DATABASE_URL.
        </p>
        <p className="font-mono text-xs text-pitch-600">{message}</p>
      </div>
    );
  }
}
