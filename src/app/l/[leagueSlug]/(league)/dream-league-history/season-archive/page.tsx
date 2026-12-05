import { Suspense } from "react";
import { SUPABASE_UNCONFIGURED_HINT } from "@/lib/supabase/env";

import { SeasonArchiveView } from "@/components/history/season-archive-view";
import { loadSeasonArchive } from "@/lib/league/load-season-archive";

type PageProps = {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ season?: string }>;
};

export default function SeasonArchivePage({ params, searchParams }: PageProps) {
  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="font-display text-2xl tracking-wide text-pitch-950 sm:text-3xl">
          Season Archive
        </h2>
        <p className="text-sm text-pitch-800">
          Final league tables for previous Dream League seasons. Pick a season
          to see champions, runner-up, and full standings. Read-only.
        </p>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-pitch-700">Loading season archive…</p>
        }
      >
        <SeasonArchiveContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SeasonArchiveContent({
  params,
  searchParams,
}: {
  params: Promise<{ leagueSlug: string }>;
  searchParams: Promise<{ season?: string }>;
}) {
  const { leagueSlug } = await params;
  const query = await searchParams;
  const result = await loadSeasonArchive(query.season ?? null, leagueSlug);

  if (result.status === "unconfigured") {
    return (
      <p className="text-sm text-pitch-700">
        {SUPABASE_UNCONFIGURED_HINT}
      </p>
    );
  }

  if (result.status === "no_seasons") {
    return (
      <p className="text-sm text-pitch-700">
        No seasons found. Import historical seasons to browse final tables.
      </p>
    );
  }

  if (result.status === "error") {
    return (
      <p className="text-sm text-pitch-700">
        Could not load season archive: {result.message}
      </p>
    );
  }

  return (
    <SeasonArchiveView
      seasons={result.seasons}
      selectedId={result.selected.id}
      summary={result.summary}
      rows={result.rows}
    />
  );
}
