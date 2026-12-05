import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { AllTimeTable } from "@/components/league/all-time-table";
import { loadAllTimeTable } from "@/lib/league/load-all-time-table";

type AllTimeTablePageProps = {
  params: Promise<{ leagueSlug: string }>;
};

export default function AllTimeTablePage({ params }: AllTimeTablePageProps) {
  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950 sm:text-3xl">
          All-Time Table
        </h2>
        <p className="text-sm text-pitch-800">
          Career Goals For, Goals Against, League Points, average points per
          season, and League/Cup honours for every franchise. Name changes are
          combined; display names use the latest season.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading all-time table…</p>
        }
      >
        <AllTimeTableContent params={params} />
      </Suspense>
    </div>
  );
}

async function AllTimeTableContent({
  params,
}: {
  params: Promise<{ leagueSlug: string }>;
}) {
  const { leagueSlug } = await params;
  const result = await loadAllTimeTable(leagueSlug);

  if (result.status === "unconfigured") {
    return (
      <p className="text-sm text-pitch-700">
        {SUPABASE_UNCONFIGURED_HINT}
      </p>
    );
  }

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load all-time table: {result.message}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-pitch-700">
        {result.season_count} season
        {result.season_count === 1 ? "" : "s"}
        {result.latest_season_name
          ? ` · latest ${result.latest_season_name}`
          : ""}
        . Former franchises are listed but marked inactive.
      </p>
      <AllTimeTable rows={result.rows} />
    </div>
  );
}
